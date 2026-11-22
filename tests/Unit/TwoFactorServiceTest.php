<?php

declare(strict_types=1);

namespace App\Tests\Unit;

use App\Security\TwoFactorException;
use App\Security\TwoFactorService;
use PHPUnit\Framework\TestCase;
use Symfony\Component\Cache\Adapter\ArrayAdapter;

final class TwoFactorServiceTest extends TestCase
{
    /** Clé ASCII utilisée par les vecteurs RFC 6238. */
    private const RFC_SECRET = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';

    private function service(?ArrayAdapter $cache = null): TwoFactorService
    {
        return new TwoFactorService('un-secret-de-test-pour-les-unit-tests', $cache ?? new ArrayAdapter());
    }

    public function testGeneratedSecretIsBase32AndProvisioningUriIsWellFormed(): void
    {
        $service = $this->service();
        $secret = $service->generateSecret();

        self::assertMatchesRegularExpression('/^[A-Z2-7]{32}$/', $secret);

        $uri = $service->provisioningUri('MJ@Exemple.test', $secret);
        self::assertStringStartsWith('otpauth://totp/GMA%3Amj%40exemple.test?', $uri);
        self::assertStringContainsString('secret=' . $secret, $uri);
        self::assertStringContainsString('algorithm=SHA1', $uri);
        self::assertStringContainsString('digits=6', $uri);
        self::assertStringContainsString('period=30', $uri);
    }

    public function testRfc6238KnownVectorsAreAccepted(): void
    {
        $service = $this->service();

        // RFC 6238 donne des codes à 8 chiffres ; on n'en conserve que les 6 derniers.
        self::assertTrue($service->verifyCode(self::RFC_SECRET, '287082', null, 59));
        self::assertTrue($service->verifyCode(self::RFC_SECRET, '081804', null, 1_111_111_109));
        self::assertFalse($service->verifyCode(self::RFC_SECRET, '000000', null, 1_111_111_109));
    }

    public function testWindowMinusOneAndPlusOneAreAccepted(): void
    {
        $service = $this->service();
        $now = 1_111_111_109;
        $counter = intdiv($now, 30);

        foreach ([-1, 0, 1] as $offset) {
            self::assertTrue(
                $service->verifyCode(self::RFC_SECRET, $this->hotp('12345678901234567890', $counter + $offset), null, $now),
                sprintf('Code du compteur %d refusé.', $counter + $offset)
            );
        }
        self::assertFalse($service->verifyCode(self::RFC_SECRET, '123456', null, $now));
    }

    public function testCodeIsRejectedOutsideTheWindow(): void
    {
        $service = $this->service();
        $code = $this->hotp('12345678901234567890', 10_000);

        self::assertFalse($service->verifyCode(self::RFC_SECRET, $code, null, 1_111_111_109));
    }

    public function testReplayOfTheSameCounterIsRejected(): void
    {
        $cache = new ArrayAdapter();
        $service = $this->service($cache);
        $code = $this->hotp('12345678901234567890', 1);

        self::assertTrue($service->verifyCode(self::RFC_SECRET, $code, 7, 59));
        self::assertFalse($service->verifyCode(self::RFC_SECRET, $code, 7, 59));
        // Un autre utilisateur peut utiliser le même code (anti-rejeux par compteur et compte).
        self::assertTrue($service->verifyCode(self::RFC_SECRET, $code, 8, 59));
    }

    public function testSecretIsEncryptedWithRandomIvAndDecryptsBack(): void
    {
        $service = $this->service();
        $plain = $service->generateSecret();

        $first = $service->encryptSecret($plain);
        $second = $service->encryptSecret($plain);

        self::assertNotSame($plain, $first);
        self::assertNotSame($first, $second);
        self::assertSame($plain, $service->decryptSecret($first));
    }

    public function testTamperedCiphertextIsRejected(): void
    {
        $service = $this->service();
        $stored = $service->encryptSecret($service->generateSecret());
        $raw = base64_decode($stored, true);
        self::assertNotFalse($raw);
        $raw[\strlen($raw) - 1] = \chr(\ord($raw[\strlen($raw) - 1]) ^ 1);

        $this->expectException(TwoFactorException::class);
        $service->decryptSecret(base64_encode($raw));
    }

    private function hotp(string $asciiKey, int $counter): string
    {
        $hash = hash_hmac('sha1', pack('N2', ($counter >> 32) & 0xFFFFFFFF, $counter & 0xFFFFFFFF), $asciiKey, true);
        $offset = \ord($hash[19]) & 0x0F;
        $value = (\ord($hash[$offset]) & 0x7F) << 24
            | \ord($hash[$offset + 1]) << 16
            | \ord($hash[$offset + 2]) << 8
            | \ord($hash[$offset + 3]);

        return str_pad((string) ($value % 1_000_000), 6, '0', \STR_PAD_LEFT);
    }
}
