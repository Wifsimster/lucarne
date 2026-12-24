import { foldText, type PlexGenre } from '@lucarne/plex';

export interface LibraryGenre {
  name: string;
  keys: readonly string[];
}

const FRENCH_NAMES: Readonly<Record<string, string>> = {
  'action adventure': 'Action et aventure',
  'action aventure': 'Action et aventure',
  adventure: 'Aventure',
  'awards show': 'Cérémonie',
  biography: 'Biographie',
  children: 'Jeunesse',
  comedy: 'Comédie',
  documentary: 'Documentaire',
  drama: 'Drame',
  enfants: 'Jeunesse',
  family: 'Familial',
  famille: 'Familial',
  fantasy: 'Fantastique',
  'film noir': 'Film noir',
  food: 'Cuisine',
  'game show': 'Jeu télévisé',
  history: 'Histoire',
  'home and garden': 'Maison et jardin',
  horror: 'Horreur',
  indie: 'Indépendant',
  kids: 'Jeunesse',
  'martial arts': 'Arts martiaux',
  'mini series': 'Mini-série',
  music: 'Musique',
  musical: 'Comédie musicale',
  mystery: 'Mystère',
  news: 'Actualités',
  reality: 'Téléréalité',
  'reality tv': 'Téléréalité',
  'sci fi': 'Science-fiction',
  'sci fi fantasy': 'Science-fiction et fantastique',
  'science fiction': 'Science-fiction',
  'science fiction fantastique': 'Science-fiction et fantastique',
  'science fiction fantasy': 'Science-fiction et fantastique',
  short: 'Court métrage',
  soap: 'Feuilleton',
  sports: 'Sport',
  talk: 'Talk-show',
  'talk show': 'Talk-show',
  travel: 'Voyage',
  'tv movie': 'Téléfilm',
  war: 'Guerre',
  'war politics': 'Guerre et politique',
};

const genreId = (title: string): string =>
  foldText(title)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

export const genreName = (title: string): string => FRENCH_NAMES[genreId(title)] ?? title;

export function groupGenres(genres: readonly PlexGenre[]): LibraryGenre[] {
  const groups = new Map<string, { name: string; keys: string[] }>();
  for (const { key, title } of genres) {
    const name = genreName(title);
    const id = genreId(name);
    const group = groups.get(id);
    if (!group) groups.set(id, { name, keys: [key] });
    else if (!group.keys.includes(key)) group.keys.push(key);
  }
  return [...groups].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, group]) => group);
}
