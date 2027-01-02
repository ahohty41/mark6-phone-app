import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchSnapshot, mergeDraws } from '../scripts/snapshot.mjs';

const first = { prizeLevel: 1, winningUnits: 0, dividend: 0 };
const second = { prizeLevel: 2, winningUnits: 0.5, dividend: 1500 };
const bonus = { prizeLevel: 8, winningUnits: 1.2, dividend: 20 };
const draw = {
  drawNumber: '24/001', drawDate: '2024-01-02',
  numbers: ['01', '03', '11', '23', '35', '49'], extraNumber: '08', payoutDetails: [],
};
const paid = { ...draw, payoutDetails: [first, second] };

test('retains all archived results across years, sorts by date and deduplicates overlaps', () => {
  const rows = Array.from({ length: 100 }, (_, i) => ({
    ...draw, drawNumber: '24/' + String(i + 1).padStart(3, '0'),
    drawDate: new Date(Date.UTC(2024, 0, 2 + 3 * i)).toISOString().slice(0, 10),
  }));
  const latest = { ...draw, drawNumber: '25/001', drawDate: '2025-01-02' };
  const expected = [latest, ...rows.toReversed()];
  assert.deepEqual(mergeDraws(rows, [latest, ...rows.slice(-29), latest]), expected);
  assert.deepEqual(mergeDraws(expected, []), expected);
  assert.deepEqual(mergeDraws(expected, rows.slice(0, 30)), expected);
});

test('projects public fields only, keeps zero and fractional units and does not mutate input', () => {
  const raw = {
    ...paid, numbers: paid.numbers.toReversed(), turnover: 123,
    payoutDetails: [bonus, { ...second, prizeLevel: '2', unrelated: true }, first],
  };
  const before = structuredClone(raw);
  const expected = { ...draw, payoutDetails: [first, second, bonus] };
  const [result] = mergeDraws([draw], [raw]);
  assert.deepEqual(result, expected);
  result.numbers.pop();
  result.payoutDetails[0].dividend = 100;
  assert.deepEqual(raw, before);
});

test('keeps prior payouts when missing or incomplete and accepts full corrections for the same balls', () => {
  const revised = { ...second, dividend: 2300, winningUnits: 1 };
  const corrected = { ...paid, payoutDetails: [first, revised] };
  const partial = { ...draw, payoutDetails: [revised] };
  assert.deepEqual(mergeDraws([paid], [draw]), [paid]);
  assert.deepEqual(mergeDraws([paid], [partial]), [paid]);
  assert.deepEqual(mergeDraws([paid], [{ ...draw, payoutDetails: [bonus] }]),
    [{ ...paid, payoutDetails: [first, second, bonus] }]);
  assert.deepEqual(mergeDraws([paid], [{ ...corrected, numbers: draw.numbers.toReversed() }]), [corrected]);
  assert.deepEqual(mergeDraws([], [paid, draw]), [paid]);
  assert.throws(() => mergeDraws([], [paid, corrected]), /Conflicting payouts/);
});

test('aborts the batch on conflicting identities, calendar days and issue order', () => {
  for (const conflict of [
    { drawDate: '2024-01-03' }, { extraNumber: '09' },
    { numbers: ['01', '03', '11', '23', '35', '48'] },
    { drawNumber: '24/002' }, { drawNumber: '24/002', drawDate: '2024-01-01' },
  ]) {
    const row = { ...draw, ...conflict };
    assert.throws(() => mergeDraws([paid], [row]));
    assert.throws(() => mergeDraws([], [paid, row]));
  }
});

test('rejects malformed archive or incoming draws including false calendar dates and duplicate balls', () => {
  assert.throws(() => mergeDraws(null, []));
  assert.throws(() => mergeDraws([], {}));
  assert.throws(() => mergeDraws([], [null]));
  assert.deepEqual(mergeDraws([], [{ ...draw, drawDate: '2024-02-29' }])[0].drawDate, '2024-02-29');
  for (const invalid of [
    { drawNumber: '24/000' }, { drawNumber: '24/1' }, { drawNumber: '23/001' },
    { drawDate: '2024-02-30' }, { drawDate: '2024-13-20' }, { drawDate: '2024-01-01+08:00' },
    { numbers: ['01'] }, { numbers: ['01', '03', '11', '23', '35', '35'] },
    ...['49', '00', '50', '1', 5, null].map(extraNumber => ({ extraNumber })),
    { payoutDetails: undefined }, { payoutDetails: false }, { payoutDetails: [null] },
  ]) {
    const row = { ...draw, ...invalid };
    assert.throws(() => mergeDraws([], [row]));
    assert.throws(() => mergeDraws([row], [draw]));
  }
});

