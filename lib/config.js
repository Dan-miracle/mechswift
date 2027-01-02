import { WORLD } from './countries.js';
import { LEVELS_BY_COUNTRY } from './price-levels.js';
// Everything you are likely to change lives here: name, countries, areas, fees and starting prices.
export const APP_NAME = process.env.APP_NAME || 'MechSwift';
export const RADIUS_KM = 25;          // how far away a mechanic may be
export const FAR_KM = 60;             // how far we look when nobody is within RADIUS_KM
export const MAX_INVITES = 10;        // a fast job goes to at most this many mechanics at once
export const REPLY_MS = 3 * 60_000;   // time to answer a "now" request
export const REPLY_LATER_MS = 2 * 3600_000; // time to answer a booking for later
export const OPEN_MS = 2 * 3600_000;  // an unanswered "now" request closes after this

// What a mechanic pays us for each finished job. `of` is 'labour' (parts are left out) or 'bill' (everything the owner pays).
export const JOB_FEE = { percent: 10, of: 'labour' };
export const jobFee = (parts, labour) => Math.round((JOB_FEE.of === 'bill' ? parts + labour : labour) * JOB_FEE.percent / 100);
// Prices start from two sets of figures: naira prices for Nigeria and dollar prices for the United States. Every other country is
// worked out between the two from its price level and exchange rate (price-levels.js, made by `npm run world`). They are early estimates,
// NOT market rates. Countries missing from price-levels.js have no price guide, and mechanics there send their own price.
const FEE = [5000, 90]; // call-out and inspection
const BASE = LEVELS_BY_COUNTRY.NG;
const step = cc => { if (cc === 'NG') return 500; const top = LEVELS_BY_COUNTRY[cc].perDollar * 6.4, p = 10 ** Math.floor(Math.log10(top)); return Math.max(1, top >= 5 * p ? 5 * p : p); }; // smallest price step, about 5 dollars
const local = (cc, [naira, dollars]) => { if (cc === 'NG') return naira; const c = LEVELS_BY_COUNTRY[cc], t = Math.min(1.1, Math.max(0, Math.log(c.level / BASE.level) / Math.log(1 / BASE.level))); return (naira / BASE.perDollar) ** (1 - t) * dollars ** t * c.perDollar; };
/** A starting price [naira, dollars] in the country's money, or 0 where we have no price guide. */
export const money = (cc, pair) => { if (!LEVELS_BY_COUNTRY[cc]) return 0; const s = step(cc); return Math.max(s, Math.round(local(cc, pair) / s) * s); };
const guide = cc => LEVELS_BY_COUNTRY[cc] ? { round: step(cc), fee: money(cc, FEE) } : { round: 1, fee: 0 };
// Your own neighbourhoods, shown before the towns in places.json.gz. Add one as [name, latitude, longitude].
const AREAS = {
  NG: [['Yaba', 6.5095, 3.3711], ['Surulere', 6.501, 3.3581], ['Ikeja', 6.6018, 3.3515], ['Lekki', 6.4478, 3.4723],
    ['Victoria Island', 6.4281, 3.4219], ['Ajah', 6.4698, 3.5852], ['Festac', 6.4664, 3.2836], ['Ikorodu', 6.6194, 3.5105]],
  GH: [['Osu', 5.556, -0.1826], ['East Legon', 5.6358, -0.1614], ['Tema', 5.6698, -0.0166]],
  KE: [['Westlands', -1.2676, 36.8108], ['Kilimani', -1.2921, 36.7856], ['Karen', -1.3197, 36.7073]],
};
export const COUNTRIES = Object.fromEntries(WORLD.map(({ code, ...w }) => [code, { ...w, ...guide(code), areas: AREAS[code] || [] }]).sort((a, b) => a[1].name.localeCompare(b[1].name, 'en')));

