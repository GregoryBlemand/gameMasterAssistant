<?php

declare(strict_types=1);

namespace App\Security;

use Psr\Cache\CacheItemPoolInterface;
use Symfony\Component\DependencyInjection\Attribute\Autowire;

/**
 * Challenges opaques de courte durée pour l'activation et la connexion 2FA.
 *
 * Le jeton en clair n'est jamais stocké : seule son empreinte SHA-256 sert de
 * clé de cache. Ce n'est volontairement pas un JWT : le challenge n'autorise
 * aucune route applicative, il ne permet que de présenter un code OTP.
 */
final class TwoFactorChallengeService
{
    public const TTL = 300;

    public function __construct(
        #[Autowire(service: 'cache.app')]
        private readonly CacheItemPoolInterface $cache,
    ) {
    }

    /**
     * @param array<string, scalar> $extra Données sensibles déjà chiffrées si besoin
     *
     * @return array{token: string, expires_in: int}
     */
    public function issue(string $purpose, int $userId, string $ip, array $extra = []): array
    {
        $token = bin2hex(random_bytes(32));
        $item = $this->cache->getItem($this->key($token));
        $item->set([
            'purpose' => $purpose,
            'user_id' => $userId,
            'ip' => $ip,
            'issued_at' => time(),
            ...$extra,
        ]);
        $item->expiresAfter(self::TTL);
        $this->cache->save($item);

        return ['token' => $token, 'expires_in' => self::TTL];
    }

    /**
     * Lit un challenge sans le détruire : un mauvais code ne doit pas obliger
     * l'utilisateur à recommencer l'activation ou la connexion.
     *
     * @return array<string, mixed>
     */
    public function peek(string $token, string $purpose, ?int $userId = null): array
    {
        $data = $this->read($token);
        if ($data['purpose'] !== $purpose || (null !== $userId && (int) $data['user_id'] !== $userId)) {
            throw new TwoFactorException('Challenge 2FA invalide.');
        }

        return $data;
    }

    /** Consomme définitivement un challenge après validation du code. */
    public function consume(string $token, string $purpose, ?int $userId = null): array
    {
        $data = $this->peek($token, $purpose, $userId);
        $this->cache->deleteItem($this->key($token));

        return $data;
    }

    public function invalidate(string $token): void
    {
        $this->cache->deleteItem($this->key($token));
    }

    /** @return array<string, mixed> */
    private function read(string $token): array
    {
        if (64 !== \strlen($token) || 1 !== preg_match('/^[0-9a-f]{64}$/', $token)) {
            throw new TwoFactorException('Challenge 2FA invalide.');
        }

        $item = $this->cache->getItem($this->key($token));
        if (!$item->isHit() || !\is_array($item->get())) {
            throw new TwoFactorException('Challenge 2FA expiré ou déjà utilisé.');
        }

        /** @var array<string, mixed> $data */
        $data = $item->get();

        return $data;
    }

    private function key(string $token): string
    {
        return 'gma.2fa.challenge.' . hash('sha256', $token);
    }
}
