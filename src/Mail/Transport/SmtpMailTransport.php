<?php

declare(strict_types=1);

namespace App\Mail\Transport;

use Psr\Log\LoggerInterface;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\Mailer\MailerInterface;
use Symfony\Component\Mime\Email;

/** Transport de production : envoi SMTP via Symfony Mailer. */
final class SmtpMailTransport implements MailTransportInterface
{
    public function __construct(
        private readonly MailerInterface $mailer,
        #[Autowire('%env(MAIL_FROM)%')]
        private readonly string $from,
        private readonly LoggerInterface $logger,
    ) {
    }

    public function send(string $to, string $subject, string $body): void
    {
        $email = (new Email())
            ->from($this->from)
            ->to($to)
            ->subject($subject)
            ->text($body);

        $this->mailer->send($email);
        $this->logger->info('Email envoyé via SMTP.', ['to' => $to, 'subject' => $subject]);
    }
}
