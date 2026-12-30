export const bad = (msg, status = 400) => Object.assign(new Error(msg), { status, public: true });
export const text = (v, label, max = 80, min = 1) => { const s = String(v ?? '').trim(); if (s.length < min) throw bad(min > 1 ? `${label} needs at least ${min} characters.` : `${label} is missing.`); if (s.length > max) throw bad(`${label} is too long.`); return s; };
export const int = (v, label, lo, hi) => { const n = typeof v === 'number' ? v : String(v ?? '').trim() === '' ? NaN : Number(v); if (!Number.isInteger(n) || n < lo || n > hi) throw bad(`${label} is not valid.`); return n; };
export const km = (a, b, c, d) => { const r = Math.PI / 180, x = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };
const hits = new Map();
export function limit(key, max, ms) { // small in-memory limiter, enough for one server
  const now = Date.now(), l = (hits.get(key) || []).filter(t => t > now - ms);
  if (l.length >= max) throw bad('Too many tries. Wait a few minutes and try again.', 429);
  l.push(now); hits.set(key, l); if (hits.size > 20000) hits.clear();
}
