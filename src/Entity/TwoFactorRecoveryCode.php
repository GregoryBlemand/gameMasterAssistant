<?php

declare(strict_types=1);

namespace App\Entity;

use App\Repository\TwoFactorRecoveryCodeRepository;
use Doctrine\ORM\Mapping as ORM;

/**
 * Code de secours 2FA à usage unique. Seule l'empreinte SHA-256 est conservée.
 */
#[ORM\Entity(repositoryClass: TwoFactorRecoveryCodeRepository::class)]
#[ORM\Table(name: 'two_factor_recovery_codes')]
#[ORM\UniqueConstraint(name: 'uniq_two_factor_recovery_code_hash', columns: ['code_hash'])]
#[ORM\Index(name: 'idx_two_factor_recovery_codes_user', columns: ['user_id'])]
class TwoFactorRecoveryCode extends BaseEntity
{
    #[ORM\ManyToOne(targetEntity: User::class)]
    #[ORM\JoinColumn(name: 'user_id', referencedColumnName: 'id', nullable: false, onDelete: 'CASCADE')]
    private ?User $user = null;

    #[ORM\Column(type: 'string', length: 64)]
    private string $codeHash = '';

    #[ORM\Column(type: 'datetime_immutable', nullable: true)]
    private ?\DateTimeImmutable $usedAt = null;

    public function __construct(User $user, string $codeHash)
    {
        parent::__construct();
        $this->user = $user;
        $this->codeHash = $codeHash;
    }

    public function getUser(): ?User
    {
        return $this->user;
    }

    public function getCodeHash(): string
    {
        return $this->codeHash;
    }

    public function getUsedAt(): ?\DateTimeImmutable
    {
        return $this->usedAt;
    }

    public function isUsed(): bool
    {
        return null !== $this->usedAt;
    }
}
