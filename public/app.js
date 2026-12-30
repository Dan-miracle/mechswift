import { CARS, BRANDS, COL, BT, pic } from './cars.js';
const $ = i => document.getElementById(i), E = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
let CFG, S = { me: null }, last = '', skew = 0, busy = false;
const U = { scr: 'home', job: null, car: 0, ans: [], brand: BRANDS[0], stars: 0 };   // what is on screen
const D = { role: 'owner', country: 'NG', when: 'now', colour: 'Silver', type: 's', year: '2012' }; // what has been typed

async function api(path, data) {
  const r = await fetch('/api/' + path, data ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) } : {});
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Something went wrong. Try again.'); return j;
}
const say = t => { $('toast').textContent = t; clearTimeout(say.t); say.t = setTimeout(() => $('toast').textContent = '', 5000); };
async function load(force) {
  let n; try { n = await api('state'); } catch { if (!load.off) say('No connection. Trying again.'); load.off = true; return; } load.off = false;
  if (n.me) { skew = n.me.now - Date.now(); delete n.me.now; }
  const s = JSON.stringify(n); if (s !== last || force) { last = s; S = n; draw(); }
}
const C = () => CFG.countries[S.me?.country || D.country], M = (n, cc) => (cc ? CFG.countries[cc] : C()).symbol + Number(n).toLocaleString('en');
const P = id => CFG.problems.find(p => p.id === id), cn = c => E(`${c.brand} ${c.model} ${c.year}`), first = s => E(String(s).split(' ')[0]);
const btn = (a, t, k = '') => `<button class="b ${k}" data-a="${E(a)}">${t}</button>`, back = (a, t = 'Back') => `<button class="lnk" data-a="${a}">‹ ${t}</button>`;
const inp = (id, label, o = '') => `<label>${label}<input id="${id}" value="${E(D[id])}" ${o}></label>`;
const sel = (id, label, opts) => `<label>${label}<select id="${id}">${opts.map(([v, t]) => `<option value="${E(v)}" ${String(v) === String(D[id]) ? 'selected' : ''}>${E(t)}</option>`).join('')}</select></label>`;
const rate = m => `${m.rating ? m.rating + ' ★' : 'New'}, ${m.jobs} job${m.jobs === 1 ? '' : 's'}`, stop = s => s ? `<p class="stop">${E(s)}</p>` : '', bar = '<div class="bar"><i></i></div>';
const when = j => j.when_at ? new Date(j.when_at).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : 'Now';
const tel = (p, n) => `<a class="b two" href="tel:${E(p)}">Call ${n}</a>`;
const countries = () => Object.entries(CFG.countries).map(([k, c]) => [k, `${c.name} (+${c.dial})`]);
const areaSel = () => { if (!C().areas.includes(D.area)) D.area = C().areas[0]; return sel('area', 'Your area', C().areas.map(a => [a, a])) + (D.loc ? `<div class="row"><span class="okk">Using your exact location</span><button class="lnk fix" data-a="noloc">Use the area instead</button></div>` : '<button class="lnk" data-a="loc">Use my exact location</button>'); };
const where = () => ({ area: D.area, ...(D.loc || {}) });
const STAT = { asking: 'Waiting for offers', booked: 'Booked', arrived: 'Inspecting', quoted: 'Price to approve', approved: 'Repair in progress', done: 'Rate this job', closed: 'Finished', cancelled: 'Cancelled', refused: 'Repair refused', expired: 'No reply in time' };
const stat = j => j.status === 'done' && S.me.role !== 'owner' ? 'Done' : j.status === 'quoted' && S.me.role !== 'owner' ? 'Awaiting approval' : STAT[j.status];
const LIVE = ['asking', 'booked', 'arrived', 'quoted', 'approved', 'done'];

