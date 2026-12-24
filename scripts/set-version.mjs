import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const VERSION_RE = /^\d+\.\d+\.\d+$/;

export const TARGETS = [
  { path: 'package.json', line: /^( {2}"version": ")([^"]+)(",?)$/m },
  { path: 'apps/expo/package.json', line: /^( {2}"version": ")([^"]+)(",?)$/m },
  { path: 'apps/vega/manifest.toml', line: /^(version = ")([^"]+)(")$/m },
  { path: 'packages/shared-ui/src/plex/device.ts', line: /^(const VERSION = ')([^']+)(';)$/m },
];

function readTargets(root) {
  return TARGETS.map(({ path, line }) => {
    const file = join(root, path);
    const text = readFileSync(file, 'utf8');
    const match = line.exec(text);
    if (!match) throw new Error(`${path} : ligne de version introuvable`);
    return { path, line, file, text, version: match[2] };
  });
}

export function readVersions(root = ROOT) {
  return Object.fromEntries(readTargets(root).map(({ path, version }) => [path, version]));
}

export function setVersion(version, root = ROOT) {
  if (!VERSION_RE.test(version ?? '')) throw new Error(`version invalide : ${version} (attendu : X.Y.Z)`);
  for (const { file, text, line } of readTargets(root)) {
    writeFileSync(file, text.replace(line, `$1${version}$3`));
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  setVersion(process.argv[2]);
  process.stdout.write(`version ${process.argv[2]} : ${TARGETS.map(({ path }) => path).join(', ')}\n`);
}
