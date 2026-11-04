<?php

declare(strict_types=1);

namespace App\Doctrine;

use ApiPlatform\Doctrine\Orm\Extension\QueryCollectionExtensionInterface;
use ApiPlatform\Doctrine\Orm\Util\QueryNameGeneratorInterface;
use ApiPlatform\Metadata\Operation;
use App\Entity\CampaignScopedInterface;
use Doctrine\ORM\QueryBuilder;
use Symfony\Component\HttpFoundation\RequestStack;

final class CampaignFilterExtension implements QueryCollectionExtensionInterface
{
    public function __construct(private readonly RequestStack $requestStack)
    {
    }

    public function applyToCollection(
        QueryBuilder $queryBuilder,
        QueryNameGeneratorInterface $queryNameGenerator,
        string $resourceClass,
        ?Operation $operation = null,
        array $context = []
    ): void {
        if (!is_subclass_of($resourceClass, CampaignScopedInterface::class)) {
            return;
        }

        $request = $this->requestStack->getCurrentRequest();
        $campaignId = $request?->query->get('campaignId');

        if (null === $campaignId || '' === $campaignId || !ctype_digit((string) $campaignId)) {
            return;
        }

        $rootAlias = $queryBuilder->getRootAliases()[0];
        $parameter = $queryNameGenerator->generateParameterName('campaignId');

        $queryBuilder
            ->andWhere(sprintf('IDENTITY(%s.campaign) = :%s', $rootAlias, $parameter))
            ->setParameter($parameter, (int) $campaignId);
    }
}
