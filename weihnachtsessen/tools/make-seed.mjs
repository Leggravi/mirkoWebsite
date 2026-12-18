// Erzeugt seed.sql aus data/desserts.json und data/mains.json
// Aufruf: node tools/make-seed.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dishes = [
  ...JSON.parse(readFileSync(join(root, 'data/mains.json'), 'utf8')),
  ...JSON.parse(readFileSync(join(root, 'data/desserts.json'), 'utf8')),
];

const q = (v) => (v === null || v === undefined ? 'NULL' : `'${String(v).replace(/'/g, "''")}'`);
const n = (v) => (v === null || v === undefined ? 'NULL' : Number(v));

const lines = ['-- automatisch erzeugt von tools/make-seed.mjs'];
for (const d of dishes) {
  lines.push(
    `INSERT OR IGNORE INTO dishes (id, name, category, emoji, colors, blurb, time_min, difficulty, vegetarian, image_url, image_credit, ingredients, steps) VALUES (` +
    [q(d.id), q(d.name), q(d.category), q(d.emoji), q(JSON.stringify(d.colors)), q(d.blurb), n(d.time_min), n(d.difficulty),
     d.vegetarian ? 1 : 0, q(d.image_url), q(d.image_credit), q(JSON.stringify(d.ingredients)), q(JSON.stringify(d.steps))].join(', ') + ');'
  );
}
writeFileSync(join(root, 'seed.sql'), lines.join('\n') + '\n');
console.log(`seed.sql mit ${dishes.length} Gerichten geschrieben`);
