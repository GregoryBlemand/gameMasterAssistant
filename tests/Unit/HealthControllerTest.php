<?php

declare(strict_types=1);

namespace App\Tests\Unit;

use App\Controller\HealthController;
use PHPUnit\Framework\TestCase;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;

/** Contrat HTTP de health, sans kernel ni base (T-FIX-05). */
final class HealthControllerTest extends TestCase
{
    public function testInvokeReturnsOkJsonResponse(): void
    {
        $response = (new HealthController())();

        self::assertSame(Response::HTTP_OK, $response->getStatusCode());
        self::assertSame('application/json', $response->headers->get('content-type'));
        $data = json_decode($response->getContent(), true, 512, \JSON_THROW_ON_ERROR);
        self::assertTrue($data['ok']);
        self::assertNotFalse(\DateTimeImmutable::createFromFormat(\DateTimeInterface::ATOM, $data['time']));
    }

    public function testRouteAttributeDeclaresApiHealth(): void
    {
        $attribute = (new \ReflectionMethod(HealthController::class, '__invoke'))
            ->getAttributes(Route::class)[0] ?? null;

        self::assertNotNull($attribute);
        $route = $attribute->newInstance();
        self::assertSame('/api/health', $route->getPath());
        self::assertSame('api_health', $route->getName());
        self::assertSame(['GET'], $route->getMethods());
    }
}
