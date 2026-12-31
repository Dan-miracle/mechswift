// npm run photos : gets one freely licensed photo per car model from Wikipedia and Wikimedia Commons,
// and records its author, licence and source in public/car-photos.json. Run it again after adding models.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { CARS } from '../public/cars.js';
const OUT = 'public/photos/cars', LIST = 'public/car-photos.json', UA = 'mechswift-photo-script/1.0';
const TITLE = { 'Toyota Land Cruiser': 'Toyota Land Cruiser (J200)', 'Toyota Corolla': 'Toyota Corolla (E140)', 'Honda Odyssey': 'Honda Odyssey (North America)', 'Ford Fusion': 'Ford Fusion (Americas)', 'Ford Escape': 'Ford Escape', 'Mercedes-Benz GLK': 'Mercedes-Benz GLK-Class', 'Mercedes-Benz ML': 'Mercedes-Benz M-Class', 'Mazda Mazda3': 'Mazda3', 'Mazda Mazda6': 'Mazda6', 'Lexus ES 350': 'Lexus ES', 'Lexus RX 350': 'Lexus RX', 'Lexus GX 460': 'Lexus GX', 'Land Rover Discovery': 'Land Rover Discovery', 'Land Rover Range Rover': 'Range Rover', 'Kia Cerato': 'Kia Forte', 'Hyundai i10': 'Hyundai i10', 'Suzuki Alto': 'Suzuki Alto', 'Mitsubishi L200': 'Mitsubishi Triton', 'Mitsubishi Pajero': 'Mitsubishi Pajero', 'Volvo XC90': 'Volvo XC90' };
// only licences that allow commercial use; no "non-commercial" or "no derivatives"
const OK = /^(CC0|Public domain|CC BY(-SA)? \d(\.\d)?( [a-z]{2})?)$/i;
const wait = ms => new Promise(r => setTimeout(r, ms)), strip = h => String(h || '').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&#0?39;/g, "'").replace(/&quot;/g, '"').replace(/&[a-z]+;/g, ' ').replace(/\s+/g, ' ').trim();
async function get(url, bin) { for (let i = 0; ; i++) { const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20000) }); if (r.ok) return bin ? Buffer.from(await r.arrayBuffer()) : r.json(); if (i > 11 || ![429, 503].includes(r.status)) throw new Error(`${r.status} for ${url}`); await wait((Number(r.headers.get('retry-after')) || 10) * 1000 + 1000 + Math.random() * 3000); } }
const api = (host, q) => get(`https://${host}/w/api.php?` + new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', ...q }));
const chunk = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
const save = () => writeFile(LIST, JSON.stringify(Object.fromEntries(Object.entries(list).sort()), null, 1) + '\n'); // after every photo, so a stopped run can continue
let failed = 0;
const SKIP = /^Innoson /; // their articles show the Chinese-badged versions
const list = JSON.parse(await readFile(LIST, 'utf8')), todo = CARS.map(c => `${c.b} ${c.m}`).filter(k => !list[k] && !SKIP.test(k)), missed = [];
await mkdir(OUT, { recursive: true });
const file = {}; // model -> Commons file name of the article's main picture
for (const part of chunk(todo, 40)) {
  const q = (await api('en.wikipedia.org', { prop: 'pageimages', piprop: 'name', pilicense: 'free', pilimit: 'max', redirects: '1', titles: part.map(k => TITLE[k] || k).join('|') })).query, move = Object.fromEntries([...(q.normalized || []), ...(q.redirects || [])].map(x => [x.from, x.to]));
  for (const k of part) { let t = TITLE[k] || k; for (let i = 0; i < 3 && move[t]; i++) t = move[t]; const n = q.pages.find(p => p.title === t)?.pageimage; if (n) file[k] = 'File:' + n.replaceAll('_', ' '); else missed.push(`${k}: no article picture`); }
}
for (const part of chunk(Object.keys(file), 40)) {
  const q = (await api('commons.wikimedia.org', { prop: 'imageinfo', iiprop: 'url|extmetadata|mime', iiurlwidth: '500', titles: [...new Set(part.map(k => file[k]))].join('|') })).query;
  for (const k of part) {
    const i = q.pages.find(p => p.title === file[k])?.imageinfo?.[0], m = i?.extmetadata, lic = strip(m?.LicenseShortName?.value), author = strip(m?.Artist?.value);
    if (!i || i.mime !== 'image/jpeg' || !OK.test(lic) || !author) { missed.push(`${k}: ${lic || 'no usable licence or author'}`); continue; }
    const name = k.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.jpg';
    try { await writeFile(`${OUT}/${name}`, await get(i.thumburl, true)); failed = 0; } catch (e) { missed.push(`${k}: ${e.cause?.message || e.message}`); if (++failed === 3) { console.error('Three downloads failed in a row, so this run stopped. Run it again later to continue.\n  ' + missed.slice(-3).join('\n  ')); process.exit(1); } continue; }
    list[k] = { file: name, author: author.slice(0, 120), license: lic, licenseUrl: (m.LicenseUrl?.value || 'https://creativecommons.org/publicdomain/mark/1.0/').replace(/^http:/, 'https:'), source: i.descriptionurl }; await save(); await wait(400);
  }
}
console.log(`${Object.keys(list).length} of ${CARS.length} models have a photo.`); if (missed.length) console.log('Still using a drawing:\n  ' + missed.join('\n  '));
