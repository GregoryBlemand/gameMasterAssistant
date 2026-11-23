<?php

declare(strict_types=1);

namespace App\Service;

/** Métadonnées validées d'une image stockée hors base. */
final readonly class StoredIllustration
{
    public function __construct(
        public string $fileName,
        public string $originalName,
        public string $mimeType,
        public int $size,
        public int $width,
        public int $height,
    ) {
    }
}