// Starting prices: [cause, low and high in naira, low and high in US dollars]. The naira ones are placeholders, so replace them with real
// figures from your mechanics. The dollar ones follow published US price guides (docs/PRICES.md).
export const PROBLEMS = [
  { id: 'oil', name: 'Oil change or service', fixed: true, questions: [], causes: [['Oil and filter change', [35000, 80], [35000, 80]]] },
  { id: 'bat', name: "Car won't start", questions: [
      ['What happens when you turn the key?', ['Clicking sound', 'Nothing at all', 'Engine turns but does not start']],
      ['Are the dashboard lights dim?', ['Yes', 'No']]],
    causes: [['Weak or flat battery', [45000, 150], [110000, 350]], ['Faulty starter motor', [50000, 300], [130000, 840]], ['Fuel or ignition fault', [30000, 150], [150000, 800]]] },
  { id: 'brk', name: 'Brake noise or weak brakes', questions: [
      ['How does the pedal feel?', ['Normal', 'Soft or sinks down', 'Shakes']],
      ['When do you hear noise?', ['Every time I brake', 'Only sometimes', 'No noise']]],
    causes: [['Worn brake pads', [25000, 150], [60000, 350]], ['Worn brake discs', [60000, 300], [140000, 630]], ['Brake fluid leak or caliper fault', [40000, 200], [160000, 800]]],
    stop: a => a[0] === 'Soft or sinks down' && "Don't drive the car. A soft brake pedal can mean the brakes are about to fail." },
  { id: 'lit', name: 'Warning light', photo: 'Take a clear photo of the dashboard with the light on.', questions: [
      ['Which light looks closest?', ['Engine', 'Oil can (red)', 'Temperature', 'Battery']],
      ['Is it flashing?', ['Yes', 'No']]],
    causes: [['Faulty sensor', [20000, 65], [70000, 450]], ['Ignition or fuel fault', [30000, 150], [120000, 800]], ['Low fluid or charging fault', [25000, 100], [150000, 850]]],
    stop: a => /^(Oil|Temp)/.test(a[0]) ? 'Stop the engine and leave it off. Driving on can destroy it.'
      : a[1] === 'Yes' && "Don't drive on. A flashing light can mean serious engine damage." },
  { id: 'hot', name: 'Overheating', questions: [
      ['Do you see steam or a puddle?', ['Yes', 'No']], ['Is the fan running?', ['Yes', 'No', 'Not sure']]],
    causes: [['Low coolant or a leak', [20000, 90], [80000, 315]], ['Faulty fan or thermostat', [35000, 150], [110000, 750]], ['Water pump or head gasket', [80000, 450], [350000, 2500]]],
    stop: () => "Stop the engine now. Don't open the radiator cap while it is hot, because it can burn you." },
  { id: 'ac', name: 'Air conditioning', questions: [['What is the problem?', ['Blows warm air', 'Weak airflow', 'Bad smell']]],
    causes: [['Gas refill needed', [25000, 190], [45000, 500]], ['Blocked filter or fan fault', [15000, 60], [60000, 450]], ['Compressor fault', [120000, 425], [300000, 1250]]] },
  { id: 'dnt', name: 'Dent, scratch or broken light', photo: 'Take a close photo of the damage.', questions: [
      ['Does the damage touch a wheel or a light?', ['Yes', 'No']]],
    causes: [['Surface repair and paint', [40000, 300], [120000, 1200]], ['Panel or light replacement', [80000, 400], [260000, 1800]]],
    stop: a => a[0] === 'Yes' && "Check that the wheel turns freely and the lights work before you drive. If not, don't drive." },
  { id: 'lek', name: 'Leak under the car', photo: 'With the engine off and cool, photograph the puddle.', questions: [
      ['What does it look like?', ['Clear water', 'Dark oil', 'Green, pink or orange', 'Smells like petrol']]],
    causes: [['Loose or worn seal', [20000, 75], [70000, 670]], ['Leaking hose', [25000, 90], [80000, 315]], ['Radiator or gasket leak', [60000, 250], [220000, 920]]],
    stop: a => /petrol/.test(a[0]) && "Don't start the car. Move away from it and keep flames and cigarettes far off." },
  { id: 'oth', name: 'Something else', describe: true, questions: [
      ['Do the brakes and steering feel normal?', ['Yes', 'No', 'Not sure']], ['Can you smell fuel or burning?', ['Yes', 'No']]],
    causes: [['Fault to be found at inspection', [20000, 90], [150000, 1000]]],
    stop: a => a[1] === 'Yes' ? "Don't start the car. Move away from it until a mechanic has checked the smell."
      : a[0] === 'No' && "Don't drive the car. Brake or steering problems need a mechanic first." },
];
export const FUELS = ['Petrol', 'Diesel', 'Hybrid', 'Electric', 'Gas (CNG or LPG)'], GEARBOXES = ['Automatic', 'Manual'];
export const STARTED = ['Today', 'This week', 'Longer ago', 'Not sure'], UNSAFE = "It doesn't feel safe", DRIVES = ['Yes', UNSAFE, "No, it won't move"];
export const SKILLS = ['General repairs', 'Engine', 'Brakes', 'Electrical', 'Air conditioning', 'Body and paint', 'Tyres', 'Oil and servicing'];
// Which skill each problem needs. A mechanic tested in it, or in general repairs, gets the request.
export const NEEDS = { oil: 'Oil and servicing', bat: 'Electrical', brk: 'Brakes', lit: 'Electrical', hot: 'Engine', ac: 'Air conditioning', dnt: 'Body and paint', lek: 'Engine' };

// How a mechanic is judged, out of 100. Practical work counts most, so skill without a degree can still reach the top.
export const PASS = 3;                // lowest test mark, out of 5, that counts as passed
export const OWN = ['Can do with help', 'Can do alone', 'Can teach others'];
export const CHECKS = { identity: 'Saw an ID and the face matches', workshop: 'Visited the workshop', references: 'Called two customers' };
export const QUALS = { degree: ['Degree', 20], diploma: ['Diploma (OND, HND or similar)', 18], maker: ['Car maker training', 18], trade: ['Trade test or certificate', 15], apprentice: ['Apprenticeship', 12] };
export const POINTS = { practical: 50, experience: 20, qualification: 20, references: 10 }, FULL_YEARS = 15;
export const LEVELS = [['Expert', 80], ['Skilled', 60], ['Verified', 0]];
export const problem = id => PROBLEMS.find(p => p.id === id);
export const publicConfig = () => ({ name: APP_NAME, skills: SKILLS, own: OWN, checks: CHECKS, quals: Object.fromEntries(Object.entries(QUALS).map(([k, v]) => [k, v[0]])), levels: LEVELS, points: POINTS, pass: PASS, needs: NEEDS, fuels: FUELS, gearboxes: GEARBOXES, started: STARTED, drives: DRIVES, radius: RADIUS_KM, far: FAR_KM, jobFee: JOB_FEE,
  countries: Object.fromEntries(Object.entries(COUNTRIES).map(([k, c]) => [k, { name: c.name, symbol: c.symbol, dial: c.dial, fee: c.fee, round: c.round }])),
  problems: PROBLEMS.map(({ id, name, photo, questions, describe, fixed, causes }) => ({ id, name, photo, questions, describe, fixed: !!fixed, causes: causes.map(c => c[0]) })) });
