<?php

declare(strict_types=1);

namespace App\Entity;

use Doctrine\ORM\Mapping as ORM;
use Symfony\Component\Security\Core\User\PasswordAuthenticatedUserInterface;
use Symfony\Component\Security\Core\User\UserInterface;
use Symfony\Component\Serializer\Attribute\Groups;
use Symfony\Component\Serializer\Attribute\SerializedName;
use Symfony\Component\Validator\Constraints as Assert;

#[ORM\Entity(repositoryClass: \App\Repository\UserRepository::class)]
#[ORM\Table(name: 'users')]
#[ORM\UniqueConstraint(name: 'uniq_users_email', columns: ['email'])]
#[ORM\Index(name: 'idx_users_verification_token', columns: ['email_verification_token_hash'])]
class User extends BaseEntity implements UserInterface, PasswordAuthenticatedUserInterface
{
    #[ORM\Column(type: 'string', length: 180)]
    #[Assert\NotBlank(message: 'L’adresse email est obligatoire.')]
    #[Assert\Email(message: 'L’adresse email n’est pas valide.')]
    #[Groups(['user:read'])]
    private string $email = '';

    #[ORM\Column(type: 'string', length: 255)]
    private string $password = '';

    #[ORM\Column(type: 'string', length: 120)]
    #[SerializedName('display_name')]
    #[Groups(['user:read'])]
    private string $displayName = '';

    /** @var list<string> */
    #[ORM\Column(type: 'json')]
    private array $roles = ['ROLE_USER'];

    #[ORM\Column(type: 'datetime_immutable', nullable: true)]
    #[SerializedName('email_verified_at')]
    #[Groups(['user:read'])]
    private ?\DateTimeImmutable $emailVerifiedAt = null;

    #[ORM\Column(type: 'string', length: 64, nullable: true)]
    private ?string $emailVerificationTokenHash = null;

    #[ORM\Column(type: 'datetime_immutable', nullable: true)]
    private ?\DateTimeImmutable $emailVerificationExpiresAt = null;

    /** Secret TOTP chiffré (AES-256-GCM), jamais exposé aux API. */
    #[ORM\Column(type: 'string', length: 255, nullable: true)]
    private ?string $twoFactorSecret = null;

    #[ORM\Column(type: 'datetime_immutable', nullable: true)]
    #[SerializedName('two_factor_configured_at')]
    #[Groups(['user:read'])]
    private ?\DateTimeImmutable $twoFactorEnabledAt = null;

    public function getEmail(): string
    {
        return $this->email;
    }

    public function setEmail(string $email): self
    {
        $this->email = mb_strtolower(trim($email));

        return $this;
    }

    public function getUserIdentifier(): string
    {
        return $this->email;
    }

    /** @return list<string> */
    public function getRoles(): array
    {
        $roles = $this->roles;
        $roles[] = 'ROLE_USER';

        return array_values(array_unique($roles));
    }

    /** @param list<string> $roles */
    public function setRoles(array $roles): self
    {
        $this->roles = array_values(array_unique($roles));

        return $this;
    }

    public function getPassword(): string
    {
        return $this->password;
    }

    public function setPassword(string $password): self
    {
        $this->password = $password;

        return $this;
    }

    public function getDisplayName(): string
    {
        return $this->displayName;
    }

    public function setDisplayName(string $displayName): self
    {
        $this->displayName = trim($displayName);

        return $this;
    }

    public function eraseCredentials(): void
    {
        // Aucun secret en clair n’est conservé sur l’entité.
    }

    public function isEmailVerified(): bool
    {
        return null !== $this->emailVerifiedAt;
    }

    public function getEmailVerifiedAt(): ?\DateTimeImmutable
    {
        return $this->emailVerifiedAt;
    }

    public function markEmailVerified(): void
    {
        $this->emailVerifiedAt = new \DateTimeImmutable();
        $this->clearEmailVerification();
    }

    public function getEmailVerificationTokenHash(): ?string
    {
        return $this->emailVerificationTokenHash;
    }

    public function getEmailVerificationExpiresAt(): ?\DateTimeImmutable
    {
        return $this->emailVerificationExpiresAt;
    }

    public function startEmailVerification(string $tokenHash, \DateTimeImmutable $expiresAt): void
    {
        $this->emailVerificationTokenHash = $tokenHash;
        $this->emailVerificationExpiresAt = $expiresAt;
    }

    public function clearEmailVerification(): void
    {
        $this->emailVerificationTokenHash = null;
        $this->emailVerificationExpiresAt = null;
    }

    public function hasValidEmailVerification(string $tokenHash, ?\DateTimeImmutable $now = null): bool
    {
        $now ??= new \DateTimeImmutable();

        return null !== $this->emailVerificationExpiresAt
            && $this->emailVerificationExpiresAt > $now
            && null !== $this->emailVerificationTokenHash
            && hash_equals($this->emailVerificationTokenHash, $tokenHash);
    }

    public function isTwoFactorEnabled(): bool
    {
        return null !== $this->twoFactorEnabledAt && null !== $this->twoFactorSecret;
    }

    public function getTwoFactorSecret(): ?string
    {
        return $this->twoFactorSecret;
    }

    public function setTwoFactorSecret(?string $secret): self
    {
        $this->twoFactorSecret = $secret;

        return $this;
    }

    public function getTwoFactorEnabledAt(): ?\DateTimeImmutable
    {
        return $this->twoFactorEnabledAt;
    }

    public function enableTwoFactor(?\DateTimeImmutable $at = null): void
    {
        $this->twoFactorEnabledAt = $at ?? new \DateTimeImmutable();
    }

    public function disableTwoFactor(): void
    {
        $this->twoFactorSecret = null;
        $this->twoFactorEnabledAt = null;
    }

    /** @return array<string, mixed> */
    public function toPublicArray(): array
    {
        return [
            'id' => $this->getId(),
            'email' => $this->email,
            'display_name' => $this->displayName,
            'email_verified' => $this->isEmailVerified(),
            'two_factor_enabled' => $this->isTwoFactorEnabled(),
            'two_factor_configured_at' => $this->twoFactorEnabledAt?->format(\DateTimeInterface::ATOM),
        ];
    }
}
