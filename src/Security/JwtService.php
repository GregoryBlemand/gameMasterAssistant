<?php

declare(strict_types=1);

namespace App\Security;

use App\Entity\User;
use Symfony\Component\DependencyInjection\Attribute\Autowire;

/**
 * Émet et vérifie des JWT HS256 sans dépendance externe.
 */
final class JwtService
{
    public function __construct(
        #[Autowire('%env(JWT_SECRET)%')]
        private readonly string $secret,
        private readonly int $ttl = 900,
    ) {
        if ('' === trim($this->secret)) {
            throw new \LogicException('JWT_SECRET doit être configuré.');
        }
    }

    public function getTtl(): int
    {
        return $this->ttl;
    }

    /**
     * @param int $sessionId Identifiant de la session de rafraîchissement ;
     *                       permet de révoquer l'access token côté serveur.
     */
    public function issue(User $user, int $sessionId): string
    {
        $now = time();
        $payload = [
            'sub' => (string) $user->getId(),
            'email' => $user->getEmail(),
            'iat' => $now,
            'exp' => $now + $this->ttl,
            'roles' => $user->getRoles(),
            'sid' => $sessionId,
        ];

        $header = $this->encode(['alg' => 'HS256', 'typ' => 'JWT']);
        $body = $this->encode($payload);

        return $header . '.' . $body . '.' . $this->sign($header . '.' . $body);
    }

    /**
     * @return array<string, mixed>
     *
     * @throws JwtException
     */
    public function decode(string $token): array
    {
        $parts = explode('.', $token);
        if (3 !== \count($parts)) {
            throw new JwtException('Token malformé.');
        }

        [$header, $body, $signature] = $parts;

        $decodedHeader = json_decode($this->decodePart($header), true);
        if (!\is_array($decodedHeader) || 'HS256' !== ($decodedHeader['alg'] ?? null)) {
            throw new JwtException('Algorithme de token non supporté.');
        }

        if (!hash_equals($this->sign($header . '.' . $body), $signature)) {
            throw new JwtException('Signature du token invalide.');
        }

        $payload = json_decode($this->decodePart($body), true);
        if (!\is_array($payload)) {
            throw new JwtException('Charge utile du token invalide.');
        }

        if (!isset($payload['exp']) || (int) $payload['exp'] < time()) {
            throw new JwtException('Token expiré.');
        }

        return $payload;
    }

    private function sign(string $data): string
    {
        return $this->base64UrlEncode(hash_hmac('sha256', $data, $this->secret, true));
    }

    /** @param array<string, mixed> $data */
    private function encode(array $data): string
    {
        return $this->base64UrlEncode(json_encode($data, \JSON_THROW_ON_ERROR));
    }

    private function decodePart(string $part): string
    {
        $padding = \strlen($part) % 4;
        if ($padding > 0) {
            $part .= str_repeat('=', 4 - $padding);
        }

        $decoded = base64_decode(strtr($part, '-_', '+/'), true);
        if (false === $decoded) {
            throw new JwtException('Encodage du token invalide.');
        }

        return $decoded;
    }

    private function base64UrlEncode(string $data): string
    {
        return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
    }
}
