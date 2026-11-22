<?php

declare(strict_types=1);

namespace App\Mail\Transport;

use Psr\Log\LoggerInterface;
use Symfony\Component\DependencyInjection\Attribute\Autowire;

/** Transport de développement : écrit chaque message au format RFC 822 dans var/mail/. */
final class FileMailTransport implements MailTransportInterface
{
    public function __construct(
        #[Autowire('%kernel.project_dir%/var/mail')]
        private readonly string $directory,
        #[Autowire('%env(MAIL_FROM)%')]
        private readonly string $from,
        private readonly LoggerInterface $logger,
    ) {
    }

    public function send(string $to, string $subject, string $body): void
    {
        if (!is_dir($this->directory) && !mkdir($this->directory, 0775, true) && !is_dir($this->directory)) {
            throw new \RuntimeException(sprintf('Impossible de créer le dossier de mail « %s ».', $this->directory));
        }

        $file = sprintf(
            '%s/%s-%s.eml',
            rtrim($this->directory, '/'),
            (new \DateTimeImmutable())->format('Ymd-His-u'),
            bin2hex(random_bytes(4))
        );

        $content = implode("\r\n", [
            sprintf('From: %s', $this->from),
            sprintf('To: %s', $to),
            sprintf('Subject: %s', $this->encodeHeader($subject)),
            sprintf('Date: %s', (new \DateTimeImmutable())->format(\DateTimeInterface::RFC2822)),
            'MIME-Version: 1.0',
            'Content-Type: text/plain; charset=utf-8',
            'Content-Transfer-Encoding: 8bit',
            '',
            $body,
            '',
        ]);

        if (false === file_put_contents($file, $content)) {
            throw new \RuntimeException(sprintf('Impossible d’écrire l’email « %s ».', $file));
        }

        $this->logger->info('Email écrit dans var/mail.', ['to' => $to, 'subject' => $subject, 'file' => $file]);
    }

    private function encodeHeader(string $value): string
    {
        return preg_match('/[\x80-\xFF]/', $value)
            ? '=?UTF-8?B?' . base64_encode($value) . '?='
            : $value;
    }
}
