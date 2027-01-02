import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkTickets } from '../checker-core.mjs'

// Synthetic source, including a numeric string tier and fractional winning units.
const rates = [1000000, 200000, 50000, 9000, 600, 300, 45]
const draw = {
  drawNumber: '26/025', drawDate: '2026-03-01+08:00',
  numbers: ['04', '08', '12', '16', '20', '24'], extraNumber: '29',
  payoutDetails: rates.map((dividend, i) => ({
    prizeLevel: i === 0 ? '1' : i + 1, winningUnits: i + 0.5, dividend
  })).reverse()
}
const jackpot = '4 8 12 16 20 24'
const miss = '9 13 17 21 25 29'
const pool = Array.from({ length: 49 }, (_, i) => i + 1)

function rejectInput(text, source) {
  const result = checkTickets(text, source)
  assert.equal(result.ok, false)
  assert.deepEqual(result.results, [])
  assert.equal(result.summary, null)
  assert.ok(result.errors.length)
  return result.errors
}

test('single tickets span all tiers and the extra cannot replace a main ball', () => {
  const input = [jackpot, '4 8 12 16 20 29', '4 8 12 16 20 31', '4 8 12 16 29 31',
    '4 8 12 16 31 32', '4 8 12 29 31 32', '4 8 12 31 32 33', '4 8 29 31 32 33']
  const { ok, errors, results, summary } = checkTickets(input.join('\n'), draw)
  const prizes = rates.map((amount, i) => ({ tier: i + 1, count: 1, amount }))
  assert.equal(ok, true)
  assert.deepEqual(errors, [])
  assert.deepEqual(results.map(r => r.mode), Array(8).fill('single'))
  assert.deepEqual(results.map(r => r.total), [...rates, 0])
  assert.deepEqual(results.map(r => r.bestLine), [6, 5, 5, 4, 4, 3, 3, 2])
  assert.deepEqual(results.map(r => r.prizes), [...prizes.map(p => [p]), []])
  assert.deepEqual(summary, {
    lines: 8, cost: 80, winningGroups: 7, winningLines: 7, prizes, total: 1259945
  })
})

test('bankers occupy a slot even when they miss or match the extra', () => {
  const { results: [fixed, missed, multiple], summary } =
    checkTickets('29 + ' + jackpot + '\n30 + ' + jackpot + '\n' + jackpot + ' 29', draw)
  assert.deepEqual(fixed.bankers, [29])
  assert.deepEqual(fixed.legs, [4, 8, 12, 16, 20, 24])
  assert.deepEqual(fixed.numbers, [29, ...fixed.legs])
  assert.deepEqual(fixed.hits, fixed.legs)
  assert.deepEqual([fixed.mode, fixed.extra, fixed.bestLine], ['banker', 'banker', 5])
  assert.deepEqual(fixed.prizes, [{ tier: 2, count: 6, amount: 1200000 }])
  assert.deepEqual([missed.extra, missed.bestLine, missed.total], ['none', 5, 300000])
  assert.deepEqual([multiple.mode, multiple.extra, multiple.bestLine], ['multiple', 'leg', 6])
  assert.deepEqual(summary, {
    lines: 19, cost: 190, winningGroups: 3, winningLines: 19, total: 3700000,
    prizes: [{ tier: 1, count: 1, amount: 1000000 }, { tier: 2, count: 12, amount: 2400000 },
      { tier: 3, count: 6, amount: 300000 }]
  })
})

test('full-width digits, punctuation, source lines and duplicates respect banker roles', () => {
  const { results, duplicates } = checkTickets(' ０４，８＋１２、１６ 20\t24 29\r\n\r\n' +
    '8 4+29 24 20 16 12\u00854+8 12 16 20 24 29\u2028' + jackpot + ' 29\u2029' +
    '29,24,20,16,12,8,4', draw)
  assert.equal(duplicates, 2)
  assert.deepEqual(results.map(r => [r.line, r.bankers]), [[1, [4, 8]], [4, [4]], [5, []]])
})

test('invalid batches report all affected lines and withhold otherwise valid results', () => {
  const bad = ['4 8 12 16 20', '4 04 8 12 16 20', '4 + 04 8 12 16 20 24', '4 + 8 12 16 20 24',
    jackpot + ' + 1', '+ ' + jackpot, jackpot + ' + ', '4+8+12 16 20 24 29',
    ...['00', '-1', '1.9', '50', '0x1', '3e1', '100', 'a', '①', '<i>'].map(x => jackpot + ' ' + x)]
  const errors = rejectInput([jackpot, '', ...bad].join('\r\n'), draw)
  assert.deepEqual(errors.map(e => Number(e.match(/第 (\d+) 行/)[1])), bad.map((_, i) => i + 3))
  for (const empty of [null, undefined, 0, '', ' \r\n\u0085 ']) rejectInput(empty, draw)
})

