<?php

declare(strict_types=1);

namespace App\Service;

use Symfony\Component\HttpFoundation\File\Exception\FileException;
use Symfony\Component\HttpFoundation\File\UploadedFile;

/**
 * Stockage des illustrations hors base et hors document root.
 *
 * Les fichiers reçoivent un nom opaque ; seul le type MIME réel, vérifié avec
 * fileinfo et getimagesize, détermine l'extension. Les SVG sont refusés car
 * ils peuvent exécuter du script lors de l'affichage.
 */
final class IllustrationStorage
{
    public const MAX_BYTES = 5 * 1024 * 1024;
    public const MAX_DIMENSION = 5000;

    /** @var array<string, string> */
    private const ALLOWED_TYPES = [
        'image/jpeg' => 'jpg',
        'image/png' => 'png',
        'image/webp' => 'webp',
        'image/gif' => 'gif',
    ];

    public function __construct(private readonly string $directory)
    {
    }

    public function store(UploadedFile $file): StoredIllustration
    {
        if (!$file->isValid()) {
            throw new \InvalidArgumentException('Le fichier téléversé est invalide.');
        }

        // UploadedFile conserve son chemin temporaire d'origine après move() :
        // la taille doit être lue avant le déplacement.
        $size = $file->getSize();
        if ($size > self::MAX_BYTES) {
            throw new \InvalidArgumentException(sprintf(
                'L’image ne doit pas dépasser %d Mo.',
                (int) (self::MAX_BYTES / 1024 / 1024)
            ));
        }

        $path = $file->getPathname();
        $detected = (new \finfo(\FILEINFO_MIME_TYPE))->file($path);
        if (!\is_string($detected) || !isset(self::ALLOWED_TYPES[$detected])) {
            throw new \InvalidArgumentException('Seuls les formats JPEG, PNG, WebP et GIF sont acceptés.');
        }

        $dimensions = @getimagesize($path);
        if (false === $dimensions || !isset($dimensions[0], $dimensions[1]) || $detected !== ($dimensions['mime'] ?? null)) {
            throw new \InvalidArgumentException('L’image est illisible ou son contenu ne correspond pas à son type.');
        }

        $width = (int) $dimensions[0];
        $height = (int) $dimensions[1];
        if ($width < 1 || $height < 1 || $width > self::MAX_DIMENSION || $height > self::MAX_DIMENSION) {
            throw new \InvalidArgumentException(sprintf(
                'Les dimensions de l’image doivent être comprises entre 1 et %d pixels.',
                self::MAX_DIMENSION
            ));
        }

        $fileName = bin2hex(random_bytes(16)) . '.' . self::ALLOWED_TYPES[$detected];
        $this->ensureDirectory();

        try {
            $file->move($this->directory, $fileName);
        } catch (FileException $exception) {
            throw new \RuntimeException('Le stockage de l’image a échoué.', 0, $exception);
        }

        return new StoredIllustration(
            $fileName,
            $this->safeOriginalName($file->getClientOriginalName()),
            $detected,
            $size,
            $width,
            $height
        );
    }

    public function delete(string $fileName): void
    {
        if (!$this->isManagedFileName($fileName)) {
            throw new \InvalidArgumentException('Nom de fichier d’illustration invalide.');
        }

        $path = $this->directory . '/' . $fileName;
        if (is_file($path) && !unlink($path)) {
            throw new \RuntimeException('La suppression du fichier d’illustration a échoué.');
        }
    }

    public function isManagedFileName(string $fileName): bool
    {
        return 1 === preg_match('/^[a-f0-9]{32}\.(?:jpg|png|webp|gif)$/', $fileName);
    }

    public function path(string $fileName): string
    {
        if (!$this->isManagedFileName($fileName)) {
            throw new \InvalidArgumentException('Nom de fichier d’illustration invalide.');
        }

        return $this->directory . '/' . $fileName;
    }

    private function ensureDirectory(): void
    {
        if (is_dir($this->directory)) {
            return;
        }

        if (!mkdir($this->directory, 0o775, true) && !is_dir($this->directory)) {
            throw new \RuntimeException('Impossible de créer le répertoire des illustrations.');
        }
    }

    private function safeOriginalName(string $name): string
    {
        $name = basename(str_replace('\\', '/', $name));
        $name = trim($name);
        if ('' === $name) {
            return 'illustration';
        }

        return function_exists('mb_substr') ? mb_substr($name, 0, 180) : substr($name, 0, 180);
    }
}
