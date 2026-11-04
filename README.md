# Table du Maître — Assistant de Donjon

Application web pour **Maître de Donjon / Game Master** de Donjons & Dragons 5e.
Elle regroupe sur un seul écran tout ce qu'il faut pour animer une partie :

- les **fiches complètes des personnages** joueurs ;
- leurs **capacités, traits et sorts** réunis dans une vue d'ensemble ;
- la **trame de l'aventure** en cours (scènes, PNJ, quêtes, journal de session) ;
- des **outils de table** : lanceur de dés et suivi d'initiative.

Les données sont enregistrées dans une base SQLite locale (`data/gamemaster.db`) : aucune connexion internet ni compte n'est nécessaire. Une campagne d'exemple complète (« Les Ombres de Valmore ») est fournie pour découvrir l'outil immédiatement.

![Aperçu](https://img.shields.io/badge/D%26D-5e-c9a227) ![Node.js](https://img.shields.io/badge/Node.js-18%2B-3c873a)

## Fonctionnalités

### Tableau de bord
- Vue d'ensemble de la campagne (résumé, lieu, niveaux).
- Compteurs : personnages, PNJ, scènes jouées, quêtes actives.
- Scène en cours, groupe et points de vie, quêtes ouvertes, dernière note de session.

### Fiches de personnages (D&D 5e)
- Identité : joueur, race, classe, sous-classe, niveau, historique, alignement, XP.
- Six caractéristiques avec modificateurs calculés automatiquement.
- Classe d'armure, initiative, vitesse, perception passive.
- Points de vie (barre, PV temporaires, dés de vie, jets de mort).
- Jets de sauvegarde et 18 compétences avec maîtrise / expertise.
- Attaques (bonus au toucher calculé), capacités et traits, sorts par niveau.
- Emplacements de sorts interactifs (cliquer pour cocher/décocher).
- Équipement, bourse, apparence, personnalité, historique et notes du MJ.
- Création, modification, suppression et impression de la fiche.

### Capacités & sorts
- Vue agrégée de tout le groupe, filtrable par personnage, par type (capacité / sort) et par recherche.
- Détail des sorts : niveau, école, incantation, portée, concentration, rituel.

### Aventure
- **Trame** : scènes ordonnées, statuts (à venir / en cours / terminé), réordonnancement, contenu de préparation.
- **PNJ** : rôle, attitude, description et **secrets du MJ**.
- **Quêtes** : statuts (ouverte / en cours / terminée / échouée), récompenses, notes.
- **Journal de session** : compte rendu daté de chaque partie.

### Outils du MJ
- Lanceur de dés (d4 à d100, nombre de dés, modificateur, historique).
- Suivi d'initiative : ajout du groupe en un clic, initiative aléatoire, round et tour en cours, PV, combattants hors combat. L'état est conservé par campagne.

## Prérequis

- **Node.js 18 ou supérieur** (testé avec Node 20) et npm.
- Aucun autre service à installer.

## Installation

```bash
cd gameMasterAssistant
npm install
```

## Lancement

```bash
npm start
```

Puis ouvrez **http://127.0.0.1:3000** dans votre navigateur.

En développement, `npm run dev` redémarre automatiquement le serveur à chaque modification.

### Accès depuis une autre tablette / un autre poste du réseau

Par défaut, le serveur n'écoute que sur la machine locale (plus sûr). Pour y accéder depuis un autre appareil du même réseau :

```bash
HOST=0.0.0.0 PORT=3000 npm start
```

puis ouvrez `http://<IP-de-votre-machine>:3000`. Sur un réseau non fiable, évitez d'exposer l'application : elle n'a pas d'authentification.

## Prise en main rapide

1. La campagne d'exemple **Les Ombres de Valmore** est chargée au premier lancement.
2. Parcourez **Personnages** pour voir les fiches (Elara, Thorin, Lyra, Kael).
3. Ouvrez **Capacités & sorts** pour retrouver rapidement un sort ou un trait.
4. Dans **Aventure**, suivez la trame, les PNJ et les quêtes.
5. Utilisez **Outils du MJ** pendant la partie (dés + initiative).
6. Créez votre propre campagne avec **＋ Nouvelle** dans la barre latérale, puis ajoutez vos personnages.

## Données et sauvegarde

- Base de données : `data/gamemaster.db` (SQLite, mode WAL).
- Pour sauvegarder une campagne : copiez le fichier `data/gamemaster.db` (et, si présents, `gamemaster.db-wal` / `gamemaster.db-shm`) lorsque le serveur est arrêté.
- Pour restaurer : replacez le fichier au même emplacement.
- **Réinitialiser les données d'exemple** : arrêtez le serveur, supprimez le dossier `data/`, puis relancez `npm start`. La campagne de démonstration sera recréée.

## Structure du projet

```
gameMasterAssistant/
├── server.js              # Serveur Express + démarrage
├── src/
│   ├── db.js              # Connexion SQLite, schéma, helpers JSON
│   ├── seed.js            # Campagne et données d'exemple
│   └── routes.js          # API REST
├── public/
│   ├── index.html         # Coquille de l'application
│   ├── css/styles.css     # Thème et mise en page
│   └── js/
│       ├── app.js         # Routage, navigation, barre latérale
│       ├── api.js         # Client HTTP
│       ├── utils.js       # Modales, toasts, calculs, échappement
│       ├── labels.js      # Caractéristiques, compétences, statuts
│       └── views/         # Tableau de bord, personnages, capacités,
│                          # aventure, outils, formulaire de personnage
└── data/                  # Créé au démarrage (base SQLite)
```

## API (rappel)

Toutes les routes sont préfixées par `/api`. Les relations sont rattachées à une campagne.

| Méthode | Route | Description |
| --- | --- | --- |
| GET | `/campaigns` | Liste des campagnes |
| POST | `/campaigns` | Créer une campagne |
| GET / PATCH / DELETE | `/campaigns/:id` | Lire / modifier / supprimer |
| GET | `/campaigns/:id/overview` | Données du tableau de bord |
| GET | `/campaigns/:id/full` | Export complet (JSON) |
| GET | `/campaigns/:id/abilities` | Capacités et sorts agrégés |
| GET / POST | `/campaigns/:id/characters` | Personnages de la campagne |
| GET / PATCH / DELETE | `/characters/:id` | Fiche d'un personnage |
| GET / POST | `/campaigns/:id/npcs` | PNJ |
| GET / POST | `/campaigns/:id/scenes` | Scènes |
| GET / POST | `/campaigns/:id/quests` | Quêtes |
| GET / POST | `/campaigns/:id/notes` | Notes de session |
| POST | `/scenes/reorder` | Réordonner la trame |

## Stack technique

- **Backend** : Node.js, Express, better-sqlite3 (SQLite).
- **Frontend** : HTML/CSS/JavaScript natifs (modules ES), sans étape de build.
- **Thème** : sombre, inspiré des parchemins et du métal, responsive et imprimable.

## Dépannage

- **Port 3000 déjà utilisé** : lancez avec un autre port, par exemple `PORT=3001 npm start`.
- **Erreur d'installation de `better-sqlite3`** : vérifiez que Node 18+ et les outils de compilation sont disponibles, puis relancez `npm install`.
- **Page blanche / serveur injoignable** : vérifiez que `npm start` est bien en cours et que l'adresse est `http://127.0.0.1:3000`.
- **Repartir de zéro** : supprimez le dossier `data/` (voir plus haut).

## Licence

MIT. Les règles de Donjons & Dragons 5e appartiennent à Wizards of the Coast ; cette application est un outil d'assistance non officiel.
