import { CARS } from './cars.js';
const $ = i => document.getElementById(i), PH = await fetch('/car-photos.json').then(r => r.json()).catch(() => ({}));
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const web = u => /^https:\/\//.test(u) ? u : '/credits';
const fee = f => `${f.percent}% of ${f.of === 'bill' ? 'the full price' : 'the labour price'}`;
if (document.querySelector('[data-fee]')) fetch('/api/config').then(r => r.json()).then(c => { for (const e of document.querySelectorAll('[data-fee]')) e.textContent = fee(c.jobFee); }).catch(() => {});
if ($('strip')) {
  // The cars slide by on their own. They wait while someone points at, swipes or tabs through them, and stop for good with the button.
  const strip = $('strip'), still = matchMedia('(prefers-reduced-motion: reduce)'); let loop = false, at = 0, last = 0, rest = 0, seen = true, off = still.matches;
  const state = () => { const b = $('slide'); b.hidden = !loop; b.textContent = off ? 'Play the slideshow' : 'Pause the slideshow'; strip.classList.toggle('moving', loop && !off); };
  const hold = () => { rest = performance.now() + 3000; };
  $('slide').addEventListener('click', () => { off = !off; rest = 0; at = strip.scrollLeft; state(); });
  still.addEventListener('change', () => { off = still.matches; state(); });
  for (const e of ['pointerdown', 'touchmove', 'wheel', 'keydown']) strip.addEventListener(e, hold, { passive: true });
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; }).observe(strip);
  const step = now => { const dt = Math.min(now - last, 50); last = now; const half = loop ? strip.children[strip.children.length / 2].offsetLeft - strip.children[0].offsetLeft : 0;
    if (!loop || off || !seen || now < rest || strip.matches(':hover, :focus-within')) at = strip.scrollLeft;
    else { at += dt * .035; if (at >= half) at -= half; strip.scrollLeft = at; }
    requestAnimationFrame(step); };
  const all = CARS.map(c => c.b + ' ' + c.m), key = n => Number(!PH[n]);
  // one car from each make, then the second from each, so the row shows a mix
  const nth = {}, mix = CARS.filter(c => PH[c.b + ' ' + c.m]).map(c => [nth[c.b] = (nth[c.b] || 0) + 1, c.b + ' ' + c.m]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  const show = q => { const l = q ? all.filter(n => n.toLowerCase().includes(q)).sort((a, b) => key(a) - key(b)).slice(0, 40) : mix.slice(0, 30);
    const row = copy => l.map(n => el('a', { href: '/app?car=' + encodeURIComponent(n), ...(copy ? { tabIndex: -1, ariaHidden: 'true' } : {}) }, ...(PH[n] ? [el('img', { src: '/photos/cars/' + PH[n].file, alt: '', loading: 'lazy', width: 260, height: 164 })] : []), el('span', { textContent: n })));
    loop = !q; strip.replaceChildren(...row(), ...(loop ? row(true) : [])); // the second copy lets the row go round without a jump
    if (!l.length) strip.append(el('p', { textContent: 'We don’t list that model yet. You can add it by hand in the app.' })); strip.scrollLeft = at = 0; state(); };
  $('q').addEventListener('input', () => show($('q').value.trim().toLowerCase())); show(''); requestAnimationFrame(step);
}
if ($('list')) $('list').append(...Object.entries(PH).map(([n, p]) => el('li', {}, el('a', { href: web(p.source), textContent: n }), ` by ${p.author}, `, el('a', { href: web(p.licenseUrl), textContent: p.license }))));
