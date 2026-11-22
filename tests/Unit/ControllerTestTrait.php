<?php

declare(strict_types=1);

namespace App\Tests\Unit;

use App\Entity\User;
use Symfony\Component\DependencyInjection\Container;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Security\Core\Authentication\Token\Storage\TokenStorageInterface;
use Symfony\Component\Security\Core\Authentication\Token\TokenInterface;
use Symfony\Component\Security\Core\Authorization\AuthorizationCheckerInterface;
use Symfony\Component\Serializer\SerializerInterface;

/**
 * Container minimal pour tester les contrôleurs Symfony sans démarrer le kernel.
 */
trait ControllerTestTrait
{
    use EntityIdsTrait;

    private function controllerContainer(
        bool $granted = true,
        ?User $user = null,
        ?SerializerInterface $serializer = null,
    ): Container {
        $checker = $this->createStub(AuthorizationCheckerInterface::class);
        $checker->method('isGranted')->willReturn($granted);

        $container = new Container();
        $container->set('security.authorization_checker', $checker);

        if (null !== $user) {
            $token = $this->createStub(TokenInterface::class);
            $token->method('getUser')->willReturn($user);
            $storage = $this->createStub(TokenStorageInterface::class);
            $storage->method('getToken')->willReturn($token);
            $container->set('security.token_storage', $storage);
        }

        if (null !== $serializer) {
            $container->set('serializer', $serializer);
        }

        return $container;
    }

    private function jsonRequest(mixed $payload): Request
    {
        return Request::create('/', 'POST', [], [], [], [], json_encode($payload, \JSON_THROW_ON_ERROR));
    }

    private function responseData(Response $response): mixed
    {
        return json_decode($response->getContent(), true, 512, \JSON_THROW_ON_ERROR);
    }

    private function controllerUser(int $id, string $email = 'joueur@example.test', string $displayName = 'Joueur'): User
    {
        $user = (new User())->setEmail($email)->setDisplayName($displayName);
        $this->setEntityId($user, $id);

        return $user;
    }
}
