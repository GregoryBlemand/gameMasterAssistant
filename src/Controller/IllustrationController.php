<?php

declare(strict_types=1);

namespace App\Controller;

use App\Entity\Campaign;
use App\Entity\Illustration;
use App\Entity\Npc;
use App\Entity\Scene;
use App\Repository\IllustrationRepository;
use App\Repository\NpcRepository;
use App\Repository\SceneRepository;
use App\Security\Voter\CampaignVoter;
use App\Service\IllustrationStorage;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\File\UploadedFile;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpFoundation\ResponseHeaderBag;
use Symfony\Component\HttpKernel\Attribute\AsController;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Validator\Validator\ValidatorInterface;

#[AsController]
final class IllustrationController extends AbstractController
{
    private const READ_GROUPS = ['read', 'illustration:read'];

    public function __construct(
        private readonly IllustrationRepository $illustrations,
        private readonly SceneRepository $scenes,
        private readonly NpcRepository $npcs,
        private readonly IllustrationStorage $storage,
        private readonly ValidatorInterface $validator,
        private readonly EntityManagerInterface $entityManager,
    ) {
    }

    #[Route('/api/scenes/{sceneId}/illustrations', name: 'api_scene_illustrations', methods: ['GET'])]
    public function list(int $sceneId): JsonResponse
    {
        $scene = $this->findScene($sceneId);
        $this->denyAccessUnlessGranted(CampaignVoter::VIEW, $scene->getCampaign());

        return $this->collectionResponse($this->illustrations->findByScene($sceneId));
    }

    #[Route('/api/scenes/{sceneId}/illustrations', name: 'api_scene_illustrations_create', methods: ['POST'])]
    public function create(int $sceneId, Request $request): JsonResponse
    {
        $scene = $this->findScene($sceneId);
        $campaign = $scene->getCampaign();
        $this->denyAccessUnlessGranted(CampaignVoter::EDIT, $campaign);

        $file = $request->files->get('file');
        if (!$file instanceof UploadedFile) {
            return $this->error('Le fichier image est obligatoire (champ « file »).', Response::HTTP_BAD_REQUEST);
        }

        $type = $request->request->get('type', Illustration::TYPE_OTHER);
        $caption = $request->request->get('caption');
        if (!\is_string($type) || !\in_array($type, Illustration::TYPES, true)) {
            return $this->error('Le type d’illustration est invalide.', Response::HTTP_BAD_REQUEST);
        }
        if (null !== $caption && !\is_string($caption)) {
            return $this->error('La légende est invalide.', Response::HTTP_BAD_REQUEST);
        }

        $npc = $this->resolveNpc($request->request->get('npc_id'), $campaign);
        if ($npc instanceof JsonResponse) {
            return $npc;
        }

        try {
            $stored = $this->storage->store($file);
        } catch (\InvalidArgumentException $exception) {
            return $this->error($exception->getMessage(), Response::HTTP_BAD_REQUEST);
        } catch (\RuntimeException $exception) {
            return $this->error($exception->getMessage(), Response::HTTP_INTERNAL_SERVER_ERROR);
        }

        $illustration = new Illustration();
        $illustration
            ->setCampaign($campaign)
            ->setScene($scene)
            ->setNpc($npc)
            ->setType($type)
            ->setCaption($caption)
            ->setFileName($stored->fileName)
            ->setOriginalName($stored->originalName)
            ->setMimeType($stored->mimeType)
            ->setSize($stored->size)
            ->setWidth($stored->width)
            ->setHeight($stored->height);

        $violations = $this->validator->validate($illustration);
        if (\count($violations) > 0) {
            $this->storage->delete($stored->fileName);

            return $this->violations($violations);
        }

        try {
            $this->entityManager->persist($illustration);
            $this->entityManager->flush();
        } catch (\Throwable) {
            $this->storage->delete($stored->fileName);
            throw new \RuntimeException('L’enregistrement de l’illustration a échoué.');
        }

        return $this->illustrationResponse($illustration, Response::HTTP_CREATED);
    }

    #[Route('/api/illustrations/{id}', name: 'api_illustration_update', methods: ['PATCH'])]
    public function update(int $id, Request $request): JsonResponse
    {
        $illustration = $this->findIllustration($id);
        $this->denyAccessUnlessGranted(CampaignVoter::EDIT, $illustration->getCampaign());

        $body = $request->toArray();
        if (\array_key_exists('type', $body)) {
            if (!\is_string($body['type']) || !\in_array($body['type'], Illustration::TYPES, true)) {
                return $this->error('Le type d’illustration est invalide.', Response::HTTP_BAD_REQUEST);
            }
            $illustration->setType($body['type']);
        }

        if (\array_key_exists('caption', $body)) {
            if (null !== $body['caption'] && !\is_string($body['caption'])) {
                return $this->error('La légende est invalide.', Response::HTTP_BAD_REQUEST);
            }
            $illustration->setCaption($body['caption']);
        }

        if (\array_key_exists('npc_id', $body)) {
            $npc = $this->resolveNpc($body['npc_id'], $illustration->getCampaign());
            if ($npc instanceof JsonResponse) {
                return $npc;
            }
            $illustration->setNpc($npc);
        }

        $violations = $this->validator->validate($illustration);
        if (\count($violations) > 0) {
            return $this->violations($violations);
        }

        $this->entityManager->flush();

        return $this->illustrationResponse($illustration);
    }

