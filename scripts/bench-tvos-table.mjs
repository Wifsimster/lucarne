#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

let dir = '';

const SKIP_S = Number(process.env.BENCH_SKIP_S ?? 8);
const TARGET_MIB = 400;
const TRACE_PROCESSOR = process.env.TRACE_PROCESSOR;

const TIMELINE_SQL = `select s.ts as ts,
 extract_arg(s.arg_set_id,'debug.Identifiers') as ident,
 extract_arg(s.arg_set_id,'debug.SurfaceType') as type,
 extract_arg(s.arg_set_id,'debug.JankyFrame') as janky,
 extract_arg(s.arg_set_id,'debug.FrameDurationInMsec') as dur
from slice s where s.name='gwsi_frameTimeline' order by s.ts;`;

const APP_WINDOW_SQL = `select min(s.ts) as lo, max(s.ts) as hi from slice s
join thread_track tt on s.track_id = tt.id join thread using(utid) join process p using(upid)
where p.name like 'ovh.battistella.lucarne%';`;

const PRESENTED_SQL = `select s.ts as ts, extract_arg(s.arg_set_id,'debug.value') as v
from slice s where s.name='gwsi_surfacePresented' order by s.ts;`;

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  const [header, ...body] = rows.filter((r) => r.length > 1 || r[0] !== '');
  return body.map((r) => Object.fromEntries(header.map((h, i) => [h, r[i]])));
}

function query(trace, sql) {
  const file = join(mkdtempSync(join(tmpdir(), 'bench-tp-')), 'q.sql');
  writeFileSync(file, sql);
  const out = execFileSync(TRACE_PROCESSOR, ['-q', file, trace], {
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  return parseCsv(
    out
      .split('\n')
      .filter((l) => /^["0-9]/.test(l))
      .join('\n') + '\n',
  );
}

const num = (text) => Number(String(text).replace(',', '.'));
const percentile = (values, p) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
};

const SESSION_GAP_S = 20;

const stats = (frames, dropped) => {
  const durations = frames.map((f) => num(f.dur));
  const spanS = frames.length > 1 ? Number(BigInt(frames[frames.length - 1].ts) - BigInt(frames[0].ts)) / 1e9 : 0;
  return {
    frames: frames.length,
    perSecond: spanS > 0 ? frames.length / spanS : 0,
    janky: frames.filter((f) => f.janky === 'true').length,
    dropped,
    renderP95: durations.length ? percentile(durations, 0.95) : 0,
    renderMax: durations.length ? Math.max(...durations) : 0,
  };
};

const WINDOW_MARGIN_BEFORE_NS = 1000000000n;

export function pickSurface(byApp, window, warn = () => {}) {
  const entries = [...byApp.entries()];
  const mostFrames = () => entries.reduce((a, b) => (b[1].length > a[1].length ? b : a));
  if (!window) {
    warn('fenêtre du processus de l’appli introuvable dans la trace, surface retenue : celle qui a le plus d’images');
    return mostFrames();
  }
  const inWindow = (frame) => {
    const ts = BigInt(frame.ts);
    return ts >= window.lo - WINDOW_MARGIN_BEFORE_NS && ts <= window.hi;
  };
  const scored = entries.map(([ident, list]) => [ident, list, list.filter(inWindow).length]);
  const best = scored.reduce((a, b) => (b[2] > a[2] ? b : a));
  if (best[2] === 0) {
    warn(
      'aucune surface ne présente d’image pendant la vie du processus de l’appli, surface retenue : celle qui a le plus d’images',
    );
    return mostFrames();
  }
  const busiest = mostFrames();
  if (busiest[0] !== best[0]) {
    warn(
      `la surface retenue (${best[0]}, ${best[2]} images pendant la vie de l’appli, ${best[1].length} au total) n’est pas celle qui a le plus d’images (${busiest[0]}, ${busiest[1].length})`,
    );
  }
  return [best[0], best[1]];
}

export function summarizeTimeline(frames, presented, skipS = SKIP_S, window = null, warn = () => {}) {
  const byApp = new Map();
  for (const frame of frames) {
    if (frame.type !== '2D') continue;
    const key = frame.ident.replace(/,\s*BufferID:\s*\d+/, '');
    if (!byApp.has(key)) byApp.set(key, []);
    byApp.get(key).push(frame);
  }
  if (byApp.size === 0) return null;
  const [ident, all] = pickSurface(byApp, window, warn);
  all.sort((a, b) => (BigInt(a.ts) < BigInt(b.ts) ? -1 : 1));
  const gap = BigInt(SESSION_GAP_S) * 1000000000n;
  let begin = 0;
  for (let i = 1; i < all.length; i++) {
    if (BigInt(all[i].ts) - BigInt(all[i - 1].ts) > gap) begin = i;
  }
  const session = all.slice(begin);
  const from = BigInt(session[0].ts);
  const steadyFrom = from + BigInt(Math.round(skipS * 1e9));
  const surface = /SurfaceID:\s*(\d+)/.exec(ident)?.[1];
  const droppedIn = (lo, hi) =>
    presented.filter(
      (p) =>
        BigInt(p.ts) >= lo &&
        BigInt(p.ts) < hi &&
        p.v.includes(`surfaceID:${surface},`) &&
        p.v.includes('surfaceType:2D') &&
        p.v.includes('isFrameDropped:1'),
    ).length;
  const end = BigInt(session[session.length - 1].ts) + 1n;
  const start = session.filter((f) => BigInt(f.ts) < steadyFrom);
  const steady = session.filter((f) => BigInt(f.ts) >= steadyFrom);
  return { start: stats(start, droppedIn(from, steadyFrom)), steady: stats(steady, droppedIn(steadyFrom, end)) };
}

function find(root, test) {
  if (!existsSync(root)) return null;
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      const found = find(join(root, entry.name), test);
      if (found) return found;
    } else if (test(entry.name)) return join(root, entry.name);
  }
  return null;
}

const RSS_SQL = `select max(c.value) as v from process_counter_track t
join process p using(upid) join counter c on c.track_id = t.id
where t.name = 'mem.rss' and p.name like 'ovh.battistella.lucarne%';`;

function peakRssMib(scene) {
  const trace = find(join(dir, scene, 'mem'), (n) => n === 'iter_1_vs_trace');
  const value = trace ? Number(query(trace, RSS_SQL)[0]?.v) : NaN;
  return Number.isFinite(value) && value > 0 ? value / 1048576 : null;
}

function plexSession(scene) {
  const file = join(dir, scene, 'journal.log');
  if (!existsSync(file)) return null;
  const records = readFileSync(file, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      try {
        return JSON.parse(line);
      } catch {
        return {};
      }
    });
  const start = records.find((r) => r.kind === 'start');
  const skipped = records.some((r) => r.skipped);
  return start ? { plex: start.plex === true, skipped } : null;
}

