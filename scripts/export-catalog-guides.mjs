/**
 * Export the guide profiles the city pages use into the backend seed data.
 *
 * The frontend catalog is the source of truth for who travellers see, so the
 * Python list the city seed creates must be generated from it rather than kept
 * as a second hand-written copy.  The set is every guide the five city
 * experience files list, which is also the set the availability seed opens.
 *
 * Run from the repository root:
 *
 *   node scripts/export-catalog-guides.mjs          write the file
 *   node scripts/export-catalog-guides.mjs --check  fail if the file is stale
 *
 * Output: backend/scripts/catalog_guides.py
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = path.join(root, 'frontend/src/data');

const CITY_EXPERIENCE_FILES = [
  'kathmanduRichData.ts',
  'pokharaRichData.ts',
  'lalitpurRichData.ts',
  'bhaktapurRichData.ts',
  'bharatpurRichData.ts',
];

/** Load a TypeScript data module and return its named exports. */
const loadModule = (filePath) => {
  const source = fs.readFileSync(filePath, 'utf8');
  const js = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  }).outputText;
  const module = { exports: {} };
  const dir = path.dirname(filePath);
  // The data files import each other by relative path, so a relative require
  // has to resolve against the importing file, not this script.
  const localRequire = (id) => {
    if (!id.startsWith('.')) return require(id);
    const base = path.resolve(dir, id);
    const target = fs.existsSync(base) ? base : `${base}.ts`;
    return loadModule(target);
  };
  new Function('exports', 'require', 'module', '__filename', '__dirname', js)(
    module.exports,
    localRequire,
    module,
    filePath,
    dir
  );
  return module.exports;
};

const catalog = loadModule(path.join(dataDir, 'guidesData.ts')).allGuides;
const byId = new Map(catalog.map((guide) => [Number(guide.id), guide]));

const usedIds = new Set();
for (const file of CITY_EXPERIENCE_FILES) {
  const exported = Object.entries(loadModule(path.join(dataDir, file))).find(
    ([name, value]) => name.endsWith('RichData') && Array.isArray(value)
  );
  if (!exported) throw new Error(`No *RichData array exported by ${file}`);
  for (const experience of exported[1]) {
    for (const guide of experience.guides ?? []) usedIds.add(Number(guide.id));
  }
}

const missing = [...usedIds].filter((id) => !byId.has(id));
if (missing.length) {
  throw new Error(`City pages list guides missing from the catalog: ${missing.join(', ')}`);
}

/** Python string literal, quoted the way `repr()` would quote it. */
const pyString = (value) => {
  const text = String(value);
  if (text.includes("'") && !text.includes('"')) {
    return `"${text.replace(/\\/g, '\\\\')}"`;
  }
  return `'${text.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
};

const pyValue = (value) => {
  if (typeof value === 'string') return pyString(value);
  if (typeof value === 'boolean') return value ? 'True' : 'False';
  if (value === null || value === undefined) return 'None';
  if (Array.isArray(value)) return `[${value.map(pyValue).join(', ')}]`;
  if (typeof value === 'number') return String(value);
  throw new Error(`Cannot convert value to Python: ${JSON.stringify(value)}`);
};

const rows = [...usedIds].sort((a, b) => a - b).map((id) => {
  const guide = byId.get(id);
  return {
    id,
    name: guide.name,
    image: guide.image,
    role: guide.role,
    rating: guide.rating,
    reviews: guide.reviews,
    bio: guide.bio,
    languages: guide.languages,
    verified: guide.verified,
    lives_in: guide.livesIn,
    cities: guide.cities,
    gallery: guide.gallery,
  };
});

const lines = [
  '#!/usr/bin/env python3',
  '"""Catalog guide profiles used by the city pages and the city seed.',
  '',
  'Generated — do not edit by hand.  Regenerate from the frontend catalog with:',
  '',
  '    node scripts/export-catalog-guides.mjs',
  '',
  'It holds every guide the five city experience files list, so a fresh database',
  'can create the profiles a city page needs.  ``cities`` is the guide\'s service',
  'list in display order: the agency card shows the first city of its first guide.',
  '"""',
  '',
  'CATALOG_GUIDES = [',
];

for (const row of rows) {
  lines.push('    {');
  lines.push(`        "id": ${row.id},`);
  for (const [key, value] of Object.entries(row)) {
    if (key === 'id') continue;
    const literal = pyValue(value);
    if (typeof value === 'string' && value.length > 60) {
      lines.push(`        "${key}": (`, `            ${literal}`, '        ),');
    } else {
      lines.push(`        "${key}": ${literal},`);
    }
  }
  lines.push('    },');
}
lines.push(']', '');

const outputPath = path.join(root, 'backend/scripts/catalog_guides.py');
const contents = lines.join('\n');
const checkOnly = process.argv.includes('--check');

if (checkOnly) {
  const current = fs.existsSync(outputPath)
    ? fs.readFileSync(outputPath, 'utf8')
    : '';
  if (current !== contents) {
    console.error(
      `backend/scripts/catalog_guides.py is out of date with the frontend catalog.\n` +
        `Run: node scripts/export-catalog-guides.mjs`
    );
    process.exit(1);
  }
  console.log(`catalog_guides.py is up to date (${rows.length} guide profiles)`);
} else {
  fs.writeFileSync(outputPath, contents, 'utf8');
  console.log(
    `Wrote ${rows.length} guide profiles to ${path.relative(root, outputPath)}`
  );
}
