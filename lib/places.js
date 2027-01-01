// Towns and areas for every country. Our own short lists (OPEN in config.js) come first, then GeoNames towns, biggest first.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { COUNTRIES } from './config.js';
import { km } from './util.js';

const RAW = JSON.parse(gunzipSync(readFileSync(new URL('./places.json.gz', import.meta.url)))), made = new Map();
export const plain = s => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[øłıđßæœ]/g, c => ({ ø: 'o', ł: 'l', ı: 'i', đ: 'd', ß: 'ss', æ: 'ae', œ: 'oe' })[c]).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** Every place in a country as { label, key, lat, lng }. Built the first time a country is used. */
export function places(cc) {
  if (made.has(cc)) return made.get(cc);
  const { regions = [], rows = '' } = RAW[cc] || {}, own = COUNTRIES[cc].areas.map(([n, lat, lng]) => ({ label: n, key: plain(n), lat, lng })), mine = new Set(own.map(p => p.key));
  const l = rows ? rows.split('\n').map(r => { const [n, i, lat, lng] = r.split('\t'), region = regions[i]; return { label: region && region !== n ? `${n}, ${region}` : n, key: plain(n), lat: +lat, lng: +lng }; }) : [];
  const out = [...own, ...l.filter(p => !mine.has(p.key) || !own.some(o => o.key === p.key && km(o.lat, o.lng, p.lat, p.lng) < 15))]; made.set(cc, out); return out;
}
/** Up to 8 places for what someone has typed. With nothing typed, the main ones. */
export function searchPlaces(cc, q, max = 8) {
  const l = places(cc), k = plain(String(q ?? '').slice(0, 60)); if (!k) return l.slice(0, max).map(p => p.label);
  const first = [], rest = []; for (const p of l) { if (p.key.startsWith(k) || plain(p.label).startsWith(k)) { first.push(p.label); if (first.length === max) break; } else if (rest.length < max && p.key.includes(' ' + k)) rest.push(p.label); }
  return [...first, ...rest].slice(0, max);
}
/** The place someone chose, or the biggest one with the name they typed. */
export const findPlace = (cc, text) => { const k = plain(text); return k ? places(cc).find(p => p.label === text) || places(cc).find(p => p.key === k || plain(p.label) === k) : undefined; };
/** The closest place to an exact location, if one is near enough to mean something. */
export function nearestPlace(cc, lat, lng, max = 50) { let best, d = max; for (const p of places(cc)) { if (Math.abs(p.lat - lat) > 1) continue; const x = km(lat, lng, p.lat, p.lng); if (x < d) { d = x; best = p; } } return best; }
