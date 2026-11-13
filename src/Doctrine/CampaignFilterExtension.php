<?php

declare(strict_types=1);

namespace App\Doctrine;

use ApiPlatform\Doctrine\Orm\Extension\QueryCollectionExtensionInterface;
use ApiPlatform\Doctrine\Orm\Util\QueryNameGeneratorInterface;
use ApiPlatform\Metadata\Operation;
use App\Entity\Campaign;
use App\Entity\CampaignMembership;
use App\Entity\CampaignScopedInterface;
use App\Entity\Character;
use App\Entity\User;
use App\Repository\CampaignMembershipRepository;
use App\Repository\CampaignRepository;
use Doctrine\ORM\QueryBuilder;
use Symfony\Bundle\SecurityBundle\Security;
use Symfony\Component\HttpFoundation\RequestStack;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;

final class CampaignFilterExtension implements QueryCollectionExtensionInterface
{
    public function __construct(
        private readonly RequestStack $requestStack,
        private readonly Security $security,
        private readonly CampaignRepository $campaigns,
        private readonly CampaignMembershipRepository $memberships,
    ) {
    }

    public function applyToCollection(
        QueryBuilder $queryBuilder,
        QueryNameGeneratorInterface $queryNameGenerator,
        string $resourceClass,
        ?Operation $operation = null,
        array $context = []
    ): void {
        $user = $this->security->getUser();
        if (!$user instanceof User) {
            $queryBuilder->andWhere('1 = 0');

            return;
        }

        $rootAlias = $queryBuilder->getRootAliases()[0];
        $request = $this->requestStack->getCurrentRequest();
        $rawCampaignId = $request?->query->get('campaignId');
        $campaignId = (null !== $rawCampaignId && '' !== $rawCampaignId && ctype_digit((string) $rawCampaignId))
            ? (int) $rawCampaignId
            : null;

        if (Campaign::class === $resourceClass) {
            $this->restrictCampaigns($queryBuilder, $queryNameGenerator, $rootAlias, $user);

            return;
        }

        if (!is_subclass_of($resourceClass, CampaignScopedInterface::class)) {
            return;
        }

        $isCharacter = Character::class === $resourceClass;

        if (null !== $campaignId) {
            $campaign = $this->campaigns->find($campaignId);
            if (null === $campaign) {
                $queryBuilder->andWhere('1 = 0');

                return;
            }

            $isGm = $this->memberships->isGameMaster($campaign, $user);
            if (!$isGm) {
                if (!$isCharacter || !$this->memberships->hasMembership($campaign, $user)) {
                    throw new AccessDeniedHttpException('Accès refusé à cette campagne.');
                }
            }

            $campaignParameter = $queryNameGenerator->generateParameterName('campaignId');
            $queryBuilder
                ->andWhere(sprintf('IDENTITY(%s.campaign) = :%s', $rootAlias, $campaignParameter))
                ->setParameter($campaignParameter, $campaignId);

            if ($isCharacter && !$isGm) {
                $this->restrictCharactersToPlayer($queryBuilder, $queryNameGenerator, $rootAlias, $user);
            }

            return;
        }

        if ($isCharacter) {
            $this->restrictCharacters($queryBuilder, $queryNameGenerator, $rootAlias, $user);

            return;
        }

        $gmCampaigns = $queryBuilder->getEntityManager()
            ->createQueryBuilder()
            ->select('owned.id')
            ->from(Campaign::class, 'owned')
            ->where('owned.owner = :scope_owner')
            ->getDQL();

        $coGmCampaigns = $queryBuilder->getEntityManager()
            ->createQueryBuilder()
            ->select('IDENTITY(co_gm.campaign)')
            ->from(CampaignMembership::class, 'co_gm')
            ->where('co_gm.user = :scope_co_gm')
            ->andWhere('co_gm.role = :scope_co_gm_role')
            ->getDQL();

        $queryBuilder
            ->andWhere(sprintf('IDENTITY(%s.campaign) IN (%s) OR IDENTITY(%s.campaign) IN (%s)', $rootAlias, $gmCampaigns, $rootAlias, $coGmCampaigns))
            ->setParameter('scope_owner', $user)
            ->setParameter('scope_co_gm', $user)
            ->setParameter('scope_co_gm_role', CampaignMembership::ROLE_GM);
    }

    private function restrictCampaigns(
        QueryBuilder $queryBuilder,
        QueryNameGeneratorInterface $queryNameGenerator,
        string $rootAlias,
        User $user
    ): void {
        $memberCampaigns = $queryBuilder->getEntityManager()
            ->createQueryBuilder()
            ->select('IDENTITY(membership.campaign)')
            ->from(CampaignMembership::class, 'membership')
            ->where('membership.user = :scope_member')
            ->getDQL();

        $queryBuilder
            ->andWhere(sprintf(
                '(%s.owner = :scope_owner OR %s.id IN (%s))',
                $rootAlias,
                $rootAlias,
                $memberCampaigns
            ))
            ->setParameter('scope_owner', $user)
            ->setParameter('scope_member', $user);
    }

    private function restrictCharacters(
        QueryBuilder $queryBuilder,
        QueryNameGeneratorInterface $queryNameGenerator,
        string $rootAlias,
        User $user
    ): void {
        $ownedCampaigns = $queryBuilder->getEntityManager()
            ->createQueryBuilder()
            ->select('owned.id')
            ->from(Campaign::class, 'owned')
            ->where('owned.owner = :scope_owner')
            ->getDQL();

        $memberCampaigns = $queryBuilder->getEntityManager()
            ->createQueryBuilder()
            ->select('IDENTITY(membership.campaign)')
            ->from(CampaignMembership::class, 'membership')
            ->where('membership.user = :scope_member')
            ->getDQL();

        $gmCampaigns = $queryBuilder->getEntityManager()
            ->createQueryBuilder()
            ->select('IDENTITY(gm_membership.campaign)')
            ->from(CampaignMembership::class, 'gm_membership')
            ->where('gm_membership.user = :scope_member')
            ->andWhere('gm_membership.role = :scope_gm_role')
            ->getDQL();

        $queryBuilder
            ->andWhere(sprintf(
                '(IDENTITY(%1$s.campaign) IN (%2$s) OR IDENTITY(%1$s.campaign) IN (%3$s) OR (IDENTITY(%1$s.campaign) IN (%4$s) AND (%1$s.player = :scope_owner OR %1$s.proposedTo = :scope_owner)))',
                $rootAlias,
                $ownedCampaigns,
                $gmCampaigns,
                $memberCampaigns
            ))
            ->setParameter('scope_owner', $user)
            ->setParameter('scope_member', $user)
            ->setParameter('scope_gm_role', CampaignMembership::ROLE_GM);
    }

    private function restrictCharactersToPlayer(
        QueryBuilder $queryBuilder,
        QueryNameGeneratorInterface $queryNameGenerator,
        string $rootAlias,
        User $user
    ): void {
        $queryBuilder
            ->andWhere(sprintf('(%s.player = :scope_owner OR %s.proposedTo = :scope_owner)', $rootAlias, $rootAlias))
            ->setParameter('scope_owner', $user);
    }
}
