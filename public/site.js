import { CARS } from './cars.js';
const $ = i => document.getElementById(i), PH = await fetch('/car-photos.json').then(r => r.json()).catch(() => ({}));
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const web = u => /^https:\/\//.test(u) ? u : '/credits';
if ($('strip')) {
  const all = CARS.map(c => c.b + ' ' + c.m), key = n => Number(!PH[n]);
  const show = q => { const l = all.filter(n => n.toLowerCase().includes(q)).filter(n => q || PH[n]).sort((a, b) => key(a) - key(b)).slice(0, q ? 40 : 24);
    $('strip').replaceChildren(...l.map(n => el('a', { href: '/app?car=' + encodeURIComponent(n) }, ...(PH[n] ? [el('img', { src: '/photos/cars/' + PH[n].file, alt: '', loading: 'lazy', width: 260, height: 164 })] : []), el('span', { textContent: n }))));
    if (!l.length) $('strip').append(el('p', { textContent: 'We don’t list that model yet. You can add it by hand in the app.' })); $('strip').scrollLeft = 0; };
  $('q').addEventListener('input', () => show($('q').value.trim().toLowerCase())); show('');
  fetch('/api/config').then(r => r.json()).then(c => { const n = c.countries.NG; $('cost').textContent = `Free for ${c.trial} days, then ${n.symbol}${n.plan.toLocaleString('en')} per vehicle a month in Nigeria. Car owners and mechanics use MechSwift free.`; }).catch(() => {});
}
if ($('list')) $('list').append(...Object.entries(PH).map(([n, p]) => el('li', {}, el('a', { href: web(p.source), textContent: n }), ` by ${p.author}, `, el('a', { href: web(p.licenseUrl), textContent: p.license }))));
