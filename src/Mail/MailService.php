<?php

declare(strict_types=1);

namespace App\Mail;

use App\Mail\Transport\MailTransportInterface;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Twig\Environment;

/**
 * Service applicatif d'emails : construit les liens, rend les templates texte
 * et délègue l'envoi au transport configuré pour l'environnement.
 */
final class MailService
{
    public function __construct(
        private readonly MailTransportInterface $transport,
        private readonly Environment $twig,
        #[Autowire('%env(APP_URL)%')]
        private readonly string $appUrl,
    ) {
    }

    /** Construit un lien profond de l'interface (`{APP_URL}/#/{path}`). */
    public function link(string $path): string
    {
        return rtrim($this->appUrl, '/') . '/#/' . ltrim($path, '/');
    }

    public function send(string $to, string $subject, string $body): void
    {
        $this->transport->send($to, $subject, $body);
    }

    /** @param array<string, mixed> $context */
    public function sendTemplate(string $to, string $subject, string $template, array $context = []): void
    {
        $this->send($to, $subject, $this->twig->render($template, $context));
    }
}
