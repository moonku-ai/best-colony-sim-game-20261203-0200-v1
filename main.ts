// Emberfall Vale — the hand-in program (Node 22, standard library only).
//
// It assembles the entry the grader reads: the playable game and its
// screenshots, copied whole into the output directory, plus the
// dossier the kit library builds from them. Nothing here is
// generated or transformed, so running it twice over the same
// repository writes the same bytes twice.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//   node serve.ts        # play the game while developing

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  buildDossier,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The caps the scorer's gate states: game/ holds at most 993 files
// and directories and 48 MiB, index.html at most 1 MiB, screenshots/
// at most 4 files of at most 256 KiB each, dossier.json at most
// 1.5 MiB and its text at most 160 KiB.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function walkSizes(dir: string, base: string, acc: { path: string; bytes: number }[]): void {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) {
      walkSizes(full, base, acc);
    } else if (st.isFile()) {
      acc.push({ path: relative(base, full), bytes: st.size });
    }
  }
}

function describeOutput(dir: string): string[] {
  const lines: string[] = [];
  const found: { path: string; bytes: number }[] = [];
  walkSizes(dir, dir, found);
  found.sort((a, b) => (a.path < b.path ? -1 : 1));
  for (const f of found) lines.push(`  ${f.path} (${f.bytes} bytes)`);
  return lines;
}

mkdirSync(outDir, { recursive: true });
cpSync(join(repoRoot, 'game'), join(outDir, 'game'), { recursive: true });
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoRoot, 'screenshots'))) {
  cpSync(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
}

let dossier: string;
try {
  dossier = buildDossier(outDir, caps);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: dossier refused: ${err.message}`);
  console.error('output holds:');
  for (const line of describeOutput(outDir)) console.error(line);
  console.error(`caps used: dossier text at most ${caps.text_max_bytes} bytes, `
    + `${caps.screenshots.max} screenshots of at most ${caps.screenshots.max_bytes} bytes; `
    + `index.html at most ${INDEX_HTML_MAX_BYTES} bytes; paths at most ${GAME_PATH_MAX_BYTES} bytes`);
  process.exit(1);
}

writeFileSync(join(outDir, 'dossier.json'), dossier);
const indexBytes = readFileSync(join(outDir, 'game', 'index.html')).length;
console.log(`main.ts: wrote ${join(outDir, 'dossier.json')} (${dossier.length} bytes)`);
console.log(`main.ts: game/index.html is ${indexBytes} bytes; output holds:`);
for (const line of describeOutput(outDir)) console.log(line);
