import { readFileSync } from 'node:fs';

const read = (file: string): unknown =>
  JSON.parse(readFileSync(new URL(`./fixtures/${file}`, import.meta.url), 'utf8'));

const FILES = read('search-fixtures.json') as Record<SearchFixture, string>;

export type SearchFixture = 'filmsSeries' | 'empty' | 'reasons';

export const searchFixture = (name: SearchFixture): unknown => read(`${FILES[name]}.json`);