    #[Route('/api/illustrations/{id}/file', name: 'api_illustration_replace_file', methods: ['POST'])]
    public function replaceFile(int $id, Request $request): JsonResponse
    {
        $illustration = $this->findIllustration($id);
        $this->denyAccessUnlessGranted(CampaignVoter::EDIT, $illustration->getCampaign());

        $file = $request->files->get('file');
        if (!$file instanceof UploadedFile) {
            return $this->error('Le fichier image est obligatoire (champ « file »).', Response::HTTP_BAD_REQUEST);
        }

        try {
            $stored = $this->storage->store($file);
        } catch (\InvalidArgumentException $exception) {
            return $this->error($exception->getMessage(), Response::HTTP_BAD_REQUEST);
        } catch (\RuntimeException $exception) {
            return $this->error($exception->getMessage(), Response::HTTP_INTERNAL_SERVER_ERROR);
        }

        $oldFileName = $illustration->getFileName();
        $illustration
            ->setFileName($stored->fileName)
            ->setOriginalName($stored->originalName)
            ->setMimeType($stored->mimeType)
            ->setSize($stored->size)
            ->setWidth($stored->width)
            ->setHeight($stored->height);

        try {
            $this->entityManager->flush();
        } catch (\Throwable) {
            $this->storage->delete($stored->fileName);
            throw new \RuntimeException('Le remplacement de l’illustration a échoué.');
        }

        $this->storage->delete($oldFileName);

        return $this->illustrationResponse($illustration);
    }

    #[Route('/api/illustrations/{id}', name: 'api_illustration_delete', methods: ['DELETE'])]
    public function delete(int $id): Response
    {
        $illustration = $this->findIllustration($id);
        $this->denyAccessUnlessGranted(CampaignVoter::EDIT, $illustration->getCampaign());

        $this->entityManager->remove($illustration);
        $this->entityManager->flush();

        return new Response(null, Response::HTTP_NO_CONTENT);
    }

    #[Route('/api/illustrations/{id}/file', name: 'api_illustration_file', methods: ['GET'])]
    public function serveFile(int $id): BinaryFileResponse
    {
        $illustration = $this->findIllustration($id);
        $this->denyAccessUnlessGranted(CampaignVoter::VIEW, $illustration->getCampaign());

        $path = $this->storage->path($illustration->getFileName());
        if (!is_file($path)) {
            throw new NotFoundHttpException('Le fichier de l’illustration est introuvable.');
        }

        $response = new BinaryFileResponse($path);
        $response->setContentDisposition(
            ResponseHeaderBag::DISPOSITION_INLINE,
            $illustration->getOriginalName(),
            'illustration'
        );
        $response->headers->set('Content-Type', $illustration->getMimeType());
        $response->headers->set('Cache-Control', 'private, max-age=3600');

        return $response;
    }

    private function findScene(int $id): Scene
    {
        $scene = $this->scenes->find($id);
        if (!$scene instanceof Scene) {
            throw new NotFoundHttpException('Scène introuvable.');
        }

        return $scene;
    }

    private function findIllustration(int $id): Illustration
    {
        $illustration = $this->illustrations->find($id);
        if (!$illustration instanceof Illustration) {
            throw new NotFoundHttpException('Illustration introuvable.');
        }

        return $illustration;
    }

    /** @return Npc|JsonResponse|null */
    private function resolveNpc(mixed $rawNpcId, ?Campaign $campaign): Npc|JsonResponse|null
    {
        if (null === $rawNpcId || '' === $rawNpcId) {
            return null;
        }

        if (!\is_scalar($rawNpcId) || !ctype_digit((string) $rawNpcId)) {
            return $this->error('L’identifiant du PNJ est invalide.', Response::HTTP_BAD_REQUEST);
        }

        $npc = $this->npcs->find((int) $rawNpcId);
        if (!$npc instanceof Npc || $npc->getCampaign()?->getId() !== $campaign?->getId()) {
            return $this->error('Le PNJ n’appartient pas à cette campagne.', Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        return $npc;
    }

    /** @param iterable<Illustration> $illustrations */
    private function collectionResponse(iterable $illustrations): JsonResponse
    {
        return $this->json($illustrations, Response::HTTP_OK, [], ['groups' => self::READ_GROUPS]);
    }

    private function illustrationResponse(Illustration $illustration, int $status = Response::HTTP_OK): JsonResponse
    {
        return $this->json($illustration, $status, [], ['groups' => self::READ_GROUPS]);
    }

    private function error(string $message, int $status): JsonResponse
    {
        return $this->json(['error' => $message], $status);
    }

    /** @param iterable<\Symfony\Component\Validator\ConstraintViolationInterface> $violations */
    private function violations(iterable $violations): JsonResponse
    {
        $errors = [];
        $messages = [];
        foreach ($violations as $violation) {
            $message = (string) $violation->getMessage();
            $messages[] = $message;
            $errors[] = ['propertyPath' => (string) $violation->getPropertyPath(), 'message' => $message];
        }

        return $this->json([
            'error' => $messages[0] ?? 'Données d’illustration invalides.',
            'violations' => $errors,
        ], Response::HTTP_UNPROCESSABLE_ENTITY);
    }
}
