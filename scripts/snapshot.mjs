const MAX_BYTES = 512 * 1024;
const ORIGIN = /^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.vercel\.app\/?$/i;

// Winning units in the cache have already been converted from tenths.
function payouts(rows) {
  if (!Array.isArray(rows)) throw new Error('Missing payout table');
  const levels = new Set();
  const result = [];
  for (const row of rows) {
    const { prizeLevel, winningUnits, dividend } = row ?? {};
    const level = typeof prizeLevel === 'string' ? Number(prizeLevel) : prizeLevel;
    if (!Number.isSafeInteger(level) || level < 1 || levels.has(level) ||
        !Number.isFinite(winningUnits) || winningUnits < 0 ||
        !Number.isFinite(dividend) || dividend < 0) {
      throw new Error('Invalid payout');
    }
    levels.add(level);
    result.push({ prizeLevel: level, winningUnits, dividend });
  }
  return result.sort((a, b) => a.prizeLevel - b.prizeLevel);
}

function normalize(draw) {
  const { drawNumber, drawDate, numbers, extraNumber, payoutDetails } = draw ?? {};
  if (typeof drawNumber !== 'string' || !/^\d{2}\/(?!000)\d{3}$/.test(drawNumber) ||
      typeof drawDate !== 'string' || !/^20\d\d-\d\d-\d\d$/.test(drawDate) ||
      drawDate.slice(2, 4) !== drawNumber.slice(0, 2) ||
      !Number.isFinite(Date.parse(drawDate)) || !new Date(drawDate).toISOString().startsWith(drawDate)) {
    throw new Error('Invalid draw number or date');
  }
  if (!Array.isArray(numbers) || numbers.length !== 6) throw new Error('Expected six numbers');
  const balls = [...numbers, extraNumber];
  if (new Set(balls).size !== 7 || !balls.every(n => typeof n === 'string' && /^(0[1-9]|[1-4]\d)$/.test(n))) {
    throw new Error('Invalid draw numbers');
  }
  return { drawNumber, drawDate, numbers: [...numbers].sort(), extraNumber, payoutDetails: payouts(payoutDetails) };
}

function combine(saved, next, allowCorrection) {
  if (!saved) return next;
  if (saved.drawDate !== next.drawDate || saved.extraNumber !== next.extraNumber ||
      saved.numbers.join() !== next.numbers.join()) {
    throw new Error('Conflicting results for ' + next.drawNumber);
  }

  // A partial cache may add missing levels. Only a table covering the saved
  // levels can correct existing amounts. Duplicates in one batch have no priority.
  const levels = new Map(next.payoutDetails.map(p => [p.prizeLevel, p]));
  const complete = saved.payoutDetails.every(p => levels.has(p.prizeLevel));
  for (const prior of saved.payoutDetails) {
    const current = levels.get(prior.prizeLevel);
    if (current && !allowCorrection &&
        (current.winningUnits !== prior.winningUnits || current.dividend !== prior.dividend)) {
      throw new Error('Conflicting payouts for ' + next.drawNumber);
    }
    if (!complete) levels.set(prior.prizeLevel, prior);
  }
  next.payoutDetails = [...levels.values()].sort((a, b) => a.prizeLevel - b.prizeLevel);
  return next;
}

function index(rows) {
  if (!Array.isArray(rows)) throw new Error('Expected a draw array');
  const result = new Map();
  for (const row of rows) {
    const draw = normalize(row);
    result.set(draw.drawNumber, combine(result.get(draw.drawNumber), draw, false));
  }
  return result;
}

export function mergeDraws(previous, incoming) {
  const archive = index(previous);
  for (const [id, draw] of index(incoming)) {
    archive.set(id, combine(archive.get(id), draw, true));
  }
  const draws = [...archive.values()].sort((a, b) => b.drawDate.localeCompare(a.drawDate));
  for (let i = 1; i < draws.length; i++) {
    const newer = draws[i - 1], older = draws[i];
    if (older.drawDate === newer.drawDate || older.drawNumber >= newer.drawNumber) {
      throw new Error('Draw dates and issue order disagree');
    }
  }
  return draws;
}

export async function fetchSnapshot(origin, fetchImpl = globalThis.fetch) {
  if (typeof origin !== 'string' || !ORIGIN.test(origin)) throw new Error('Invalid snapshot origin');
  const url = new URL('/api/site-snapshot', origin).href;
  const response = await fetchImpl(url, {
    method: 'GET', redirect: 'error', credentials: 'omit',
    headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(15_000),
  });
  if (response.status !== 200 || response.redirected || (response.url && response.url !== url) ||
      !/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type') ?? '') ||
      Number(response.headers.get('content-length')) > MAX_BYTES || !response.body) {
    await response.body?.cancel();
    throw new Error('Invalid snapshot response');
  }

  // Content-Length may be absent or describe only the compressed payload.
  let size = 0;
  const chunks = [];
  for await (const chunk of response.body) {
    size += chunk.byteLength;
    if (size > MAX_BYTES) throw new Error('Snapshot too large');
    chunks.push(chunk);
  }
  let payload;
  try {
    payload = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
  } catch {
    throw new Error('Malformed snapshot JSON');
  }
  if (payload?.success !== true || !Array.isArray(payload.data) || !payload.data.length) {
    throw new Error('Unavailable snapshot');
  }
  const draws = mergeDraws([], payload.data);
  const today = new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10);
  if (draws[0].drawDate > today) throw new Error('Future draw date');
  return draws;
}
