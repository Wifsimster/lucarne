## But

Savoir ce que le lecteur Vega lit réellement depuis notre serveur Plex avant d'écrire le vrai lecteur. C'est le plus gros risque du projet : l'appli Plex officielle ne lit en direct que du H.264 + AAC jusqu'à 7 Mbit/s.

## À faire

Une appli jetable, avec des URL de test saisies au clavier ou passées en argument. Aucun jeton dans le code ni dans le dépôt.

Partir du lecteur Vega du modèle (`packages/shared-ui/src/utils/VideoHandler.kepler.ts`), qui ne connaît que le mode URL.

1. Mode URL (`VideoPlayer` de `@amazon-devices/react-native-w3cmedia`) sur une URL HTTPS `*.plex.direct` :
   - MP4 H.264 + AAC ;
   - MKV H.264 + AC3 ;
   - MKV HEVC Main 10 4K HDR10 + EAC3 ;
   - MKV avec une piste SRT intégrée, puis un SRT externe ;
   - pour chaque fichier, le résultat de `decodingInfo()`.
2. Même fichier en `http://<ip>:32400` pour savoir si le HTTP en clair passe depuis la mise à jour de septembre 2026.
3. Mode MSE : brancher Shaka dans `VideoHandler.kepler.ts`, repris de `vega-video-sample` (`shaka-setup/`, `src/w3cmedia/shakaplayer/ShakaPlayer.ts` ; ce modèle embarque 4.8.5-r1.2, la doc cite 4.16.13). Lire le transcodage HLS Plex (`/video/:/transcode/universal/start.m3u8`, segments MPEG-TS) avec Shaka (`sequenceMode`), puis avec le portage hls.js. Tester aussi les sous-titres texte dans les deux cas.
4. Mesurer le temps entre l'appui sur lecture et la première image, et regarder la RAM avec `vlcm list`.

## Preuve attendue

- Un tableau dans `docs/spike-lecture.md` : fichier, mode, résultat (lu, refusé, image noire), temps jusqu'à la première image, `decodingInfo()`.
- Une décision écrite : quel lecteur MSE, et le profil de codecs pour le direct play.
- Photos de la TV pour les cas lus, prises par Damien.

## Bloqué par Damien

- Essais sur la TV.
- Contrôle sans modification : "Connexions sécurisées" de Plex sur "Préférées", et Pi-hole qui résout `*.plex.direct`.

Dépend du ticket socle.