test('invalid payout rows cannot be silently converted to zero or replace saved payouts', () => {
  for (const change of [
    { prizeLevel: 0 }, { prizeLevel: '1.1' }, { prizeLevel: true }, { prizeLevel: '2' },
    { winningUnits: -1 }, { winningUnits: undefined }, { winningUnits: null }, { winningUnits: Infinity },
    { dividend: '10' }, { dividend: false }, { dividend: -1 }, { dividend: NaN },
  ]) {
    const bad = { ...draw, payoutDetails: [{ ...first, ...change }, second] };
    assert.throws(() => mergeDraws([paid], [bad]), /Invalid payout/);
  }
});

const origin = 'https://example-123.vercel.app';
const snapshot = data => Response.json({ success: true, data });

test('one public GET reads only the cache endpoint, never forwarding credentials or redirects', async () => {
  let calls = 0;
  const result = await fetchSnapshot(origin + '/', async (url, options) => {
    calls++;
    assert.equal(url, origin + '/api/site-snapshot');
    assert.equal(options.method, 'GET');
    assert.equal(options.redirect, 'error');
    assert.equal(options.credentials, 'omit');
    assert.deepEqual(options.headers, { Accept: 'application/json' });
    assert.ok(options.signal instanceof AbortSignal);
    return snapshot([{ ...paid, turnover: 90 }, draw]);
  });
  assert.equal(calls, 1);
  assert.deepEqual(result, [paid]);
});

test('rejects unexpected origins before attempting any request', async () => {
  let calls = 0;
  for (const value of [
    '', null, 'http://example.vercel.app', 'https://vercel.app', 'https://myvercel.app',
    'https://.vercel.app', 'https://-bad.vercel.app', 'https://bad-.vercel.app',
    'https://name@example.vercel.app', 'https://example.vercel.app@other.test',
    'https://127.0.0.1', origin + '.example.org', origin + ':8443', origin + '/api/draws',
    origin + '/ignored/..', origin + '/?x=1', origin + '#', origin + '\\other', origin + '\n',
  ]) {
    await assert.rejects(fetchSnapshot(value, async () => { calls++; }), /Invalid snapshot origin/);
  }
  assert.equal(calls, 0);
});

test('throws on failed HTTP responses, malformed payloads, future results and invalid rows', async () => {
  for (const response of [
    new Response(null, { status: 503 }), Response.redirect(origin + '/other'),
    new Response('{}'), new Response('{', { headers: { 'content-type': 'application/json' } }),
    Response.json({ success: false, data: [draw] }), Response.json({ success: 1, data: [draw] }),
    snapshot(null), snapshot([]), snapshot([draw, {}]),
    snapshot([{ ...draw, drawNumber: '99/001', drawDate: '2099-01-02' }]),
  ]) {
    await assert.rejects(fetchSnapshot(origin, async () => response));
  }
});

test('bounds both advertised and streamed bytes and cancels oversized streams', async () => {
  const large = snapshot([draw]);
  large.headers.set('content-length', String(1024 * 1024));
  await assert.rejects(fetchSnapshot(origin, async () => large), /Invalid snapshot response/);
  let cancelled = false;
  const stream = new ReadableStream({
    pull(controller) { controller.enqueue(new Uint8Array(128 * 1024)); },
    cancel() { cancelled = true; },
  });
  const response = new Response(stream, { headers: { 'content-type': 'application/json', 'content-length': '1' } });
  await assert.rejects(fetchSnapshot(origin, async () => response), /Snapshot too large/);
  assert.ok(cancelled);
});

test('a timeout is propagated without retrying or changing endpoints', async t => {
  t.mock.method(AbortSignal, 'timeout', ms => {
    assert.equal(ms, 15_000);
    return AbortSignal.abort(new Error('timeout'));
  });
  let calls = 0;
  await assert.rejects(fetchSnapshot(origin, async (_, { signal }) => {
    calls++;
    signal.throwIfAborted();
  }), /timeout/);
  assert.equal(calls, 1);
});