function peakPssMib(scene) {
  const report = find(join(dir, scene, 'mem'), (n) => /^app-foreground-kpi-report-\d.*\.json$/.test(n));
  if (!report) return null;
  const kpi = JSON.parse(readFileSync(report, 'utf8')).kpis?.find((k) => k.name === 'App Proportional Memory');
  const values = (kpi?.dataPerIteration ?? []).flat().map((p) => p.value);
  return values.length ? { mib: Math.max(...values) / 1024, n: values.length } : null;
}

function fluidity(scene) {
  const trace = find(join(dir, scene, 'fluid'), (n) => n === 'iter_1_vs_trace');
  if (!trace) return null;
  const [bounds] = query(trace, APP_WINDOW_SQL);
  const window =
    /^\d+$/.test(bounds?.lo ?? '') && /^\d+$/.test(bounds?.hi ?? '')
      ? { lo: BigInt(bounds.lo), hi: BigInt(bounds.hi) }
      : null;
  return summarizeTimeline(query(trace, TIMELINE_SQL), query(trace, PRESENTED_SQL), SKIP_S, window, (message) =>
    process.stderr.write(`avertissement (${scene}) : ${message}\n`),
  );
}

const fixed = (value, digits = 1) => (value === null || value === undefined ? 'n/d' : value.toFixed(digits));

function main(args) {
  const [resultsDir, ...scenes] = args;
  if (!resultsDir || scenes.length === 0) {
    process.stderr.write('usage: bench-tvos-table.mjs <dossier-de-resultats> <scène>...\n');
    process.exit(2);
  }
  if (!TRACE_PROCESSOR) {
    process.stderr.write('TRACE_PROCESSOR (trace_processor_shell du SDK Vega) n’est pas défini\n');
    process.exit(2);
  }
  dir = resultsDir;
  process.stdout.write(`${buildTable(scenes)}\n`);
}

function buildTable(scenes) {
  const lines = [
    '| Effet | Affiché | PSS (Mio) | Démarrage (8 premières s) : images / saccadées / rendu max (ms) | Régime établi : images/s | saccadées / total | perdues | rendu p95 / max (ms) |',
    '|---|---|---|---|---|---|---|---|',
  ];
  let peak = null;
  const notes = [];
  for (const scene of scenes) {
    const pss = peakPssMib(scene);
    const flu = fluidity(scene);
    const rss = pss ? null : peakRssMib(scene);
    const plex = plexSession(scene);
    if (plex)
      notes.push(`${scene} : session Plex ${plex.plex ? 'trouvée' : 'absente'}${plex.skipped ? ', scène sautée' : ''}`);
    if (pss && (peak === null || pss.mib > peak)) peak = pss.mib;
    const st = flu?.start;
    const sd = flu?.steady;
    lines.push(
      `| ${scene} | à confirmer par Damien | ${pss ? `${fixed(pss.mib, 0)} (${pss.n} relevés)` : rss === null ? 'n/d' : `n/d, RSS ${fixed(rss, 0)}`} | ${st ? `${st.frames} / ${st.janky} / ${fixed(st.renderMax)}` : 'n/d'} | ${sd ? fixed(sd.perSecond) : 'n/d'} | ${sd ? `${sd.janky} / ${sd.frames}` : 'n/d'} | ${sd ? sd.dropped : 'n/d'} | ${sd ? `${fixed(sd.renderP95)} / ${fixed(sd.renderMax)}` : 'n/d'} |`,
    );
  }
  lines.push(
    '',
    ...notes,
    peak === null
      ? 'PSS : aucun relevé.'
      : `PSS max sur les scènes mesurées : ${fixed(peak, 0)} Mio (objectif : moins de ${TARGET_MIB} Mio)`,
  );
  return lines.join('\n');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main(process.argv.slice(2));
