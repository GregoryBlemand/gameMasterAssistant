<?php

declare(strict_types=1);

namespace App\Tests\Unit;

use App\Entity\Campaign;
use App\Entity\Illustration;
use App\Entity\Npc;
use App\Entity\Scene;
use PHPUnit\Framework\TestCase;
use Symfony\Component\Validator\Validation;

/** Cohérence des métadonnées et des relations d'une illustration (T-ILL-UT-01). */
final class IllustrationTest extends TestCase
{
    use EntityIdsTrait;

    public function testCaptionAndTypeAreNormalized(): void
    {
        $illustration = (new Illustration())
            ->setType(Illustration::TYPE_LOCATION)
            ->setCaption('   ')
            ->setOriginalName('plan.png')
            ->setFileName('0123456789abcdef0123456789abcdef.png')
            ->setMimeType('image/png')
            ->setSize(68)
            ->setWidth(12)
            ->setHeight(8);

        self::assertSame(Illustration::TYPE_LOCATION, $illustration->getType());
        self::assertNull($illustration->getCaption(), 'Une légende blanche est stockée comme null.');
        self::assertSame('La tour', $illustration->setCaption('La tour')->getCaption());
        self::assertCount(0, $this->validator()->validate($illustration));
    }

    public function testCrossCampaignReferencesAreRejected(): void
    {
        $campaign = $this->campaign(1);
        $other = $this->campaign(2);
        $scene = (new Scene())->setTitle('Scène A')->setCampaign($campaign);
        $npc = (new Npc())->setName('PNJ B')->setCampaign($other);

        $illustration = $this->validIllustration($campaign, $scene)->setNpc($npc);
        $messages = $this->messages($this->validator()->validate($illustration));

        self::assertSame('Le PNJ n’appartient pas à la même campagne que l’illustration.', $messages['npc'] ?? null);

        $foreignScene = (new Scene())->setTitle('Scène B')->setCampaign($other);
        $messages = $this->messages($this->validator()->validate($this->validIllustration($campaign, $foreignScene)));
        self::assertSame('La scène n’appartient pas à la même campagne que l’illustration.', $messages['scene'] ?? null);
    }

    private function campaign(int $id): Campaign
    {
        $campaign = new Campaign();
        $this->setEntityId($campaign, $id);

        return $campaign;
    }

    private function validIllustration(Campaign $campaign, Scene $scene): Illustration
    {
        return (new Illustration())
            ->setCampaign($campaign)
            ->setScene($scene)
            ->setType(Illustration::TYPE_LOCATION)
            ->setOriginalName('plan.png')
            ->setFileName('0123456789abcdef0123456789abcdef.png')
            ->setMimeType('image/png')
            ->setSize(68)
            ->setWidth(12)
            ->setHeight(8);
    }

    /** @return array<string, string> */
    private function messages(iterable $violations): array
    {
        $messages = [];
        foreach ($violations as $violation) {
            $messages[(string) $violation->getPropertyPath()] = (string) $violation->getMessage();
        }

        return $messages;
    }

    private function validator(): \Symfony\Component\Validator\Validator\ValidatorInterface
    {
        return Validation::createValidatorBuilder()->enableAttributeMapping()->getValidator();
    }
}
