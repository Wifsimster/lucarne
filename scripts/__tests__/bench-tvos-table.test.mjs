import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pickSurface } from '../bench-tvos-table.mjs';

const S = 1000000000n;
const frames = (times) => times.map((t) => ({ ts: String(BigInt(t) * S) }));
const window = { lo: 100n * S, hi: 110n * S };

test('une surface qui apparaît après la fin de l’appli ne l’emporte pas sur une scène à une image', () => {
  const after = (offsetMs) => ({ ts: String(110n * S + BigInt(offsetMs) * 1000000n) });
  const byApp = new Map([
    ['app', frames([105])],
    ['autre', [after(420), after(600), after(900), after(2000)]],
  ]);
  const warnings = [];
  const [ident] = pickSurface(byApp, window, (m) => warnings.push(m));
  assert.equal(ident, 'app');
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /n’est pas celle qui a le plus d’images/);
});

test('la surface la plus active pendant la vie de l’appli est retenue sans avertissement', () => {
  const byApp = new Map([
    ['app', frames([101, 102, 103, 104])],
    ['autre', frames([101])],
  ]);
  const warnings = [];
  const [ident] = pickSurface(byApp, window, (m) => warnings.push(m));
  assert.equal(ident, 'app');
  assert.deepEqual(warnings, []);
});

test('sans fenêtre, repli sur la surface qui a le plus d’images, avec avertissement', () => {
  const byApp = new Map([
    ['petite', frames([101])],
    ['grande', frames([101, 102, 103])],
  ]);
  const warnings = [];
  const [ident] = pickSurface(byApp, null, (m) => warnings.push(m));
  assert.equal(ident, 'grande');
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /fenêtre du processus de l’appli introuvable/);
});

test('aucune image dans la fenêtre : repli sur la surface qui a le plus d’images, avec avertissement', () => {
  const byApp = new Map([
    ['petite', frames([50])],
    ['grande', frames([50, 51, 120])],
  ]);
  const warnings = [];
  const [ident] = pickSurface(byApp, window, (m) => warnings.push(m));
  assert.equal(ident, 'grande');
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /aucune surface ne présente d’image/);
});
