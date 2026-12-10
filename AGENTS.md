# Travail sur Clinamen

1. **Branche / worktree dédiée** : créer ou utiliser une branche de travail (en worktree isolé si plusieurs agents travaillent en parallèle) pour chaque modification du projet. Réserver `main` strictement à l’intégration des branches.
2. **MR / PR obligatoire et attente de relecture avant fusion** : ouvrir systématiquement une Merge Request / Pull Request (`gh pr create`) ciblant `main` et **s’arrêter sans fusionner** — attendre la relecture (ex. revue croisée par Codex) et le feu vert explicite de l’utilisateur avant tout `gh pr merge`.
3. **Release versionnée à chaque fusion** : à chaque merge dans `main`, incrémenter la version dans `clinamen/package.json`, archiver l’édition autonome `clinamen/editions/clinamen-vX.Y.html` (sans jamais écraser les éditions antérieures), poser un tag Git annoté `clinamen-vX.Y` sur le commit de fusion et publier la GitHub Release (`gh release create`) avec la procédure de retour arrière explicite.
