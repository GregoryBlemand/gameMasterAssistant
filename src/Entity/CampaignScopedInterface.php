<?php

declare(strict_types=1);

namespace App\Entity;

interface CampaignScopedInterface
{
    public function getCampaign(): ?Campaign;
}
