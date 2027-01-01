// Makes lib/places.json.gz (towns) and lib/price-levels.js (exchange rates and price levels). Run `npm run world` about once a month.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { WORLD } from '../lib/countries.js';

const LIB = path.join(import.meta.dirname, '..', 'lib'), tmp = mkdtempSync(path.join(tmpdir(), 'world-'));
const pack = (spec, name) => { const dir = mkdtempSync(path.join(tmp, 'p-')); writeFileSync(path.join(dir, 'package.json'), '{}'); execFileSync('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund', spec], { cwd: dir, shell: process.platform === 'win32' }); return path.join(dir, 'node_modules', name); };
const json = f => JSON.parse(readFileSync(f, 'utf8')), FX = '@fawazahmed0/currency-api', usd = dir => json(path.join(dir, 'v1/currencies/usd.json'));
try {
  // Towns: GeoNames (CC BY 4.0). Names and places from cities.json, population from all-the-cities, biggest first.
  const C = pack('cities.json', 'cities.json'), A = pack('all-the-cities@3.1.0', 'all-the-cities'), pop = new Map(), key = (c, r, n) => `${c}|${r}|${n}`;
  for (const x of createRequire(import.meta.url)(A)) { const k = key(x.country, x.adminCode, x.name); pop.set(k, Math.max(pop.get(k) || 0, x.population)); }
  const region = new Map(json(path.join(C, 'admin1.json')).map(a => [a.code, a.name])), out = {};
  for (const x of json(path.join(C, 'cities.json'))) (out[x.country] ??= []).push({ ...x, pop: pop.get(key(x.country, x.admin1, x.name)) || 0 });
  const places = {}; let n = 0;
  for (const { code } of WORLD) { const seen = new Set(), regions = [], rows = [];
    for (const x of (out[code] || []).sort((a, b) => b.pop - a.pop)) { const r = region.get(`${code}.${x.admin1}`) || '', k = x.name + '|' + r; if (seen.has(k) || /[\t\n]/.test(x.name)) continue; seen.add(k); if (!regions.includes(r)) regions.push(r); rows.push([x.name, regions.indexOf(r), (+x.lat).toFixed(3), (+x.lng).toFixed(3)].join('\t')); }
    if (rows.length) { places[code] = { regions, rows: rows.join('\n') }; n += rows.length; } }
  writeFileSync(path.join(LIB, 'places.json.gz'), gzipSync(JSON.stringify(places), { level: 9 }));

  // Price level: what a dollar's worth of money buys there compared with the US, from the World Bank's purchasing power figures (CC BY 4.0).
  const csv = await (await fetch('https://raw.githubusercontent.com/datasets/ppp/main/data/ppp-gdp.csv')).text(), ppp = {};
  for (const m of csv.matchAll(/,([A-Z]{2}),(\d{4}),([\d.e+-]+)\s*$/gm)) if (!(ppp[m[1]]?.[0] >= +m[2])) ppp[m[1]] = [+m[2], +m[3]];
  const year = Math.max(...Object.values(ppp).map(p => p[0])), then = usd(pack(`${FX}@${year}.7.1`, FX)).usd, latest = usd(pack(FX, FX)), now = latest.usd;
  // Places with no figures of their own use a close neighbour's or the country they belong to. Taiwan is not in the World Bank's list, so its level is our estimate.
  const LIKE = { GP: 'FR', MQ: 'FR', RE: 'FR', GF: 'FR', YT: 'FR', BL: 'FR', MF: 'FR', PM: 'FR', MC: 'FR', NC: 'FR', PF: 'FR', WF: 'FR', GG: 'GB', JE: 'GB', IM: 'GB', GI: 'GB', FK: 'GB', SH: 'GB', AX: 'FI', LI: 'CH', VA: 'IT', SJ: 'NO', NF: 'AU', CX: 'AU', CC: 'AU', CK: 'NZ', NU: 'NZ', TK: 'NZ', AS: 'US', GU: 'US', MP: 'US', AI: 'AG', MS: 'AG', BQ: 'AW', CW: 'AW', SX: 'AW', EH: 'MA' }, KNOWN = { TW: 0.42 };
  // No guide where official exchange rates and street prices are far apart or figures are missing. Mechanics there set the price.
  const SKIP = ['CU', 'IR', 'KP', 'MM', 'SD', 'SS', 'SY', 'VE', 'YE', 'ZW', 'IO'], cur = Object.fromEntries(WORLD.map(w => [w.code, w.currency]));
  const level = cc => { if (KNOWN[cc]) return KNOWN[cc]; const p = ppp[cc], r = then[cur[cc].toLowerCase()]; if (!p || p[0] < year - 8 || !r) return LIKE[cc] && level(LIKE[cc]); const l = p[1] / r; return l < 0.05 ? p[1] : l; }; // a tiny result means the World Bank counts that country in dollars
  const rows = []; for (const { code } of WORLD) { if (SKIP.includes(code)) continue; const l = level(code), r = now[cur[code].toLowerCase()]; if (!(l > 0.1 && l < 1.4 && r)) { console.warn('No price guide:', code, l, r); continue; } rows.push(`${code} ${+r.toPrecision(5)} ${l.toFixed(3)}`); }
  writeFileSync(path.join(LIB, 'price-levels.js'), `// Made by scripts/world-data.js, do not edit. For each country: its money per US dollar on ${latest.date}, and its price level in ${year} (1 is the United States).\nexport const RATES_DATE = '${latest.date}';\nexport const LEVELS_BY_COUNTRY = Object.fromEntries(\`${rows.join(';')}\`.split(';').map(r => { const [cc, perDollar, level] = r.split(' '); return [cc, { perDollar: +perDollar, level: +level }]; }));\n`);
  console.log(`${n} places in ${Object.keys(places).length} countries. Price levels for ${rows.length} countries, rates of ${latest.date}.`);
} finally { rmSync(tmp, { recursive: true, force: true }); }
