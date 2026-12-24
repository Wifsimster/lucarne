import { readFileSync } from 'fs';
import { join } from 'path';

const DIR = join(__dirname, '../../../packages/plex/test/fixtures');

const read = (file: string): unknown => JSON.parse(readFileSync(join(DIR, file), 'utf8'));

export type SearchFixture = 'filmsSeries' | 'empty' | 'reasons';

const FILES = read('search-fixtures.json') as Record<SearchFixture, string>;

export const searchFixture = (name: SearchFixture): unknown => read(`${FILES[name]}.json`);
