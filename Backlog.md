Evolution à prévoir
- Abonnement Doctrine pour rafraîchir `updated_at` de la campagne lors des modifications de ses enfants.
- Refresh token et révocation serveur des JWT.
- Vérification d'email, réinitialisation de mot de passe et limitation de débit sur `login`/`register`.
- Gestion des membres par le MJ (retirer un joueur, changer son rôle, réassigner une fiche). => une fiche personnage non-assignée peut être retirer de la campagne
- Export/import de campagne au format JSON depuis l'interface.
- Pagination ou recherche serveur si le volume de données augmente.
- Tests automatisés versionnés dans le dépôt.
- Application mobile ou client tiers s'appuyant sur l'API JWT.
- Ajout d'autres rulepacks (ex. Powered by the Apocalypse, Blades in the Dark) via `GameSystemInterface`.
