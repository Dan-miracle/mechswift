// Runs the AI path against a stand-in server, so it needs no key and costs nothing.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
let reply, seen; const fake = http.createServer(async (q, r) => { let s = ''; for await (const c of q) s += c; seen = JSON.parse(s); r.writeHead(200, { 'Content-Type': 'application/json' }); r.end(JSON.stringify({ id: 'm', type: 'message', role: 'assistant', model: 'x', stop_reason: reply.stop || 'end_turn', content: [{ type: 'text', text: JSON.stringify(reply.out) }], usage: { input_tokens: 1, output_tokens: 1 } })); });
await new Promise(r => fake.listen(0, r));
process.env.DATA_DIR = mkdtempSync(path.join(tmpdir(), 'garavo-ai-')); process.env.ANTHROPIC_API_KEY = 'test'; process.env.ANTHROPIC_BASE_URL = `http://localhost:${fake.address().port}`; process.env.NO_PROXY = 'localhost';
const { DATA_DIR } = await import('../lib/db.js'), { makeEstimate } = await import('../lib/estimate.js');
const ask = x => makeEstimate({ problemId: 'brk', country: 'NG', car: { brand: 'Kia', model: 'Rio', year: 2015 }, answers: ['Normal', 'No noise'], details: '', ...x });
test('AI reorders causes and can add a warning; prices stay ours', async () => {
  writeFileSync(path.join(DATA_DIR, 'photos', 'p1'), 'abc'); reply = { out: { causes: ['Worn brake discs', 'Made-up cause'], note: 'Check the discs.', stop_driving: true } };
  const e = await ask({ photo: { id: 'p1', mime: 'image/jpeg' } });
  assert.deepEqual(e.causes, [['Worn brake discs', 60000, 140000]]); assert.equal(e.source, 'ai'); assert.ok(e.stop); assert.equal(e.ranges.at(-1)[1], 140000);
  assert.equal(seen.messages[0].content[0].source.data, Buffer.from('abc').toString('base64'));
});
test('AI cannot remove a safety warning', async () => { reply = { out: { causes: ['Worn brake pads'], note: 'Fine.', stop_driving: false } }; assert.match((await ask({ answers: ['Soft or sinks down', 'No noise'] })).stop, /Don't drive/); });
test('a refused or unusable AI answer falls back to the rules', async () => { reply = { stop: 'refusal', out: {} }; const e = await ask(); assert.equal(e.source, 'rules'); assert.equal(e.causes.length, 3); });
test.after(() => { fake.close(); fake.closeAllConnections(); });