const auth = {
  login: () => `<h2>Sign in</h2>${sel('country', 'Country', countries())}${inp('phone', 'Phone number', 'type="tel" autocomplete="username"')}${inp('password', 'Password', 'type="password" autocomplete="current-password"')}${btn('login', 'Sign in')}${btn('auth:join', 'Create an account', 'two')}<p class="mut">Forgot your password? Ask the ${E(CFG.name)} team to reset it.</p>`,
  join: () => { const m = D.role === 'mechanic'; return `<h2>${m ? 'Join as a mechanic' : 'A verified mechanic near you'}</h2><p>${m ? 'Get repair jobs near your workshop. Joining is free, and you choose which jobs to take.' : 'Describe the problem, compare offers, and approve a firm price before any repair starts.'}</p>
    <div class="grid2"><button class="opt ${m ? '' : 'on'}" data-a="role:owner" aria-pressed="${!m}">I own a car</button><button class="opt ${m ? 'on' : ''}" data-a="role:mechanic" aria-pressed="${m}">I fix cars</button></div>
    ${sel('country', 'Country', countries())}${inp('name', 'Your name', 'autocomplete="name"')}${inp('phone', 'Phone number', 'type="tel" autocomplete="username"')}${inp('password', 'Password (8 characters or more)', 'type="password" autocomplete="new-password"')}
    ${m ? `${inp('workshop', 'Workshop name')}${areaSel().replace('Your area', 'Workshop area')}<fieldset><legend>Work you do</legend><div class="checks">${CFG.skills.map((s, i) => `<label><input type="checkbox" id="sk${i}" ${D['sk' + i] ? 'checked' : ''}>${s}</label>`).join('')}</div></fieldset>${inp('years', 'Years of experience', 'type="number" min="0" max="70" inputmode="numeric"')}<label>Two customers we can call (names and phone numbers)<textarea id="refs">${E(D.refs)}</textarea></label><p class="mut">Car owners near you will see your workshop name and phone number once you are verified.</p>` : ''}
    ${btn('join', m ? 'Send my details' : 'Create account')}${btn('auth:login', 'I already have an account', 'two')}`; },
};
const slides = () => { const s = (D.search || '').trim().toLowerCase(), l = CARS.filter(c => s ? (c.b + ' ' + c.m).toLowerCase().includes(s) : c.b === U.brand); return l.map(c => `<button class="slide" data-a="model:${CARS.indexOf(c)}">${pic(c.t, 'Silver')}<b>${c.b} ${c.m}</b><br><span class="mut">${BT[c.t]}</span></button>`).join('') || '<p class="mut">No match. Try another spelling, or add it yourself below.</p>'; };
const jobRow = (j, name) => `<button class="opt" data-a="job:${j.id}"><span><b>${P(j.problem)?.name}</b><span class="mut">${cn(j.car)}${name ? ', ' + E(name) : ''}</span></span><span class="right">${j.final ? `<b>${M(j.final)}</b>` : ''}<span class="${LIVE.includes(j.status) ? 'okk' : 'mut'}">${stat(j)}</span></span></button>`;

