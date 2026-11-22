<?php

declare(strict_types=1);

namespace App\Mail\Transport;

interface MailTransportInterface
{
    public function send(string $to, string $subject, string $body): void;
}
