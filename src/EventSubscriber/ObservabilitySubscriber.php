<?php

declare(strict_types=1);

namespace App\EventSubscriber;

use Psr\Cache\CacheItemPoolInterface;
use Psr\Log\LoggerInterface;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\EventDispatcher\Attribute\AsEventListener;
use Symfony\Component\HttpKernel\Event\ResponseEvent;
use Symfony\Component\HttpKernel\KernelEvents;

/**
 * Émet des alertes exploitables pour les réponses 5xx et 429.
 *
 * Les erreurs applicatives sont déjà journalisées via le handler principal
 * (fingers_crossed), qui attend la fin de la requête. Ce subscriber écrit sur
 * le canal `alert`, court-circuité vers stderr en production. Une seule
 * alerte par signature (statut + méthode + chemin) est émise par fenêtre de
 * 60 s : un brute-force générant des centaines de 429 ne noie pas les logs.
 *
 * Seules des métadonnées non sensibles sont journalisées : ni corps, ni query
 * string, ni en-tête Authorization, ni jeton.
 */
final class ObservabilitySubscriber
{
    private const ALERT_WINDOW = 60;

    public function __construct(
        #[Autowire(service: 'monolog.logger.alert')]
        private readonly LoggerInterface $alertLogger,
        private readonly CacheItemPoolInterface $cache,
    ) {
    }

    #[AsEventListener(event: KernelEvents::RESPONSE)]
    public function onResponse(ResponseEvent $event): void
    {
        if (!$event->isMainRequest()) {
            return;
        }

        $status = $event->getResponse()->getStatusCode();
        if ($status < 500 && 429 !== $status) {
            return;
        }

        $request = $event->getRequest();
        $signature = $request->getMethod() . ' ' . $request->getPathInfo();
        $key = 'alert.http.' . $status . '.' . hash('sha256', $signature);

        $item = $this->cache->getItem($key);
        $count = $item->isHit() ? (int) $item->get() : 0;
        ++$count;
        $item->set($count)->expiresAfter(self::ALERT_WINDOW);
        $this->cache->save($item);

        if (1 !== $count) {
            return;
        }

        $this->alertLogger->alert('HTTP {status} sur {signature}', [
            'status' => $status,
            'signature' => $signature,
            'ip' => $request->getClientIp() ?? 'inconnu',
            'user_agent' => $request->headers->get('User-Agent') ?? '',
            'window_seconds' => self::ALERT_WINDOW,
        ]);
    }
}
