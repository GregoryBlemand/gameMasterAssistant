# Backlog — Table du Maître

> État au 23/11/2026. Périmètre livré : **V1 + V1.1 (2FA) + durcissement production**.
> Sources : `RETRO-PLANNING.md` §9 (hors dépôt), `SPECIFICATIONS.md` §10, dette d’audit P9.

## Convention

- Priorités : **Must** (avant nouvelle feature), **Should** (prochaine itération), **Could** (à arbitrer).
- Horizon : `V1.1` (correctifs de consolidation), `V2`, `à arbitrer`.
- Chaque item porte un ID, une valeur, une dépendance éventuelle, un statut et un critère de sortie.
- Les items de dette (`T-FIX-*`) sont référencés ici pour information mais restent imputés à la phase P9 ; ils ne deviennent pas des évolutions.

## 1. Évolutions historiques

| ID | Évolution | Valeur / détail | Priorité | Horizon | Statut | Critère de sortie |
| --- | --- | --- | --- | --- | --- | --- |
| `BG-01` | Export/import de campagne au format JSON depuis l’interface | L’API `/api/campaigns/{id}/full` existe déjà (`SPECIFICATIONS.md`, §API) ; il manque l’import et l’UI associée. | Should | V2 | À arbitrer | Export JSON téléchargeable, import contrôlé (validation de schéma), conflits d’ids explicites, tests e2e. |
| `BG-02` | Pagination ou recherche serveur si le volume augmente | Déclencheur : volume de campagnes/scènes. Toucher les collections API Platform et les filtres par campagne. | Should | Conditionnel | À arbitrer | Métrique de volume dépassée, latence cible documentée, filtres paginés non cassants pour les clients existants. |
| `BG-03` | Application mobile ou client tiers s’appuyant sur l’API JWT | Le refresh token est aujourd’hui dans le cookie `gma_refresh` (`HttpOnly`, `Path=/api/auth`) : prévoir une stratégie de refresh pour un client non-navigateur. | Could | V2 | À arbitrer | Stratégie de refresh documentée, aucune régression du modèle cookie navigateur, client de référence validé. |

## 2. Hors périmètre V1 (issus du planning §9)

- Rôle administrateur global, modération et multi-tenant.
- Templates email HTML et file d’attente (le SMTP réel est livré en P7).
- Upload de fichiers, portraits, cartes et images de scène.
- Collaboration temps réel / WebSocket / présence.
- Glisser-déposer du réordonnancement des scènes (l’UI actuelle utilise des boutons).
- Internationalisation, thème clair et audit d’accessibilité complet.
- PostgreSQL/MySQL, multi-instance et cluster.
- WebAuthn/FIDO2, SMS, OAuth/SAML.

## 3. Dette de consolidation suivie ailleurs

| ID | Sujet | Ticket | Statut au 23/11/2026 |
| --- | --- | --- | --- |
| `DEBT-01` | Assistant de création de campagne en 2 étapes et sections MJ/PJ dans `CampaignsView` | `T-CAMP-02` / `T-FIX-06` | En cours de consolidation P9 |
| `DEBT-02` | Helpers de jets/initiative purs et testables | `T-TOOL-01` / `T-TOOL-UT-01` / `T-FIX-06` | En cours de consolidation P9 |
| `DEBT-03` | `.env` de développement versionné et absence de scanner de secrets | Revue sécurité §3 | Réserve documentée, décision à arbitrer |
| `DEBT-04` | Suites e2e historiques non versionnées (`test.mjs`, `flows.mjs`, `detail.mjs`, `cats.mjs`) | — | À arbitrer |

## 4. Règle de sortie

Un item est soit **à arbitrer**, soit **planifié** avec un ticket de phase, soit **livré** avec sa date et sa preuve (commit, suite de tests ou document de recette). Aucune réserve ouverte ne doit contredire la *Definition of Done* une fois `T-FIX-08` clos.
