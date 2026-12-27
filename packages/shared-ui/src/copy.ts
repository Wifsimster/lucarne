import type { UpdateStatus } from './update/updater';

export interface HelloCopy {
  title: string;
  body: string;
  start: string;
}

const WEEKDAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MONTHS = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
];

export const copy = {
  hello: {
    title: 'Relier lucarne à Plex',
    body: 'Sur ton téléphone, ouvre plex.tv/link et tape le code qui s’affichera ici.',
    start: 'Commencer',
  } satisfies HelloCopy,
  connexion: {
    title: 'Relier lucarne à Plex',
    instruction: 'Sur ton téléphone, ouvre plex.tv/link et tape ce code :',
    help: 'Ou scanne le QR code. Le code se renouvelle tout seul.',
    qr: 'QR code vers plex.tv/link',
    cancel: 'Annuler',
    searching: 'Je cherche ton serveur Plex.',
    choose: 'Choisis ton serveur',
    owned: 'Ton serveur',
    shared: 'Partagé avec toi',
    retry: 'Réessayer',
    changeServer: 'Changer de serveur',
    serverDown: {
      title: 'Le serveur Plex ne répond pas',
      body: 'Vérifie que l’ordinateur qui fait tourner Plex est allumé et branché au même réseau.',
    },
    noServer: {
      title: 'Aucun serveur Plex sur ce compte',
      body: 'Ajoute ton serveur à ton compte sur plex.tv, puis réessaie.',
    },
    network: {
      title: 'Plex ne répond pas',
      body: 'Vérifie que la clé est bien connectée à internet.',
    },
  },
  home: {
    signOut: 'Se déconnecter',
    settings: 'Réglages',
    nothingToResume: 'Rien en cours. Choisis un film dans Films ou Séries.',
    hero: {
      movie: 'Film',
      show: 'Série',
    },
  },
  settings: {
    title: 'Réglages',
    server: (name: string) => `Serveur : ${name}`,
    version: (version: string, device: string) => `lucarne ${version} · ${device}`,
    back: 'Revenir',
    on: 'activé',
    off: 'désactivé',
    sections: {
      playback: 'Lecture',
      display: 'Affichage',
      update: 'Mises à jour',
      account: 'Compte',
    },
    autoSkip: {
      label: 'Passer les génériques',
      help: 'Dans les séries, après un décompte de quelques secondes.',
    },
    autoNext: {
      label: 'Enchaîner les épisodes',
      help: 'L’épisode suivant démarre tout seul au générique de fin.',
    },
    quality: {
      label: 'Qualité maximale',
      help: 'À baisser si la lecture se coupe souvent.',
      choice: { auto: 'Automatique', '1080': '1080p', '720': '720p', '480': '480p' },
    },
    seekStep: {
      label: 'Avance et recul',
      help: 'Durée d’un appui sur les flèches pendant la lecture.',
      choice: (seconds: number) => `${seconds} s`,
    },
    motion: {
      label: 'Réduire les animations',
      help: 'Les cartes grandissent sans glisser, les fondus sont plus courts.',
    },
    contrast: {
      label: 'Contraste renforcé',
      help: 'Les panneaux deviennent opaques et le contour du focus s’écarte.',
    },
    autoUpdate: {
      label: 'Mise à jour automatique',
      help: 'La nouvelle version s’installe quand tu quittes lucarne.',
    },
    update: {
      status: {
        idle: () => ({ label: 'Chercher une mise à jour', detail: 'Pas encore vérifié depuis l’ouverture.' }),
        checking: () => ({ label: 'Chercher une mise à jour', detail: 'Vérification en cours…' }),
        current: () => ({ label: 'Chercher une mise à jour', detail: 'Tu as la dernière version.' }),
        available: (version: string, installable: boolean) =>
          installable
            ? { label: `Installer la version ${version}`, detail: 'lucarne se fermera pendant l’installation.' }
            : { label: `Version ${version} disponible`, detail: 'Elle s’installe depuis l’ordinateur.' },
        downloading: (version: string) => ({ label: `Version ${version}`, detail: 'Téléchargement en cours…' }),
        ready: (version: string) => ({
          label: `Installer la version ${version}`,
          detail: 'Téléchargée. lucarne se fermera pendant l’installation.',
        }),
        permission: (version: string) => ({
          label: `Installer la version ${version}`,
          detail: 'Autorise d’abord lucarne à installer des applis.',
        }),
        installing: (version: string) => ({ label: `Version ${version}`, detail: 'Installation en cours…' }),
        failed: () => ({ label: 'Chercher une mise à jour', detail: 'La mise à jour a échoué. Réessaie plus tard.' }),
      } satisfies Record<UpdateStatus, (version: string, installable: boolean) => { label: string; detail: string }>,
    },
    signOut: {
      label: 'Se déconnecter',
      confirm: 'Appuie encore pour te déconnecter',
      help: 'Il faudra un nouveau code pour relier lucarne à Plex.',
    },
  },
  loading: 'Chargement en cours',
  holdHint: 'Appui long : fiche',
  openDetail: 'Ouvrir la fiche',
  tabs: {
    label: 'Navigation',
    home: 'Accueil',
    movies: 'Films',
    shows: 'Séries',
    search: 'Recherche',
  },
  rows: {
    resume: 'Reprendre',
    onDeck: 'À suivre',
    recent: 'Ajoutés récemment',
  },
  cards: {
    watched: 'vu',
    watchedShow: 'vue en entier',
    left: (count: string, plural: boolean) => (plural ? `${count} épisodes non vus` : `${count} épisode non vu`),
  },
  search: {
    field: 'Champ de recherche',
    placeholder: 'Films et séries',
    keyboard: 'Clavier de recherche',
    keys: {
      space: { label: 'Espace', name: 'Espace' },
      delete: { label: 'Supprimer', name: 'Supprimer la dernière lettre' },
      clear: { label: 'Tout effacer', name: 'Tout effacer' },
    },
    recent: 'Recherches récentes',
    clearHistory: 'Effacer l’historique',
    movies: 'Films',
    shows: 'Séries',
    count: (count: number, more: boolean) =>
      more
        ? count === 1
          ? 'plus d’un résultat'
          : `plus de ${count} résultats`
        : count === 1
          ? '1 résultat'
          : `${count} résultats`,
    loading: 'Recherche…',
    none: (query: string) => `Aucun résultat pour « ${query} »`,
    noneHint: 'Vérifie l’orthographe ou essaie un titre plus court.',
    noneScope: (server: string) => `La recherche porte sur les films et les séries du serveur ${server}.`,
    watchedLabel: { all: 'Tous les résultats', unwatched: 'Résultats non vus', watched: 'Résultats vus' },
    noneFiltered: 'Aucun résultat avec ce filtre.',
    announce: (movies: number, shows: number) => {
      if (movies + shows === 0) return 'Aucun résultat';
      const parts: string[] = [];
      if (movies > 0) parts.push(movies === 1 ? '1 film' : `${movies} films`);
      if (shows > 0) parts.push(shows === 1 ? '1 série' : `${shows} séries`);
      return parts.join(', ');
    },
  },
  library: {
    empty: 'Cette bibliothèque est vide. Les fichiers ajoutés dans Plex apparaîtront ici.',
    missing: {
      movie: 'Aucune bibliothèque de films sur ce serveur.',
      show: 'Aucune bibliothèque de séries sur ce serveur.',
    },
    loadingMore: 'Chargement de la suite',
    vf: {
      chip: 'VF',
      label: 'Films en VF',
      suffix: 'en VF',
    },
    filtersLabel: 'Filtres',
    watched: {
      chip: { all: 'Tous', unwatched: 'Non vus', watched: 'Vus' },
      label: {
        movie: { all: 'Tous les films', unwatched: 'Films non vus', watched: 'Films vus' },
        show: {
          all: 'Toutes les séries',
          unwatched: 'Séries avec des épisodes non vus',
          watched: 'Séries entièrement vues',
        },
      },
      word: {
        unwatched: {
          movie: (plural: boolean) => (plural ? 'non vus' : 'non vu'),
          show: (plural: boolean) => (plural ? 'non vues' : 'non vue'),
        },
        watched: {
          movie: (plural: boolean) => (plural ? 'vus' : 'vu'),
          show: (plural: boolean) => (plural ? 'vues' : 'vue'),
        },
      },
    },
    letters: {
      label: 'Index des titres',
      letter: (letter: string) => `Titres en ${letter}`,
      other: 'Titres qui commencent par un chiffre ou un signe',
    },
    browse: {
      title: 'Trier et filtrer',
      genre: 'Genre',
      sort: 'Trier par',
      allGenres: 'Tous les genres',
      noGenres: 'La liste des genres n’a pas pu être lue sur le serveur.',
      sortChip: {
        title: 'Tri : titre',
        added: 'Tri : ajout',
        released: 'Tri : sortie',
        rating: 'Tri : note',
      },
      sortName: {
        title: { name: 'Titre', detail: 'De A à Z' },
        added: { name: 'Date d’ajout', detail: 'Les derniers ajoutés d’abord' },
        released: { name: 'Date de sortie', detail: 'Les plus récents d’abord' },
        rating: { name: 'Note du public', detail: 'Les mieux notés d’abord' },
      },
    },
    none: { movie: 'Aucun film', show: 'Aucune série' },
    count: {
      movie: (total: string, plural: boolean) => `${total}\u00a0${plural ? 'films' : 'film'}`,
      show: (total: string, plural: boolean) => `${total}\u00a0${plural ? 'séries' : 'série'}`,
    },
  },
  detail: {
    back: 'Revenir',
    resumeAt: (clock: string) => `Reprendre à ${clock}`,
    resumeEpisode: (label: string) => `Reprendre ${label}`,
    playEpisode: (label: string) => `Lire ${label}`,
    play: 'Lire',
    fromStart: 'Depuis le début',
    tracksButton: 'Audio et sous-titres',
    watched: 'Vu',
    markWatched: 'Marquer comme vu',
    markUnwatched: 'Marquer comme non vu',
    markSeason: (watched: boolean) => (watched ? 'Marquer la saison vue' : 'Marquer la saison non vue'),
    markShow: (watched: boolean) => (watched ? 'Marquer la série vue' : 'Marquer la série non vue'),
    markShowConfirm: 'Toute la série : confirmer',
    markFailed: 'Le changement n’a pas pu être gardé sur le serveur.',
    overline: 'Films',
    showOverline: 'Séries',
    file: 'Fichier',
    audio: 'Audio',
    subtitles: 'Sous-titres',
    none: 'Aucun',
    forced: 'forcé',
    more: (count: number) => `et ${count} de plus`,
    season: (index: number) => (index === 0 ? 'Épisodes spéciaux' : `Saison ${index}`),
    seasons: (count: number) => (count === 1 ? '1 saison' : `${count} saisons`),
    noEpisode: 'Aucun épisode dans cette saison.',
    noSeason: 'Aucune saison sur le serveur.',
    episodeCount: (count: number) => (count === 1 ? '1 épisode' : `${count} épisodes`),
    missing: 'Cette fiche n’existe plus sur le serveur.',
    episode: (season: number | null, episode: number | null) => `Saison ${season ?? '?'} · Épisode ${episode ?? '?'}`,
  },
  release: {
    next: (label: string, day: string) => `Prochain épisode : ${label}, ${day}`,
    today: 'aujourd’hui',
    tomorrow: 'demain',
    day: (weekday: number, day: number, month: number) =>
      `${WEEKDAYS[weekday]} ${day === 1 ? '1er' : day} ${MONTHS[month]}`,
  },
  language: {
    VF: 'version française',
    VA: 'version originale anglaise',
    VO: 'version originale',
    'ST FR': 'sous-titres français',
  },
  time: {
    remaining: (duration: string) => `encore ${duration}`,
    hours: (hours: number, minutes: string) => `${hours} h ${minutes}`,
    minutes: (minutes: number) => `${minutes} min`,
  },
  tracks: {
    title: 'Audio et sous-titres',
    audio: 'Audio',
    subtitles: 'Sous-titres',
    none: 'Aucun',
    unknown: 'Langue inconnue',
    forced: 'forcés',
    hearingImpaired: 'malentendants',
    burned: 'incrusté',
    commentary: 'Commentaire',
    forcedShort: 'Forcés',
    sdh: 'SDH',
    descriptive: 'Audiodescription',
    mono: 'mono',
    stereo: 'stéréo',
    channels: (count: number) => `${count} canaux`,
    restartHint: 'Certains sous-titres relancent la lecture.',
    empty: 'Aucune piste dans ce fichier.',
    failed: 'Ce choix n’a pas pu être appliqué.',
    saveFailed: 'Le choix n’a pas pu être gardé sur le serveur.',
  },
  player: {
    tracks: 'Audio et sous-titres',
    play: 'Reprendre',
    pause: 'Pause',
    exit: 'Quitter',
    back: 'Revenir',
    progress: 'Progression de la lecture',
    chapter: (index: number) => `Chapitre ${index}`,
    endsAt: (hours: number, minutes: string) => `fin à ${hours} h ${minutes}`,
    quality: (label: string) => `Qualité ${label}`,
    skip: {
      intro: 'Passer le générique',
      next: 'Épisode suivant',
      remaining: (seconds: number) => `Générique · encore ${seconds} s`,
      nextIn: (seconds: number) => `Épisode suivant · dans ${seconds} s`,
      skipIn: (seconds: number) => `Générique passé dans ${seconds} s`,
      nextName: (title: string) => `Épisode suivant, ${title}`,
    },
    unreadable: 'Ce fichier ne se lit pas tel quel sur la clé.',
    failure: {
      notYet: 'Ce fichier ne peut pas encore être lu',
      server: 'Le serveur ne répond pas comme prévu',
      timeout: 'La lecture n’a pas démarré',
      refusedByDevice: 'La clé a refusé ce fichier',
      refusedByPlayer: 'Ce fichier n’a pas pu être lu',
      load: 'Impossible de préparer la lecture',
      file: (resolution: string, video: string, audio: string, container: string) =>
        `Fichier : ${resolution} · ${video} · ${audio} · ${container}`,
      container: (container: string) => `Conteneur ${container} pas encore pris en charge (MP4 ou MOV attendus).`,
      video: (video: string) => `Vidéo ${video} pas encore prise en charge (H.264 attendu).`,
      audio: (audio: string) => `Audio ${audio} pas encore pris en charge (AAC ou Dolby Digital attendus).`,
      hdr: 'Image HDR pas encore prise en charge.',
      bitrate: (kbps: number, max: number) => `Débit de ${kbps} kbit/s au-dessus de la limite de ${max} kbit/s.`,
      noFile: 'Aucun fichier à lire pour ce titre.',
      http: (status: number) => `Réponse HTTP ${status} du serveur.`,
      network: (message: string) => `Connexion au serveur impossible : ${message}.`,
      noFrame: (seconds: number, stage: string) => `Aucune image après ${seconds} s (étape : ${stage}).`,
      playerError: (code: number | null, message: string) =>
        `Erreur du lecteur${code === null ? '' : ` ${code}`}${message === '' ? '' : ` : ${message}`}.`,
      loadDetail: 'Les informations du fichier n’ont pas pu être lues sur le serveur.',
    },
  },
} as const;
