<?php

declare(strict_types=1);

namespace App\Controller;

use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Attribute\AsController;
use Symfony\Component\Routing\Attribute\Route;

#[AsController]
final class HomeController
{
    #[Route('/', name: 'app_home', methods: ['GET'])]
    public function index(): Response
    {
        $root = \dirname(__DIR__, 2);
        $path = $root . '/public/index.html';
        $build = $root . '/public/build/app.js';

        if (!is_file($build)) {
            return new Response(
                '<!doctype html><html lang="fr"><meta charset="utf-8"><title>Build manquant</title>'
                . '<body style="font-family:sans-serif;padding:2rem"><h1>Frontend non compilé</h1>'
                . '<p>Lancez <code>cd frontend &amp;&amp; npm install &amp;&amp; npm run build</code>, '
                . 'ou utilisez le service Docker <code>frontend</code> sur le port 5173.</p></body></html>',
                Response::HTTP_SERVICE_UNAVAILABLE,
                ['Content-Type' => 'text/html; charset=UTF-8'],
            );
        }

        return new Response((string) file_get_contents($path), Response::HTTP_OK, [
            'Content-Type' => 'text/html; charset=UTF-8',
        ]);
    }
}
