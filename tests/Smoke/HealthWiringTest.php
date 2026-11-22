<?php

declare(strict_types=1);

namespace App\Tests\Smoke;

use App\Controller\HealthController;
use App\GameSystem\CatsSystem;
use App\GameSystem\CyberpunkSystem;
use App\GameSystem\Dnd5eSystem;
use App\GameSystem\GameSystemRegistry;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;
use Symfony\Component\HttpFoundation\Request;

/** Vérifie le câblage Symfony (routes, sécurité, registre) sans accès base (T-FIX-05). */
final class HealthWiringTest extends KernelTestCase
{
    protected function tearDown(): void
    {
        self::ensureKernelShutdown();
        parent::tearDown();
    }

    public function testHealthRouteIsRegistered(): void
    {
        static::bootKernel();
        $route = static::getContainer()->get('router')->getRouteCollection()->get('api_health');

        self::assertNotNull($route);
        self::assertSame('/api/health', $route->getPath());
        self::assertSame(['GET'], $route->getMethods());
        self::assertStringContainsString(HealthController::class, (string) $route->getDefault('_controller'));
    }

    public function testHealthEndpointIsPublicAndNeedsNoDatabase(): void
    {
        $kernel = static::bootKernel();
        $response = $kernel->handle(Request::create('/api/health'));

        self::assertSame(200, $response->getStatusCode());
        self::assertSame('application/json', $response->headers->get('content-type'));
        $data = json_decode($response->getContent(), true, 512, \JSON_THROW_ON_ERROR);
        self::assertTrue($data['ok']);
        self::assertNotFalse(\DateTimeImmutable::createFromFormat(\DateTimeInterface::ATOM, $data['time']));
    }

    public function testGameSystemRegistryIsWiredFromTaggedServices(): void
    {
        static::bootKernel();
        $registry = static::getContainer()->get(GameSystemRegistry::class);

        self::assertEqualsCanonicalizing(['dnd5e', 'cats', 'cyberpunk'], $registry->ids());
        self::assertSame('dnd5e', $registry->getDefaultId());
        self::assertInstanceOf(Dnd5eSystem::class, $registry->get('dnd5e'));
        self::assertInstanceOf(CatsSystem::class, $registry->get('cats'));
        self::assertInstanceOf(CyberpunkSystem::class, $registry->get('cyberpunk'));
    }
}
