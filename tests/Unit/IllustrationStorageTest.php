<?php

declare(strict_types=1);

namespace App\Tests\Unit;

use App\Service\IllustrationStorage;
use PHPUnit\Framework\TestCase;
use Symfony\Component\HttpFoundation\File\UploadedFile;

/** Validation et stockage opaque des images de scène (T-ILL-UT-01). */
final class IllustrationStorageTest extends TestCase
{
    private string $directory;
    private IllustrationStorage $storage;
    /** @var list<string> */
    private array $temporaryFiles = [];

    protected function setUp(): void
    {
        $this->directory = sys_get_temp_dir() . '/gma-illustrations-' . bin2hex(random_bytes(6));
        $this->storage = new IllustrationStorage($this->directory);
    }

    protected function tearDown(): void
    {
        if (is_dir($this->directory)) {
            foreach (glob($this->directory . '/*') ?: [] as $file) {
                unlink($file);
            }
            rmdir($this->directory);
        }
        foreach ($this->temporaryFiles as $file) {
            if (is_file($file)) {
                unlink($file);
            }
        }
        parent::tearDown();
    }

    public function testValidPngIsStoredUnderAnOpaqueName(): void
    {
        $path = $this->png(1, 1);
        $expectedSize = filesize($path);
        $stored = $this->storage->store($this->upload($path, 'plan de la tour.png'));

        self::assertMatchesRegularExpression('/^[a-f0-9]{32}\.png$/', $stored->fileName);
        self::assertSame('plan de la tour.png', $stored->originalName);
        self::assertSame('image/png', $stored->mimeType);
        self::assertSame(1, $stored->width);
        self::assertSame(1, $stored->height);
        self::assertSame($expectedSize, $stored->size);
        self::assertFileExists($this->storage->path($stored->fileName));

        $this->storage->delete($stored->fileName);
        self::assertFileDoesNotExist($this->storage->path($stored->fileName));
    }

    public function testNonImageAndSvgAreRejected(): void
    {
        $text = $this->temporaryFile("ceci n'est pas une image");
        try {
            $this->storage->store($this->upload($text, 'faux.txt', 'text/plain'));
            self::fail('Un fichier texte ne doit pas être accepté.');
        } catch (\InvalidArgumentException $exception) {
            self::assertStringContainsString('JPEG, PNG, WebP et GIF', $exception->getMessage());
        }

        $svg = $this->temporaryFile('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
        try {
            $this->storage->store($this->upload($svg, 'mechant.svg', 'image/svg+xml'));
            self::fail('Un SVG ne doit pas être accepté.');
        } catch (\InvalidArgumentException $exception) {
            self::assertStringContainsString('JPEG, PNG, WebP et GIF', $exception->getMessage());
        }

        self::assertDirectoryDoesNotExist($this->directory);
    }

    public function testOversizedFileIsRejectedBeforeStorage(): void
    {
        $path = $this->temporaryFile(str_repeat('x', IllustrationStorage::MAX_BYTES + 1));
        $this->expectException(\InvalidArgumentException::class);
        $this->expectExceptionMessage('5 Mo');

        try {
            $this->storage->store($this->upload($path, 'gros.png', 'image/png'));
        } finally {
            self::assertDirectoryDoesNotExist($this->directory);
        }
    }

    public function testOversizedDimensionsAreRejected(): void
    {
        $path = $this->png(IllustrationStorage::MAX_DIMENSION + 1, 1);
        $this->expectException(\InvalidArgumentException::class);
        $this->expectExceptionMessage('5000 pixels');

        try {
            $this->storage->store($this->upload($path, 'etendue.png', 'image/png'));
        } finally {
            self::assertDirectoryDoesNotExist($this->directory);
        }
    }

    public function testOnlyManagedNamesCanBeResolvedOrDeleted(): void
    {
        self::assertFalse($this->storage->isManagedFileName('../../etc/passwd'));
        self::assertFalse($this->storage->isManagedFileName('image.svg'));

        $this->expectException(\InvalidArgumentException::class);
        $this->storage->delete('../illustrations/secret.png');
    }

    /**
     * PNG minimal : en-tête + IHDR. getimagesize et fileinfo se fient à cet
     * en-tête, ce qui évite d'exiger l'extension GD dans l'image de test.
     */
    private function png(int $width, int $height): string
    {
        if (1 === $width && 1 === $height) {
            return $this->temporaryFile(base64_decode(
                'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
                true
            ));
        }

        $chunk = pack('N2C5', $width, $height, 8, 2, 0, 0, 0);

        return $this->temporaryFile(
            "\x89PNG\r\n\x1a\n" . pack('N', 13) . 'IHDR' . $chunk . pack('N', crc32('IHDR' . $chunk))
        );
    }

    private function temporaryFile(string $content): string
    {
        $path = tempnam(sys_get_temp_dir(), 'gma-upload-');
        self::assertIsString($path);
        $this->temporaryFiles[] = $path;
        if ('' !== $content) {
            file_put_contents($path, $content);
        }

        return $path;
    }

    private function upload(string $path, string $name, string $mime = 'image/png'): UploadedFile
    {
        return new UploadedFile($path, $name, $mime, null, true);
    }
}
