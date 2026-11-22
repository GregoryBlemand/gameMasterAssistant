<?php

declare(strict_types=1);

namespace App\Security;

use App\Entity\TwoFactorRecoveryCode;
use App\Entity\User;
use App\Repository\TwoFactorRecoveryCodeRepository;
use Doctrine\ORM\EntityManagerInterface;

/**
 * Codes de secours : 10 jetons à usage unique, formatés en 3 groupes de 4,
 * stockés uniquement sous forme d'empreintes SHA-256.
 */
final class TwoFactorRecoveryCodeService
{
    public const COUNT = 10;

    public function __construct(
        private readonly TwoFactorRecoveryCodeRepository $codes,
        private readonly EntityManagerInterface $entityManager,
    ) {
    }

    /**
     * Remplace tous les codes de l'utilisateur et renvoie les valeurs en clair.
     * C'est le seul moment où elles sont affichées.
     *
     * @return list<string>
     */
    public function regenerate(User $user): array
    {
        $this->codes->deleteForUser($user);

        $plainCodes = [];
        for ($i = 0; $i < self::COUNT; ++$i) {
            $plain = implode('-', str_split(strtoupper(bin2hex(random_bytes(6))), 4));
            $plainCodes[] = $plain;
            $this->entityManager->persist(new TwoFactorRecoveryCode(
                $user,
                hash('sha256', self::normalize($plain))
            ));
        }
        $this->entityManager->flush();

        return $plainCodes;
    }

    /** Consommation atomique : un code ne peut servir qu'une fois. */
    public function consume(User $user, string $plain): bool
    {
        $hash = hash('sha256', self::normalize($plain));

        return $this->codes->consume($user, $hash);
    }

    public function isRecoveryCode(string $value): bool
    {
        return 12 === \strlen(self::normalize($value));
    }

    public function deleteForUser(User $user): void
    {
        $this->codes->deleteForUser($user);
    }

    public static function normalize(string $code): string
    {
        return strtoupper(preg_replace('/[^a-zA-Z0-9]/', '', $code) ?? '');
    }
}