test('limits count non-empty rows before deduplication, plus all input characters', () => {
  const hundred = Array(100).fill(jackpot).join('\n\n')
  assert.equal(checkTickets(hundred.padEnd(24000), draw).duplicates, 99)
  assert.match(rejectInput(hundred + '\n' + jackpot, draw)[0], /100/)
  assert.match(rejectInput(hundred.padEnd(24001), draw)[0], /24,000/)
})

test('invalid issue, calendar day or incomplete 6+1 never generates a result', () => {
  rejectInput(jackpot, null)
  for (const broken of [
    { drawNumber: '26/000' }, { drawNumber: '27/025' }, { drawNumber: '26/25' },
    { drawDate: '2026-02-29' }, { drawDate: '2026-13-01' }, { numbers: null },
    { numbers: [4, 8, 12, 16, 20] }, { numbers: ['04', 4, 12, 16, 20, 24] },
    { numbers: [4, 8, , 16, 20, 24] }, { numbers: [4, 8, 12, 16, 20, '50'] },
    { extraNumber: '00' }, { extraNumber: 4 }, { extraNumber: ['29'] }
  ]) rejectInput(jackpot, { ...draw, ...broken })
  const next = { ...draw, drawDate: '2026-03-03', drawNumber: '26/026', numbers: [1, 2, 3, 5, 6, 7] }
  assert.equal(checkTickets(jackpot, next).summary.total, 0)
  assert.equal(checkTickets(jackpot, draw).summary.total, 1000000)
})

test('unavailable, zero, duplicate or invalid dividends never produce a partial total', () => {
  const known = { prizeLevel: '02', winningUnits: 0.5, dividend: 1000 }
  const ticket = jackpot + ' 29'
  for (const data of [[], [{ ...known, prizeLevel: 1 }, { ...known, prizeLevel: '1' }],
    ...[0, -5, NaN, null, '123', 2.5, Infinity, undefined, 2 ** 54].map(dividend => [{ prizeLevel: 1, dividend }])]) {
    const { results: [won, lost], summary } =
      checkTickets(ticket + '\n' + miss, { ...draw, payoutDetails: [known, ...data] })
    assert.deepEqual(won.prizes, [
      { tier: 1, count: 1, amount: null }, { tier: 2, count: 6, amount: 6000 }
    ])
    assert.deepEqual([won.total, lost.total, summary.total], [null, 0, null])
    assert.deepEqual([summary.winningGroups, summary.winningLines], [1, 7])
  }
  for (const payoutDetails of [null, undefined, {}, [], [null]]) {
    const source = { ...draw, payoutDetails }
    assert.equal(checkTickets(ticket, source).summary.total, null)
    assert.equal(checkTickets(miss, source).summary.total, 0)
  }
  const risky = { ...draw, payoutDetails: [{ ...known, dividend: Number.MAX_SAFE_INTEGER }] }
  assert.equal(checkTickets('29 + ' + jackpot, risky).summary.prizes[0].amount, null)
})

test('full 49-ball pool has the expected count for every prize tier', () => {
  const { summary } = checkTickets(pool.join(' '), draw)
  assert.equal(summary.lines, 13983816)
  assert.equal(summary.cost, 139838160)
  assert.deepEqual(summary.prizes.map(p => p.count), [1, 6, 252, 630, 12915, 17220, 229600])
})

// Independent oracle: form actual lines and classify each one by counting
// matching balls. Try every possible selection of 0–5 bankers in this pool.
test('each possible banker subset of eleven picks agrees with individual line checks', () => {
  const picked = [3, 4, 8, 9, 12, 16, 17, 20, 24, 29, 30]
  const winning = draw.numbers.map(Number)
  const select = mask => picked.filter((_, i) => mask & (1 << i))
  const lines = []
  for (let mask = 0; mask < 2 ** picked.length; mask++) {
    const row = select(mask)
    if (row.length !== 6) continue
    const hits = row.filter(n => winning.includes(n)).length
    const tier = hits < 3 ? 0 : (6 - hits) * 2 + (row.includes(29) ? 0 : 1)
    lines.push({ mask, hits, tier })
  }
  for (let mask = 0; mask < 2 ** picked.length; mask++) {
    const bankers = select(mask)
    if (bankers.length > 5) continue
    const input = (mask ? bankers.join(' ') + '+' : '') + select(~mask).join(' ')
    const { results: [actual] } = checkTickets(input, draw)
    const expected = lines.filter(line => (line.mask & mask) === mask)
    const counts = rates.map((_, i) => expected.filter(line => line.tier === i + 1).length)
    assert.equal(actual.lines, expected.length, input)
    assert.equal(actual.bestLine, Math.max(...expected.map(line => line.hits)), input)
    assert.equal(actual.total, counts.reduce((sum, n, i) => sum + n * rates[i], 0), input)
    assert.deepEqual(rates.map((_, i) => actual.prizes.find(p => p.tier === i + 1)?.count ?? 0), counts, input)
  }
})
