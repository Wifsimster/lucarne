// Réglages du rendu de l'animation de démarrage (CLI seulement).
// Toutes les options : https://remotion.dev/docs/config
import { Config } from '@remotion/cli/config';

Config.setRspack(true);
Config.setVideoImageFormat('png'); // aplats sombres : pas de JPEG intermédiaire
Config.setColorSpace('bt709'); // le noir-bleu du fond doit sortir à l'identique du jeton bg
Config.setOverwriteOutput(true);
