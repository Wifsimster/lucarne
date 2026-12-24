import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { TARGETS, readVersions, setVersion } from '../set-version.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const PATHS = TARGETS.map(({ path }) => path);

function copy(t) {
  const root = mkdtempSync(join(tmpdir(), 'lucarne-version-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const path of PATHS) cpSync(join(ROOT, path), join(root, path), { recursive: true });
  return root;
}

test('le dépôt porte la même version partout', () => {
  assert.equal(new Set(Object.values(readVersions())).size, 1, JSON.stringify(readVersions()));
});

test('une release change la version partout, et rien d’autre', (t) => {
  const root = copy(t);
  setVersion('1.0.0', root);
  setVersion('12.34.56', root);
  assert.deepEqual(readVersions(root), Object.fromEntries(PATHS.map((path) => [path, '12.34.56'])));
  for (const path of PATHS) {
    const before = readFileSync(join(ROOT, path), 'utf8').split('\n');
    const after = readFileSync(join(root, path), 'utf8').split('\n');
    assert.equal(after.length, before.length, path);
    assert.equal(after.filter((line, index) => line !== before[index]).length, 1, path);
  }
});

test('une version invalide est refusée', (t) => {
  const root = copy(t);
  for (const version of [undefined, '', 'v1.2.3', '1.2', '1.2.3"']) {
    assert.throws(() => setVersion(version, root), /version invalide/);
  }
  assert.deepEqual(readVersions(root), readVersions());
});

test('une ligne de version introuvable arrête tout avant la première écriture', (t) => {
  const root = copy(t);
  writeFileSync(join(root, PATHS.at(-1)), 'export {};\n');
  assert.throws(() => setVersion('9.9.9', root), /ligne de version introuvable/);
  assert.equal(readFileSync(join(root, PATHS[0]), 'utf8'), readFileSync(join(ROOT, PATHS[0]), 'utf8'));
});

test('le commit de release embarque chaque fichier versionné', () => {
  const { plugins } = JSON.parse(readFileSync(join(ROOT, '.releaserc.json'), 'utf8'));
  const [, git] = plugins.find(([name]) => name === '@semantic-release/git');
  assert.deepEqual(git.assets, PATHS);
});
