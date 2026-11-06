<?php

declare(strict_types=1);

namespace App\GameSystem;

use InvalidArgumentException;

final class GameSystemRegistry
{
    public const DEFAULT_SYSTEM = 'dnd5e';

    /** @var array<string, GameSystemInterface> */
    private array $systems = [];

    private string $defaultId;

    /** @param iterable<GameSystemInterface> $systems */
    public function __construct(iterable $systems)
    {
        foreach ($systems as $system) {
            $this->systems[$system->getId()] = $system;
        }

        $firstId = array_key_first($this->systems);
        if (null === $firstId) {
            throw new InvalidArgumentException('Aucun système de jeu n’est enregistré.');
        }

        $this->defaultId = isset($this->systems[self::DEFAULT_SYSTEM]) ? self::DEFAULT_SYSTEM : $firstId;
    }

    public function has(string $id): bool
    {
        return isset($this->systems[$id]);
    }

    public function get(string $id): GameSystemInterface
    {
        if (!$this->has($id)) {
            throw new InvalidArgumentException(sprintf('Système de jeu inconnu : « %s ».', $id));
        }

        return $this->systems[$id];
    }

    /** @return array<string, GameSystemInterface> */
    public function all(): array
    {
        $systems = $this->systems;
        uksort($systems, function (string $a, string $b): int {
            if ($a === $this->defaultId) {
                return -1;
            }
            if ($b === $this->defaultId) {
                return 1;
            }

            return strcmp($a, $b);
        });

        return $systems;
    }

    /** @return list<string> */
    public function ids(): array
    {
        return array_keys($this->systems);
    }

    public function getDefault(): GameSystemInterface
    {
        return $this->get($this->defaultId);
    }

    public function getDefaultId(): string
    {
        return $this->defaultId;
    }
}