const owner = {
  home: () => { U.car = Math.min(U.car, Math.max(0, S.cars.length - 1)); const c = S.cars[U.car], live = S.jobs.filter(j => LIVE.includes(j.status)), old = S.jobs.filter(j => !LIVE.includes(j.status) && j.status !== 'cancelled');
    return `${live.length ? `<h2>Current jobs</h2><div class="stack">${live.map(j => jobRow(j, j.mechanic?.workshop)).join('')}</div>` : ''}<h2>Your garage</h2>
    ${c ? `<div class="hero">${pic(c.type, c.colour)}<div><b>${cn(c)}</b><br><span class="mut">${E([c.colour, c.plate].filter(Boolean).join(', '))}</span></div></div>` : '<p>Add your car once and reuse it for every repair.</p>'}
    ${S.cars.length > 1 ? `<div class="chips">${S.cars.map((x, i) => `<button class="${i === U.car ? 'on' : ''}" data-a="usecar:${i}">${E(x.brand + ' ' + x.model)}</button>`).join('')}</div>` : ''}
    ${c ? `<div class="row"><button class="lnk" data-a="go:find">+ Add a car</button><button class="lnk fix" data-a="delcar">${U.sure ? 'Tap again to remove' : 'Remove this car'}</button></div><h2>What do you need?</h2><div class="grid2">${CFG.problems.map(p => `<button class="opt" data-a="prob:${p.id}">${p.name}</button>`).join('')}</div>` : btn('go:find', 'Add your car')}
    ${old.length ? `<h2>Repair history</h2><div class="stack">${old.map(j => jobRow(j, j.mechanic?.workshop)).join('')}</div>` : ''}`; },
  find: () => `${back('go:home')}<h2>Find your car</h2><input id="search" type="search" placeholder="Search, for example Camry" aria-label="Search cars" value="${E(D.search)}"><div class="chips">${BRANDS.map(b => `<button class="${b === U.brand && !D.search ? 'on' : ''}" data-a="brand:${b}">${b}</button>`).join('')}</div><div class="slides" id="slides">${slides()}</div>${btn('manual', "I can't find my car", 'two')}`,
  conf: () => `${back('go:find')}<h2>Is this your car?</h2><div class="hero" id="prev">${pic(D.type, D.colour)}</div>${U.man ? `<div class="grid2">${inp('brand', 'Make')}${inp('model', 'Model')}</div>${sel('type', 'Body type', Object.entries(BT))}` : `<b>${E(D.brand + ' ' + D.model)}</b>`}
    <div class="sw" role="group" aria-label="Colour">${Object.entries(COL).map(([k, v]) => `<button style="background:${v}" class="${k === D.colour ? 'on' : ''}" aria-label="${k}" aria-pressed="${k === D.colour}" data-a="col:${k}"></button>`).join('')}</div>
    <div class="grid2">${sel('year', 'Year', Array.from({ length: 45 }, (_, i) => new Date().getFullYear() + 1 - i).map(y => [y, y]))}${inp('plate', 'Plate (optional)', 'maxlength="12"')}</div>${inp('vin', 'VIN (optional, helps match parts)', 'maxlength="17"')}${btn('savecar', 'Yes, save my car')}`,
  ask: () => { const p = P(U.p), q = p.questions[U.ans.length], c = S.cars[U.car];
    if (q) return `${back(U.ans.length ? 'unans' : 'go:home')}<p class="mut">${p.name}, ${cn(c)}</p><h2>${q[0]}</h2><div class="stack">${q[1].map(o => `<button class="opt" data-a="ans:${o}">${o}</button>`).join('')}</div>`;
    return `${back('unans')}<h2>${p.describe ? 'Describe the problem' : 'A photo would help'}</h2>${p.photo ? `<p>${p.photo}</p>` : ''}${p.describe ? `<label>What is the car doing, and when?<textarea id="details" maxlength="600">${E(D.details)}</textarea></label>` : ''}${U.pic ? `<img class="photo" src="${U.pic}" alt="Your photo">` : ''}<label>${p.describe ? 'Photo (optional)' : 'Choose a photo'}<input type="file" id="photo" accept="image/*"></label>${btn('estimate', U.pic || p.describe ? 'See likely causes' : 'Continue without a photo', U.pic || p.describe ? '' : 'two')}<p class="mut">Skip the photo if you are somewhere unsafe.</p>`; },
  est: () => { const e = U.est, p = P(U.p), later = D.when === 'later'; return `${back('go:home', 'Cancel')}${stop(e.stop)}<h2>${p.fixed ? 'Fixed price job' : 'Likely causes'}</h2>${e.note ? `<p>${E(e.note)}</p>` : ''}
    ${e.causes.map((c, i) => `<div class="row"><span><b>${E(c[0])}</b>${p.fixed ? '' : `<br><span class="mut">${i ? 'Possible' : 'Check first'}</span>`}</span><span class="fix right">${c[1] === c[2] ? M(c[1]) : M(c[1]) + ' to ' + M(c[2])}</span></div>`).join('')}
    ${p.fixed ? '' : `<p class="mut">A rough guide, not a diagnosis. The mechanic confirms the fault and the price.</p><h3>Choose your range</h3><div class="stack">${e.ranges.map((x, i) => `<button class="opt ${U.range === i ? 'on' : ''}" data-a="range:${i}" aria-pressed="${U.range === i}"><b>Up to ${M(x[1])}</b><span class="mut">${['Lower cost', 'Most options', 'Any likely cause'][i]}</span></button>`).join('')}</div>`}
    <h3>When and where?</h3><div class="grid2"><button class="opt ${later ? '' : 'on'}" data-a="when:now" aria-pressed="${!later}">As soon as possible</button><button class="opt ${later ? 'on' : ''}" data-a="when:later" aria-pressed="${later}">Book a time</button></div>${later ? inp('at', 'Date and time', 'type="datetime-local"') : ''}${areaSel()}
    ${btn('send', 'Send to nearby mechanics')}${btn('near', 'Choose a mechanic myself', 'two')}`; },
  near: () => `${back('go:est')}<h2>Mechanics near you</h2>${U.near.length ? '' : `<p>No verified mechanic within ${CFG.radius} km yet. Go back and try another area.</p>`}${U.near.map(m => { const off = !m.available && D.when !== 'later'; return `<div class="hero"><div class="row"><span><b>${E(m.workshop)}</b><br><span class="mut">${m.km} km, ${E(m.area)}. ${rate(m)}</span></span><span class="fix ${m.available ? 'okk' : 'mut'}">${m.available ? 'Available' : 'Not available now'}</span></div><span class="mut">${m.skills.map(E).join(', ')}. ${m.years} year${m.years === 1 ? '' : 's'} of work.</span><div class="row"><button class="b" data-a="one:${m.id}" ${off ? 'disabled' : ''}>Request</button>${tel(m.phone, first(m.workshop))}</div></div>`; }).join('')}`,
  job: () => { const j = S.jobs.find(x => x.id === U.job); if (!j) return owner.home(); const p = P(j.problem), m = j.mechanic, n = m && first(m.workshop), t = j.parts + j.labour, H = back('go:home', 'Home');
    const who = m ? `<div class="hero"><div><b>${E(m.workshop)}</b><br><span class="mut">${E(m.area)}. ${rate(m)}</span></div>${LIVE.includes(j.status) ? tel(m.phone, n) : ''}</div>` : '';
    const head = `${H}<p class="mut">${p.name}, ${cn(j.car)}. ${when(j)}, ${E(j.area)}</p>${LIVE.slice(0, 4).includes(j.status) ? stop(j.stop) : ''}`;
    switch (j.status) {
      case 'asking': return `${head}<h2>${j.offers.length ? 'Your offers' : j.waiting ? 'Asking ' + (j.direct ? 'your mechanic' : j.waiting === 1 ? '1 mechanic' : j.waiting + ' mechanics') : 'No offers yet'}</h2>${j.waiting ? bar : j.offers.length ? '' : '<p>Nobody accepted in time. New mechanics who come online are asked automatically, or you can ask everyone again.</p>'}
        <p class="mut">${j.fixed ? 'The price is for the full job.' : `Call-out and inspection cost ${M(j.fee)}, included in the bill if you go ahead with the repair.`}</p>
        ${j.offers.map(o => `<div class="hero"><div class="row"><span><b>${E(o.workshop)}</b><br><span class="mut">${rate(o)}, ${o.km} km</span></span><span class="fix right"><b>${j.fixed ? '' : 'Up to '}${M(o.price)}</b><br><span class="${o.price === j.high ? 'okk' : 'mut'}">${o.price === j.high ? 'Accepts yours' : 'Changed price'}</span></span></div>${btn('act:choose:' + o.id, 'Choose ' + first(o.workshop))}</div>`).join('')}${!j.waiting ? btn('act:retry', 'Ask again', 'two') : ''}${btn('act:cancel', 'Cancel request', 'two')}`;
      case 'booked': return `${head}<h2>${n} is booked</h2><p>Agreed: <b>${j.fixed ? '' : 'up to '}${M(j.agreed)}</b>. ${j.when_at ? '' : 'Call to agree the arrival time.'}</p>${who}${btn('act:cancel', 'Cancel booking', 'two')}`;
      case 'arrived': return `${head}<h2>${n} is inspecting your car</h2><p>The firm price will show here. No repair starts until you approve it.</p>${bar}${who}${btn('act:refuse', `Stop here and pay ${M(j.fee)} call-out`, 'two')}`;
      case 'quoted': return `${head}<h2>Firm price</h2><p>Fault found: <b>${E(j.fault)}</b></p><div class="big">${M(t)}</div><dl class="kv"><dt>Parts</dt><dd>${M(j.parts)}</dd><dt>Labour</dt><dd>${M(j.labour)}</dd><dt>Call-out</dt><dd>Included</dd></dl>${t > j.agreed ? `<p class="stop">This is ${M(t - j.agreed)} above the agreed ${M(j.agreed)}. You don't have to accept it.</p>` : '<p class="okk">Within your agreed range</p>'}${btn('act:approve', 'Approve and start repair')}${btn('act:another', 'Ask another mechanic', 'two')}${btn('act:refuse', `Refuse and pay ${M(j.fee)} call-out`, 'two')}<p class="mut">If you ask another mechanic, you still owe ${n} the ${M(j.fee)} call-out.</p>`;
      case 'approved': return `${head}<h2>Repair in progress</h2><p>Agreed price: <b>${M(j.final)}</b>. Pay ${n} directly when the job is done.</p>${who}`;
      case 'done': return `${head}<h2>Job done</h2><div class="big">${M(j.final)}</div><p>Pay ${n} directly by cash or transfer. How was the work?</p><div class="stars">${[1, 2, 3, 4, 5].map(i => `<button class="${i <= U.stars ? 'on' : ''}" data-a="star:${i}" aria-label="${i} star${i > 1 ? 's' : ''}" aria-pressed="${i === U.stars}"><svg viewBox="0 0 24 24"><path d="M12 2.5l2.9 6.2 6.8.8-5 4.6 1.3 6.7-6-3.4-6 3.4 1.3-6.7-5-4.6 6.8-.8z"/></svg></button>`).join('')}</div><label>Comment (optional)<textarea id="comment" maxlength="500">${E(D.comment)}</textarea></label>${btn('rate', 'Send rating')}`;
      default: return `${head}<h2>${STAT[j.status]}</h2>${j.final ? `<div class="big">${M(j.final)}</div>` : ''}${j.fault ? `<p>Fault found: <b>${E(j.fault)}</b></p>` : ''}${j.fees_owed ? `<p>Call-out to pay: <b>${M(j.fees_owed)}</b></p>` : ''}${j.rating ? `<p>You gave ${j.rating} star${j.rating > 1 ? 's' : ''}.</p>` : ''}${who}`;
    } },
};
const info = j => `<div class="hero">${pic(j.car.type, j.car.colour)}<div><b>${cn(j.car)}</b><br>${P(j.problem).name}<br><span class="mut">${when(j)}, ${E(j.area)}${j.km != null ? `, ${j.km} km away` : ''}</span></div></div>${j.answers.length ? `<dl class="kv">${P(j.problem).questions.map((q, i) => `<dt>${q[0]}</dt><dd>${E(j.answers[i])}</dd>`).join('')}</dl>` : ''}${j.details ? `<p>“${E(j.details)}”</p>` : ''}${j.photo ? `<img class="photo" src="/api/photos/${E(j.photo)}" alt="Photo from the owner">` : ''}${P(j.problem).fixed ? '' : `<p class="mut">Suggested causes: ${j.causes.map(c => E(c[0])).join(', ')}.</p>`}${j.stop ? '<p class="stop">Safety issue. The owner was given a warning about this car.</p>' : ''}`;
const mech = {
  home: () => { const m = S.mech, live = S.jobs.filter(j => ['booked', 'arrived', 'quoted', 'approved'].includes(j.status)), old = S.jobs.filter(j => !live.includes(j)), earn = S.jobs.filter(j => ['done', 'closed'].includes(j.status)), sum = earn.reduce((a, j) => a + j.final, 0);
    if (m.status !== 'verified') return `<h2>${E(m.workshop)}</h2><p class="stop">${m.status === 'pending' ? 'We are checking your details.' : 'Your account is suspended.'}</p><p>${m.status === 'pending' ? 'We will call you and your references. Jobs appear here as soon as you are verified.' : `Contact the ${E(CFG.name)} team to sort it out.`}</p>${live.length ? `<h2>Current jobs</h2><div class="stack">${live.map(j => jobRow(j, j.owner)).join('')}</div>` : ''}`;
    return `<h2>${E(m.workshop)}</h2><p class="mut">${earn.length} job${earn.length === 1 ? '' : 's'} done, ${M(sum)} earned</p><button class="opt ${m.available ? 'on' : ''}" data-a="avail" aria-pressed="${m.available}"><b>${m.available ? 'Available now' : 'Not available'}</b><span class="mut">Tap to change</span></button>
    ${live.length ? `<h2>Current jobs</h2><div class="stack">${live.map(j => jobRow(j, j.owner)).join('')}</div>` : ''}<h2>Requests near you</h2>${S.invites.length ? '' : `<p class="mut">${m.available ? 'None right now. Keep this page open and new requests will appear.' : 'Switch to Available now to get fast jobs.'}</p>`}
    ${S.invites.map(j => `<section class="stack"><div class="row"><h3>${j.istatus === 'offered' ? 'Offer sent' : 'New request'}</h3>${j.istatus === 'new' ? `<b class="fix" data-exp="${j.expires}"></b>` : ''}</div>${info(j)}<div><span class="mut">${j.istatus === 'offered' ? 'Your price' : j.fixed ? 'Owner pays' : 'Owner’s range'}</span><div class="big">${j.istatus === 'offered' ? (j.fixed ? '' : 'Up to ') + M(j.iprice) : j.fixed ? M(j.high) : M(j.low) + ' to ' + M(j.high)}</div></div>
      ${j.istatus === 'offered' ? '<p>Waiting for the owner to choose.</p>' : U.counter === j.id ? `<label>${j.fixed ? 'Your price' : 'Your highest price'} (${C().symbol.trim()})<input id="price" type="number" inputmode="numeric" min="0" value="${E(D.price)}"></label>${btn(`mact:${j.id}:counter`, 'Send my price')}${btn('uncount', 'Back', 'two')}` : `${btn(`mact:${j.id}:accept`, 'Accept')}<div class="row">${btn('count:' + j.id, 'Change price', 'two')}${btn(`mact:${j.id}:decline`, 'Decline', 'two')}</div>`}</section>`).join('')}
    ${old.length ? `<h2>Past jobs</h2><div class="stack">${old.map(j => jobRow(j, j.owner)).join('')}</div>` : ''}`; },
  job: () => { const j = S.jobs.find(x => x.id === U.job); if (!j) return mech.home(); const H = back('go:home', 'Home'), t = j.parts + j.labour;
    const who = `<div class="hero"><b>${E(j.owner)}</b>${j.car.plate ? `<span class="mut">Plate ${E(j.car.plate)}</span>` : ''}${j.car.vin ? `<span class="mut">VIN ${E(j.car.vin)}</span>` : ''}<div class="row">${tel(j.owner_phone, E(j.owner))}<a class="b two" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${j.lat},${j.lng}">Open map</a></div></div>`;
    switch (j.status) {
      case 'booked': return `${H}<h2>You got the job</h2>${info(j)}<p>Agreed: <b>${j.fixed ? '' : 'up to '}${M(j.agreed)}</b></p>${who}${btn('act:arrive', "I've arrived")}${btn('act:release', "I can't do this job", 'two')}`;
      case 'arrived': return `${H}<h2>Send a firm price</h2><p class="mut">Agreed range: up to ${M(j.agreed)}. The owner must approve before you start.</p><label>Fault found<input id="fault" list="faults" maxlength="120" value="${E(D.fault)}"><datalist id="faults">${P(j.problem).causes.map(c => `<option value="${E(c)}">`).join('')}</datalist></label><div class="grid2"><label>Parts (${C().symbol.trim()})<input id="parts" type="number" inputmode="numeric" min="0" value="${E(D.parts)}"></label><label>Labour (${C().symbol.trim()})<input id="labour" type="number" inputmode="numeric" min="0" value="${E(D.labour)}"></label></div>${btn('quote', 'Send to owner')}${who}`;
      case 'quoted': return `${H}<h2>Waiting for approval</h2><div class="big">${M(t)}</div><p>${E(j.fault)}. Don't start work yet.</p>${bar}${who}`;
      case 'approved': return `${H}<h2>${j.fixed ? 'Do the job' : 'Approved, start the repair'}</h2><div class="big">${M(j.final)}</div>${info(j)}${who}${btn('act:done', 'Mark job as done')}`;
      default: return `${H}<h2>${j.status === 'done' ? 'Job done' : STAT[j.status]}</h2>${j.final ? `<div class="big">${M(j.final)}</div><p>The owner pays you directly.</p>` : ''}${j.fees_owed ? `<p>Call-out fee owed: ${M(j.fees_owed)}</p>` : ''}${j.rating ? `<p>Rating: ${j.rating} ★</p>` : ''}${j.comment ? `<p>“${E(j.comment)}”</p>` : ''}${info(j)}`;
    } },
};
const admin = { home: () => `<h2>Mechanics</h2><p class="mut">Call the mechanic and both references before you verify anyone. ${S.owners} car owner${S.owners === 1 ? '' : 's'} registered.</p>${S.mechanics.length ? '' : '<p>No mechanic has signed up yet.</p>'}
  ${[...S.mechanics].sort((a, b) => (b.status === 'pending') - (a.status === 'pending')).map(m => `<div class="hero"><div class="row"><span><b>${E(m.workshop)}</b><br><span class="mut">${E(m.name)}, ${E(m.phone)}, ${E(m.area)}, ${CFG.countries[m.country].name}</span></span><b class="fix ${m.status === 'verified' ? 'okk' : ''}">${{ pending: 'To check', verified: 'Verified', suspended: 'Suspended' }[m.status]}</b></div><span>${m.skills.map(E).join(', ')}. ${m.years} years.</span><span class="mut">References: ${E(m.refs)}</span><div class="row">${m.status === 'verified' ? btn(`vet:${m.id}:suspended`, 'Suspend', 'two') : btn(`vet:${m.id}:verified`, 'Verify')}${m.status === 'pending' ? btn(`vet:${m.id}:suspended`, 'Reject', 'two') : ''}</div></div>`).join('')}
  <h2>Jobs</h2><a class="lnk" href="/api/admin/jobs.csv">Download all jobs as a spreadsheet (CSV)</a><div class="scroll"><table><tr><th>Job</th><th>Car</th><th>Problem</th><th>First suggestion</th><th>Actual fault</th><th>Final price</th><th>Status</th></tr>${S.jobs.map(j => `<tr><td>${j.id}</td><td>${cn(j.car)}</td><td>${P(j.problem)?.name}</td><td>${E(j.causes[0][0])}</td><td>${E(j.fault || '')}</td><td>${j.final ? M(j.final, j.country) : ''}</td><td>${stat(j)}</td></tr>`).join('')}</table></div>
  <h2>Reset a password</h2>${sel('country', 'Country', countries())}${inp('rphone', 'Phone number', 'type="tel"')}${inp('rpass', 'New password', 'autocomplete="off"')}${btn('reset', 'Reset password', 'two')}` };

