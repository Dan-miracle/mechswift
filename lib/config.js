import { WORLD } from './countries.js';
// Everything you are likely to change lives here: name, countries, areas, fees and starting prices.
export const APP_NAME = process.env.APP_NAME || 'MechSwift';
export const RADIUS_KM = 25;          // how far away a mechanic may be
export const MAX_INVITES = 10;        // a fast job goes to at most this many mechanics at once
export const REPLY_MS = 3 * 60_000;   // time to answer a "now" request
export const REPLY_LATER_MS = 2 * 3600_000; // time to answer a booking for later
export const OPEN_MS = 2 * 3600_000;  // an unanswered "now" request closes after this

// rate: converts the naira starting prices below. round: smallest price step. fee: call-out and inspection.
// plan: monthly price per company vehicle. A placeholder until you test it with real companies.
export const TRIAL_DAYS = 30;
// People can sign up from any country. Only the countries listed here have a price guide, a company price and a list of areas.
const OPEN = {
  NG: { name: 'Nigeria', symbol: '₦', dial: '234', rate: 1, round: 500, fee: 5000, plan: 3000, areas: [
    ['Yaba', 6.5095, 3.3711], ['Surulere', 6.501, 3.3581], ['Ikeja', 6.6018, 3.3515], ['Lekki', 6.4478, 3.4723],
    ['Victoria Island', 6.4281, 3.4219], ['Ajah', 6.4698, 3.5852], ['Festac', 6.4664, 3.2836], ['Ikorodu', 6.6194, 3.5105]] },
  GH: { name: 'Ghana', symbol: 'GH₵', dial: '233', rate: 0.008, round: 5, fee: 40, plan: 25, areas: [
    ['Osu', 5.556, -0.1826], ['East Legon', 5.6358, -0.1614], ['Tema', 5.6698, -0.0166]] },
  KE: { name: 'Kenya', symbol: 'KSh ', dial: '254', rate: 0.09, round: 50, fee: 450, plan: 270, areas: [
    ['Westlands', -1.2676, 36.8108], ['Kilimani', -1.2921, 36.7856], ['Karen', -1.3197, 36.7073]] },
};
export const COUNTRIES = Object.fromEntries(WORLD.map(({ code, ...w }) => [code, { round: 1, fee: 0, plan: null, areas: [], ...w, ...OPEN[code] }]).sort((a, b) => a[1].name.localeCompare(b[1].name, 'en')));

// Starting prices in naira: [cause, low, high]. These are placeholders, NOT market rates.
// Replace them with real figures from your mechanics.
export const PROBLEMS = [
  { id: 'oil', name: 'Oil change or service', fixed: 35000, questions: [], causes: [['Oil and filter change', 35000, 35000]] },
  { id: 'bat', name: "Car won't start", questions: [
      ['What happens when you turn the key?', ['Clicking sound', 'Nothing at all', 'Engine turns but does not start']],
      ['Are the dashboard lights dim?', ['Yes', 'No']]],
    causes: [['Weak or flat battery', 45000, 110000], ['Faulty starter motor', 50000, 130000], ['Fuel or ignition fault', 30000, 150000]] },
  { id: 'brk', name: 'Brake noise or weak brakes', questions: [
      ['How does the pedal feel?', ['Normal', 'Soft or sinks down', 'Shakes']],
      ['When do you hear noise?', ['Every time I brake', 'Only sometimes', 'No noise']]],
    causes: [['Worn brake pads', 25000, 60000], ['Worn brake discs', 60000, 140000], ['Brake fluid leak or caliper fault', 40000, 160000]],
    stop: a => a[0] === 'Soft or sinks down' && "Don't drive the car. A soft brake pedal can mean the brakes are about to fail." },
  { id: 'lit', name: 'Warning light', photo: 'Take a clear photo of the dashboard with the light on.', questions: [
      ['Which light looks closest?', ['Engine', 'Oil can (red)', 'Temperature', 'Battery']],
      ['Is it flashing?', ['Yes', 'No']]],
    causes: [['Faulty sensor', 20000, 70000], ['Ignition or fuel fault', 30000, 120000], ['Low fluid or charging fault', 25000, 150000]],
    stop: a => /^(Oil|Temp)/.test(a[0]) ? 'Stop the engine and leave it off. Driving on can destroy it.'
      : a[1] === 'Yes' && "Don't drive on. A flashing light can mean serious engine damage." },
  { id: 'hot', name: 'Overheating', questions: [
      ['Do you see steam or a puddle?', ['Yes', 'No']], ['Is the fan running?', ['Yes', 'No', 'Not sure']]],
    causes: [['Low coolant or a leak', 20000, 80000], ['Faulty fan or thermostat', 35000, 110000], ['Water pump or head gasket', 80000, 350000]],
    stop: () => "Stop the engine now. Don't open the radiator cap while it is hot, because it can burn you." },
  { id: 'ac', name: 'Air conditioning', questions: [['What is the problem?', ['Blows warm air', 'Weak airflow', 'Bad smell']]],
    causes: [['Gas refill needed', 25000, 45000], ['Blocked filter or fan fault', 15000, 60000], ['Compressor fault', 120000, 300000]] },
  { id: 'dnt', name: 'Dent, scratch or broken light', photo: 'Take a close photo of the damage.', questions: [
      ['Does the damage touch a wheel or a light?', ['Yes', 'No']]],
    causes: [['Surface repair and paint', 40000, 120000], ['Panel or light replacement', 80000, 260000]],
    stop: a => a[0] === 'Yes' && "Check that the wheel turns freely and the lights work before you drive. If not, don't drive." },
  { id: 'lek', name: 'Leak under the car', photo: 'With the engine off and cool, photograph the puddle.', questions: [
      ['What does it look like?', ['Clear water', 'Dark oil', 'Green, pink or orange', 'Smells like petrol']]],
    causes: [['Loose or worn seal', 20000, 70000], ['Leaking hose', 25000, 80000], ['Radiator or gasket leak', 60000, 220000]],
    stop: a => /petrol/.test(a[0]) && "Don't start the car. Move away from it and keep flames and cigarettes far off." },
  { id: 'oth', name: 'Something else', describe: true, questions: [
      ['Do the brakes and steering feel normal?', ['Yes', 'No', 'Not sure']], ['Can you smell fuel or burning?', ['Yes', 'No']]],
    causes: [['Fault to be found at inspection', 20000, 150000]],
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
/** A starting price in the country's money, or 0 where we have no price guide. */
export const money = (cc, naira) => { const c = COUNTRIES[cc]; return !c.rate ? 0 : Math.max(c.round, Math.round(naira * c.rate / c.round) * c.round); };
export const publicConfig = () => ({ name: APP_NAME, skills: SKILLS, own: OWN, checks: CHECKS, quals: Object.fromEntries(Object.entries(QUALS).map(([k, v]) => [k, v[0]])), levels: LEVELS, points: POINTS, pass: PASS, needs: NEEDS, fuels: FUELS, gearboxes: GEARBOXES, started: STARTED, drives: DRIVES, radius: RADIUS_KM, trial: TRIAL_DAYS,
  countries: Object.fromEntries(Object.entries(COUNTRIES).map(([k, c]) => [k, { name: c.name, symbol: c.symbol, dial: c.dial, fee: c.fee, plan: c.plan, round: c.round, areas: c.areas.map(a => a[0]) }])),
  problems: PROBLEMS.map(({ id, name, photo, questions, describe, fixed, causes }) => ({ id, name, photo, questions, describe, fixed: !!fixed, causes: causes.map(c => c[0]) })) });
