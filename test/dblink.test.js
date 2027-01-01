import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { dbLink, whyRefused } from '../lib/dblink.js';
const AS_COPIED = 'postgresql://postgres.abc:[YOUR-PASSWORD]@aws-1-eu-west-1.pooler.supabase.com:5432/postgres';

test('the address can be pasted as copied, with any password in its own setting', () => {
  const hard = 'a%b@c#d/e?f:g [h]', u = dbLink(` ${AS_COPIED}\n`, ` ${hard} `);
  assert.equal(decodeURIComponent(u.password), hard); assert.equal(u.hostname, 'aws-1-eu-west-1.pooler.supabase.com'); assert.equal(u.username, 'postgres.abc');
  assert.equal(dbLink(AS_COPIED.replace('[YOUR-PASSWORD]', 'inside') + '?sslmode=require').password, 'inside');
  assert.equal(dbLink(AS_COPIED.replace('[YOUR-PASSWORD]', ' in%25side ')).password, 'in%25side');
});
test('a missing or refused password is explained and never shown', () => {
  assert.throws(() => dbLink(AS_COPIED), /DATABASE_PASSWORD/); assert.throws(() => dbLink('hello'), /not a valid address/);
  const why = p => whyRefused(dbLink(AS_COPIED, p), p);
  assert.match(why('[secret1]'), /square brackets/); assert.match(why('"secret1"'), /quotation/); assert.match(why('sec ret1'), /space/); assert.match(why('secret1'), /wait two minutes/);
  for (const p of ['[secret1]', '"secret1"', 'secret1']) assert.ok(!why(p).includes('secret1'));
});
test('a refused password stops the start with one plain message', async () => {
  const body = Buffer.from('SFATAL\0C28P01\0Mpassword authentication failed for user "postgres"\0\0'), head = Buffer.alloc(5); head.write('E'); head.writeInt32BE(body.length + 4, 1);
  const fake = net.createServer(s => { s.on('error', () => {}); s.once('data', () => s.end(Buffer.concat([head, body]))); }).listen(0, '127.0.0.1'); await new Promise(r => fake.once('listening', r));
  const r = await new Promise(done => execFile(process.execPath, ['server.js'], { cwd: path.join(import.meta.dirname, '..'), timeout: 20_000, env: { ...process.env, NODE_ENV: 'production', DATABASE_URL: `postgres://postgres:[YOUR-PASSWORD]@127.0.0.1:${fake.address().port}/postgres`, DATABASE_PASSWORD: '[secret1]' } }, (e, out, err) => done({ code: e?.code, err })));
  fake.close(); assert.equal(r.code, 1); assert.equal(r.err.trim(), 'The database refused the password in DATABASE_PASSWORD. It starts and ends with square brackets. Remove them.');
});