function draw() {
  const f = document.activeElement, id = f?.id, at = (() => { try { return [f.selectionStart, f.selectionEnd]; } catch { return []; } })(), app = $('app');
  $('top').innerHTML = `<h1>${E(CFG.name)}</h1>${S.me ? '<button data-a="logout">Sign out</button>' : ''}`;
  const set = S.me ? { owner, mechanic: mech, admin }[S.me.role] : auth; if (!Object.hasOwn(set, U.scr)) U.scr = S.me ? 'home' : 'join';
  const slide = $('slides')?.scrollLeft, chips = app.querySelector('.chips')?.scrollLeft;
  app.className = S.me?.role === 'admin' ? 'wide' : ''; app.innerHTML = set[U.scr]();
  const key = U.scr + U.job + U.ans.length + (S.jobs?.find(j => j.id === U.job)?.status || ''); if (key !== draw.key) { draw.key = key; scrollTo(0, 0); }
  else { if (slide && $('slides')) $('slides').scrollLeft = slide; if (chips && app.querySelector('.chips')) app.querySelector('.chips').scrollLeft = chips; }
  if (id && $(id) && app.contains($(id))) { $(id).focus({ preventScroll: true }); try { if (at[0] != null) $(id).setSelectionRange(...at); } catch {} }
  tick();
}
function tick() { document.querySelectorAll('[data-exp]').forEach(e => { const s = Math.max(0, Math.round((e.dataset.exp - Date.now() - skew) / 1000)); e.textContent = s >= 3600 ? Math.ceil(s / 60) + ' min' : Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }); }
const go = s => { U.scr = s; U.sure = false; draw(); }, clear = (...k) => k.forEach(x => delete D[x]);
const request = async mechanicId => {
  let whenAt; if (D.when === 'later') { whenAt = new Date(D.at || NaN).getTime(); if (!whenAt) throw new Error('Choose a date and time.'); if (whenAt < Date.now() + 1800_000) throw new Error('Choose a time at least 30 minutes from now.'); }
  U.job = (await api('jobs', { estimateId: U.est.id, range: U.range, whenAt, mechanicId, ...where() })).id; U.scr = 'job'; await load(true); };
