<?php

declare(strict_types=1);

namespace App\Security;

use Psr\Cache\CacheItemPoolInterface;
use Symfony\Component\DependencyInjection\Attribute\Autowire;

/**
 * Génération, chiffrement et vérification des secrets TOTP.
 *
 * Le secret est chiffré avec une clé dérivée d'APP_SECRET avant stockage en base
 * (AES-256-GCM). Les codes sont calculés en HMAC-SHA1 sur un compteur de 30 s,
 * avec une fenêtre de ±1 période et un anti-rejeux par compteur dans cache.app.
 */
final class TwoFactorService
{
    /** Fenêtre de tolérance : période courante, précédente et suivante. */
    public const PERIOD = 30;
    public const WINDOW = 1;
    private const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

    public function __construct(
        #[Autowire('%env(APP_SECRET)%')]
        private readonly string $appSecret,
        #[Autowire(service: 'cache.app')]
        private readonly CacheItemPoolInterface $cache,
    ) {
        if ('' === trim($this->appSecret)) {
            throw new \LogicException('APP_SECRET doit être configuré pour chiffrer les secrets 2FA.');
        }
    }

    /** Secret Base32 de 20 octets (32 caractères, sans remplissage). */
    public function generateSecret(): string
    {
        return $this->base32Encode(random_bytes(20));
    }

    public function provisioningUri(string $email, string $secret): string
    {
        $label = rawurlencode('GMA:' . mb_strtolower(trim($email)));

        return sprintf(
            'otpauth://totp/%s?secret=%s&issuer=GMA&algorithm=SHA1&digits=6&period=%d',
            $label,
            $secret,
            self::PERIOD
        );
    }

    public function encryptSecret(string $plain): string
    {
        $iv = random_bytes(12);
        $tag = '';
        $ciphertext = openssl_encrypt(
            $plain,
            'aes-256-gcm',
            $this->key(),
            \OPENSSL_RAW_DATA,
            $iv,
            $tag
        );
        if (false === $ciphertext) {
            throw new TwoFactorException('Chiffrement du secret 2FA impossible.');
        }

        return base64_encode($iv . $tag . $ciphertext);
    }

    public function decryptSecret(string $stored): string
    {
        $raw = base64_decode($stored, true);
        if (false === $raw || \strlen($raw) <= 28) {
            throw new TwoFactorException('Secret 2FA illisible.');
        }

        $plain = openssl_decrypt(
            substr($raw, 28),
            'aes-256-gcm',
            $this->key(),
            \OPENSSL_RAW_DATA,
            substr($raw, 0, 12),
            substr($raw, 12, 16)
        );
        if (false === $plain) {
            throw new TwoFactorException('Secret 2FA invalide.');
        }

        return $plain;
    }

    /**
     * Vérifie un code TOTP. Quand $userId est fourni, le compteur utilisé est
     * mémorisé 90 s pour interdire la réutilisation du même code.
     */
    public function verifyCode(string $secret, string $code, ?int $userId = null, ?int $now = null): bool
    {
        $code = preg_replace('/\D/', '', $code) ?? '';
        if (6 !== \strlen($code)) {
            return false;
        }

        $key = $this->base32Decode($secret);
        $current = intdiv($now ?? time(), self::PERIOD);

        for ($offset = -self::WINDOW; $offset <= self::WINDOW; ++$offset) {
            $counter = $current + $offset;
            if ($counter < 0) {
                continue;
            }
            if (!hash_equals($this->hotp($key, $counter), $code)) {
                continue;
            }
            if (null !== $userId && !$this->consumeCounter($userId, $secret, $counter)) {
                continue;
            }

            return true;
        }

        return false;
    }

    /** Efface le compteur mémorisé (changement de secret, reset). */
    public function clearReplay(int $userId, string $secret): void
    {
        $current = intdiv(time(), self::PERIOD);
        for ($offset = -self::WINDOW; $offset <= self::WINDOW; ++$offset) {
            $this->cache->deleteItem($this->counterKey($userId, $secret, ($current + $offset) * self::PERIOD));
        }
    }

    private function key(): string
    {
        return hash('sha256', 'gma-2fa-secret|' . $this->appSecret, true);
    }

    private function hotp(string $key, int $counter): string
    {
        $message = pack('N2', ($counter >> 32) & 0xFFFFFFFF, $counter & 0xFFFFFFFF);
        $hash = hash_hmac('sha1', $message, $key, true);
        $offset = \ord($hash[19]) & 0x0F;
        $value = (\ord($hash[$offset]) & 0x7F) << 24
            | \ord($hash[$offset + 1]) << 16
            | \ord($hash[$offset + 2]) << 8
            | \ord($hash[$offset + 3]);

        return str_pad((string) ($value % 1_000_000), 6, '0', \STR_PAD_LEFT);
    }

    private function consumeCounter(int $userId, string $secret, int $counter): bool
    {
        $item = $this->cache->getItem($this->counterKey($userId, $secret, $counter));
        if ($item->isHit()) {
            return false;
        }

        $item->set($counter);
        $item->expiresAfter(2 * self::PERIOD * (self::WINDOW + 1));
        $this->cache->save($item);

        return true;
    }

    private function counterKey(int $userId, string $secret, int $timestamp): string
    {
        $counter = intdiv($timestamp, self::PERIOD);

        return 'gma.2fa.otp.' . $userId . '.'
            . substr(hash('sha256', $secret), 0, 16) . '.' . $counter;
    }

    private function base32Encode(string $bytes): string
    {
        $output = '';
        $buffer = 0;
        $bits = 0;

        for ($i = 0, $length = \strlen($bytes); $i < $length; ++$i) {
            $buffer = ($buffer << 8) | \ord($bytes[$i]);
            $bits += 8;
            while ($bits >= 5) {
                $bits -= 5;
                $output .= self::BASE32_ALPHABET[($buffer >> $bits) & 31];
            }
            $buffer &= (1 << $bits) - 1;
        }

        if ($bits > 0) {
            $output .= self::BASE32_ALPHABET[($buffer << (5 - $bits)) & 31];
        }

        return $output;
    }

    private function base32Decode(string $secret): string
    {
        $secret = strtoupper(str_replace([' ', '-', '='], '', $secret));
        if ('' === $secret) {
            throw new TwoFactorException('Secret 2FA manquant.');
        }

        $output = '';
        $buffer = 0;
        $bits = 0;

        for ($i = 0, $length = \strlen($secret); $i < $length; ++$i) {
            $value = strpos(self::BASE32_ALPHABET, $secret[$i]);
            if (false === $value) {
                throw new TwoFactorException('Secret 2FA invalide.');
            }

            $buffer = ($buffer << 5) | $value;
            $bits += 5;
            if ($bits >= 8) {
                $bits -= 8;
                $output .= \chr(($buffer >> $bits) & 0xFF);
            }
            $buffer &= (1 << $bits) - 1;
        }

        return $output;
    }
}
