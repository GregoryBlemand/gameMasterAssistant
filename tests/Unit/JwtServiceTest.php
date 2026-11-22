<?php

declare(strict_types=1);

namespace App\Tests\Unit;

use App\Entity\User;
use App\Security\JwtException;
use App\Security\JwtService;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/**
 * Tests unitaires de JwtService (T-AUTH-UT-01).
 *
 * Les jetons forgés ci-dessous sont signés avec le même secret que le service
 * testé : ils permettent de cibler précisément chaque contrôle de decode().
 */
final class JwtServiceTest extends TestCase
{
    private const SECRET = 'secret-de-test-pour-les-unit-tests';
    private const OTHER_SECRET = 'un-autre-secret-pour-tester-la-signature';

    private function service(int $ttl = 900, string $secret = self::SECRET): JwtService
    {
        return new JwtService($secret, $ttl);
    }

    private function user(int $id = 7, string $email = 'mj@exemple.test', array $roles = ['ROLE_MJ']): User
    {
        $user = $this->createStub(User::class);
        $user->method('getId')->willReturn($id);
        $user->method('getEmail')->willReturn($email);
        $user->method('getRoles')->willReturn($roles);

        return $user;
    }

    public function testIssuedTokenContainsAllRequiredClaims(): void
    {
        $before = time();
        $token = $this->service()->issue($this->user(), 42);
        $payload = $this->service()->decode($token);
        $after = time();

        self::assertSame('7', $payload['sub']);
        self::assertSame('mj@exemple.test', $payload['email']);
        self::assertSame(['ROLE_MJ'], $payload['roles']);
        self::assertSame(42, $payload['sid']);
        self::assertIsInt($payload['iat']);
        self::assertGreaterThanOrEqual($before, $payload['iat']);
        self::assertLessThanOrEqual($after, $payload['iat']);
        self::assertIsInt($payload['exp']);
        self::assertSame(900, $payload['exp'] - $payload['iat']);
    }

    public function testTtlIsConfigurableAndExposed(): void
    {
        $service = $this->service(60);

        self::assertSame(60, $service->getTtl());

        $payload = $service->decode($service->issue($this->user(), 1));
        self::assertSame(60, $payload['exp'] - $payload['iat']);
    }

    public function testTokenIsCompactBase64UrlWithoutPadding(): void
    {
        $parts = explode('.', $this->service()->issue($this->user(), 1));

        self::assertCount(3, $parts);
        foreach ($parts as $part) {
            self::assertNotSame('', $part);
            self::assertStringNotContainsString('=', $part);
            self::assertDoesNotMatchRegularExpression('/[+\/]/', $part);
        }

        $header = json_decode($this->decodePart($parts[0]), true, 512, \JSON_THROW_ON_ERROR);
        self::assertSame('HS256', $header['alg']);
        self::assertSame('JWT', $header['typ']);
    }

    public function testEmptySecretIsRejected(): void
    {
        $this->expectException(\LogicException::class);
        $this->expectExceptionMessageIsOrContains('JWT_SECRET doit être configuré.');

        $this->service(900, '   ');
    }

    #[DataProvider('malformedTokenProvider')]
    public function testMalformedTokenIsRejected(string $token): void
    {
        $this->expectException(JwtException::class);
        $this->expectExceptionMessageIsOrContains('Token malformé.');

        $this->service()->decode($token);
    }

    public static function malformedTokenProvider(): iterable
    {
        yield 'vide' => [''];
        yield 'une seule partie' => ['abc'];
        yield 'deux parties' => ['abc.def'];
        yield 'quatre parties' => ['abc.def.ghi.jkl'];
    }

    public function testTamperedSignatureIsRejected(): void
    {
        $parts = explode('.', $this->service()->issue($this->user(), 1));
        $parts[2] = ('A' === $parts[2][0] ? 'B' : 'A') . substr($parts[2], 1);

        $this->expectException(JwtException::class);
        $this->expectExceptionMessageIsOrContains('Signature du token invalide.');

        $this->service()->decode(implode('.', $parts));
    }

    public function testTokenSignedWithAnotherSecretIsRejected(): void
    {
        $token = $this->token(
            $this->json(['alg' => 'HS256', 'typ' => 'JWT']),
            $this->json($this->payload()),
            self::OTHER_SECRET
        );

        $this->expectException(JwtException::class);
        $this->expectExceptionMessageIsOrContains('Signature du token invalide.');

        $this->service()->decode($token);
    }

    public function testUnsupportedAlgorithmIsRejected(): void
    {
        $token = $this->token(
            $this->json(['alg' => 'none', 'typ' => 'JWT']),
            $this->json($this->payload())
        );

        $this->expectException(JwtException::class);
        $this->expectExceptionMessageIsOrContains('Algorithme de token non supporté.');

        $this->service()->decode($token);
    }

    public function testExpiredTokenIsRejected(): void
    {
        $payload = $this->payload();
        $payload['exp'] = time() - 1;
        $token = $this->token($this->json(['alg' => 'HS256', 'typ' => 'JWT']), $this->json($payload));

        $this->expectException(JwtException::class);
        $this->expectExceptionMessageIsOrContains('Token expiré.');

        $this->service()->decode($token);
    }

    public function testTokenWithoutExpirationIsRejected(): void
    {
        $payload = $this->payload();
        unset($payload['exp']);
        $token = $this->token($this->json(['alg' => 'HS256', 'typ' => 'JWT']), $this->json($payload));

        $this->expectException(JwtException::class);
        $this->expectExceptionMessageIsOrContains('Token expiré.');

        $this->service()->decode($token);
    }

    public function testInvalidBase64PartIsRejected(): void
    {
        $input = $this->b64($this->json(['alg' => 'HS256', 'typ' => 'JWT'])) . '.%%%';
        $token = $input . '.' . $this->b64(hash_hmac('sha256', $input, self::SECRET, true));

        $this->expectException(JwtException::class);
        $this->expectExceptionMessageIsOrContains('Encodage du token invalide.');

        $this->service()->decode($token);
    }

    public function testNonArrayPayloadIsRejected(): void
    {
        $token = $this->token($this->json(['alg' => 'HS256', 'typ' => 'JWT']), '"chaine"');

        $this->expectException(JwtException::class);
        $this->expectExceptionMessageIsOrContains('Charge utile du token invalide.');

        $this->service()->decode($token);
    }

    /** @return array<string, mixed> */
    private function payload(): array
    {
        $now = time();

        return [
            'sub' => '7',
            'email' => 'mj@exemple.test',
            'iat' => $now,
            'exp' => $now + 900,
            'roles' => ['ROLE_MJ'],
            'sid' => 42,
        ];
    }

    /** @param array<string, mixed> $data */
    private function json(array $data): string
    {
        return json_encode($data, \JSON_THROW_ON_ERROR);
    }

    private function token(string $headerJson, string $bodyJson, string $secret = self::SECRET): string
    {
        $input = $this->b64($headerJson) . '.' . $this->b64($bodyJson);

        return $input . '.' . $this->b64(hash_hmac('sha256', $input, $secret, true));
    }

    private function b64(string $data): string
    {
        return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
    }

    private function decodePart(string $part): string
    {
        $padding = \strlen($part) % 4;
        if ($padding > 0) {
            $part .= str_repeat('=', 4 - $padding);
        }
        $decoded = base64_decode(strtr($part, '-_', '+/'), true);
        self::assertNotFalse($decoded);

        return $decoded;
    }
}
