const VOUVOIEMENT =
  /(?<![\p{L}\d_])(vous|votre|vos|êtes|pouvez|veuillez|ouvrez|saisissez|tapez|choisissez|vérifiez|scannez|appuyez|cliquez|sélectionnez|entrez|réessayez|connectez|patientez)(?![\p{L}\d_])/iu;
const ANGLAIS =
  /\b(play\w*|exit|back|start|stop|cancel|retry|settings|home|loading|error|close|next|previous|skip|resume|search|watch\w*|movies?|shows?|library|login|sign in|yes|done|enter|ok|live|trailers?)\b/i;

export function expectMicroCopyOf(strings: readonly string[]) {
  expect(strings.length).toBeGreaterThan(0);
  for (const s of strings) {
    expect(s).not.toMatch(VOUVOIEMENT);
    expect(s.replace(/plex\.tv\/link/g, '')).not.toMatch(ANGLAIS);
    expect(s).not.toMatch(/!/);
  }
}

export function stringsOf(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (typeof value === 'function') return [];
  if (value !== null && typeof value === 'object') return Object.values(value).flatMap(stringsOf);
  return [];
}