const estimate = async () => { const e = await api('estimates', { problem: U.p, carId: S.cars[U.car].id, answers: U.ans, details: D.details, photo: U.photo }); U.est = e; U.range = e.ranges.length > 1 ? 1 : 0; go('est'); };
const act = (jobId, action, more) => api('act', { jobId, action, ...more }).finally(() => load(true));
const A = {
  'auth': s => go(s), role: r => { D.role = r; draw(); }, noloc: () => { delete D.loc; draw(); },
  loc: () => new Promise((ok, no) => { if (!navigator.geolocation) return no(new Error('This browser cannot share a location. Choose your area.')); navigator.geolocation.getCurrentPosition(p => { D.loc = { lat: p.coords.latitude, lng: p.coords.longitude }; draw(); ok(); }, () => no(new Error('Location is off. Choose your area instead.')), { timeout: 10000 }); }),
  login: async () => { await api('login', { country: D.country, phone: D.phone, password: D.password }); clear('password'); U.scr = 'home'; await load(true); },
  join: async () => { await api('register', { role: D.role, country: D.country, name: D.name, phone: D.phone, password: D.password, workshop: D.workshop, years: D.years, refs: D.refs, skills: CFG.skills.filter((_, i) => D['sk' + i]), ...(D.role === 'mechanic' ? where() : {}) }); clear('password'); U.scr = 'home'; await load(true); },
  logout: async () => { await api('logout', {}); location.reload(); },
  go: s => go(s), job: i => { U.job = +i; U.stars = 0; clear('fault', 'parts', 'labour', 'comment'); go('job'); }, usecar: i => { U.car = +i; U.sure = false; draw(); },
  delcar: async () => { if (!U.sure) { U.sure = true; return draw(); } await api('cars/remove', { id: S.cars[U.car].id }); U.sure = false; U.car = 0; await load(true); },
  brand: b => { U.brand = b; D.search = ''; draw(); $('slides').scrollLeft = 0; }, col: k => { D.colour = k; draw(); },
  model: i => { const c = CARS[i]; Object.assign(D, { brand: c.b, model: c.m, type: c.t, plate: '', vin: '' }); U.man = false; go('conf'); }, manual: () => { Object.assign(D, { brand: '', model: '', type: 's', plate: '', vin: '' }); U.man = true; go('conf'); },
  savecar: async () => { await api('cars', { brand: D.brand, model: D.model, type: D.type, year: D.year, colour: D.colour, plate: D.plate, vin: D.vin }); U.car = S.cars.length; U.scr = 'home'; say('Car saved. You only do this once.'); await load(true); },
  prob: async id => { Object.assign(U, { p: id, ans: [], pic: null, photo: null }); clear('details'); if (P(id).questions.length) go('ask'); else await estimate(); },
  ans: async o => { U.ans.push(o); const p = P(U.p); if (!p.questions[U.ans.length] && !p.photo && !p.describe) { try { await estimate(); } catch (e) { U.ans.pop(); throw e; } } else draw(); }, unans: () => { U.ans.pop(); draw(); },
  estimate, range: i => { U.range = +i; draw(); }, when: w => { D.when = w; if (w === 'later' && !D.at) { const d = new Date(Date.now() + 86400_000); d.setMinutes(0 - d.getTimezoneOffset(), 0, 0); D.at = d.toISOString().slice(0, 16); } draw(); },
  send: () => request(), near: async () => { U.near = await api('nearby', where()); go('near'); }, one: id => request(+id),
  act: (a, id) => act(U.job, a, { mechanicId: +id }), mact: async (id, a) => { await act(+id, a, { price: D.price }); U.counter = null; draw(); },
  star: i => { U.stars = +i; draw(); }, rate: async () => { if (!U.stars) throw new Error('Tap a star first.'); await act(U.job, 'rate', { rating: U.stars, comment: D.comment }); say('Thanks. Rating saved.'); },
  avail: async () => { await api('available', { on: !S.mech.available }); await load(true); }, count: id => { U.counter = +id; D.price = S.invites.find(j => j.id === +id).high; draw(); }, uncount: () => { U.counter = null; draw(); },
  quote: () => act(U.job, 'quote', { fault: D.fault, parts: D.parts, labour: D.labour }), vet: async (id, status) => { await api('admin/mechanic', { id, status }); await load(true); },
  reset: async () => { await api('admin/password', { country: D.country, phone: D.rphone, password: D.rpass }); clear('rphone', 'rpass'); draw(); say('Password changed. Tell them the new one by phone.'); },
};
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-a]'); if (!b || b.disabled || busy) return; const [a, ...x] = b.dataset.a.split(':'); busy = true; const slow = setTimeout(() => say('Working on it'), 700);
  try { await A[a](...x); } catch (err) { say(err.message); } finally { busy = false; clearTimeout(slow); if ($('toast').textContent === 'Working on it') $('toast').textContent = ''; }
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input:not([type=checkbox],[type=file])') && !S.me) document.querySelector('#app .b')?.click(); });
document.addEventListener('input', e => { const t = e.target; if (!t.id || t.type === 'file') return; D[t.id] = t.type === 'checkbox' ? t.checked : t.value; if (t.id === 'type') $('prev').innerHTML = pic(D.type, D.colour); if (t.id === 'search') { document.querySelector('.chips .on')?.classList.toggle('on', !t.value); $('slides').innerHTML = slides(); $('slides').scrollLeft = 0; } });
document.addEventListener('change', async e => {
  if (e.target.id === 'country') return draw(); const f = e.target.id === 'photo' && e.target.files[0]; if (!f) return;
  try { // shrink on the phone first, so it uploads quickly and drops hidden location data
    const i = await createImageBitmap(f), k = Math.min(1, 1400 / Math.max(i.width, i.height)), c = document.createElement('canvas'); c.width = i.width * k; c.height = i.height * k; c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
    const d = c.toDataURL('image/jpeg', .82); say('Adding your photo'); U.photo = (await api('photos', { data: d })).id; U.pic = d; say('Photo added.'); draw();
  } catch (x) { say(/decode|source image/i.test(x.message) ? 'That photo could not be read. Try a JPG or PNG.' : x.message); }
});
CFG = await api('config'); document.title = CFG.name; await load(true);
setInterval(() => { if (S.me && !busy && !document.hidden) load(); }, 3000); setInterval(tick, 500);
document.addEventListener('visibilitychange', () => { if (S.me && !document.hidden) load(); });
