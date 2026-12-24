# Animation de démarrage de lucarne

Projet Remotion local. La géométrie vient de `docs/identite/splash/geometrie.json`, écrit par `python3 docs/identite/src/build.py splash` ; les images clés et les courbes sont décrites dans `docs/identite/systeme-visuel.md`, section « Animation de démarrage ».

- `npm ci` : dépendances (hors des workspaces Yarn du dépôt).
- `npm run dev` : Remotion Studio, composition `Splash`.
- `npm run render` : MP4, WebP animé et image finale dans `docs/identite/splash/`.
- `npm run typecheck`.
