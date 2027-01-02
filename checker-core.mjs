// One standard HK$10 unit per six-number line. No storage or network access.
const tiers = [[6, 0], [5, 1], [5, 0], [4, 1], [4, 0], [3, 1], [3, 0]]

// Pascal's triangle through C(49, 6) keeps even a full pool a small calculation.
const combinations = [[1]]
for (let n = 1; n <= 49; n++) {
  const prev = combinations[n - 1]
  combinations.push(Array.from({ length: Math.min(6, n) + 1 },
    (_, k) => (prev[k - 1] ?? 0) + (prev[k] ?? 0)))
}
const ways = (available, needed) => combinations[available][needed] ?? 0

function isBall(value) {
  return (typeof value === 'number' || typeof value === 'string') &&
    /^(?:0?[1-9]|[1-4][0-9])$/.test(String(value))
}

function validDraw(draw) {
  if (typeof draw?.drawNumber !== 'string' || !/^\d\d\/(?!000)\d{3}$/.test(draw.drawNumber) ||
      typeof draw.drawDate !== 'string' || !Array.isArray(draw.numbers) || draw.numbers.length !== 6) return false
  // Hong Kong calendar dates may carry a timezone suffix in the feed.
  const day = draw.drawDate.slice(0, 10)
  if (!/^20\d\d-\d\d-\d\d$/.test(day) || day.slice(2, 4) !== draw.drawNumber.slice(0, 2)) return false
  const date = new Date(day)
  if (!Number.isFinite(date.valueOf()) || date.toISOString().slice(0, 10) !== day) return false
  const balls = [...draw.numbers, draw.extraNumber]
  return balls.every(isBall) && new Set(balls.map(Number)).size === 7
}

function parseLine(source, line) {
  const sides = source.replace(/[０-９，＋]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .split('+').map(s => s.trim())
  const banker = sides.length === 2
  if (sides.length > 2 || sides.includes('')) return '膽碼和拖碼之間請用一個「+」分隔，兩邊都要有號碼。'
  const groups = sides.map(s => s.split(/[\s,、]+/))
  if (!groups.flat().every(isBall)) return '請輸入 01 至 49 的號碼，用空格、逗號或頓號分隔。'
  const legs = groups.pop().map(Number)
  const bankers = banker ? groups[0].map(Number) : []
  const numbers = bankers.concat(legs)
  if (new Set(numbers).size !== numbers.length) return '同一組內的號碼不可重複，包括膽碼和拖碼。'
  if (bankers.length > 5) return '請選 1 至 5 個膽碼。'
  if (banker && numbers.length < 7) return '膽碼和拖碼合計最少要有 7 個號碼。'
  if (numbers.length < 6) return '單式要有 6 個號碼，複式最少要有 7 個。'
  const mode = banker ? 'banker' : numbers.length === 6 ? 'single' : 'multiple'
  return { line, mode, bankers, legs, numbers }
}

function ratesFrom(details) {
  const rates = new Map()
  if (!Array.isArray(details)) return rates
  for (const entry of details) {
    const level = entry?.prizeLevel
    if (typeof level !== 'number' && !(typeof level === 'string' && /^\d+$/.test(level))) continue
    const tier = Number(level)
    if (!Number.isInteger(tier) || tier < 1 || tier > tiers.length) continue
    const rate = entry.dividend
    // A zero or a second record for the same tier is not a reliable dividend.
    const usable = !rates.has(tier) && Number.isSafeInteger(rate) && rate > 0
    rates.set(tier, usable ? rate : null)
  }
  return rates
}

function totals(lines, counts, rates) {
  let winningLines = 0
  let total = 0
  const prizes = []
  for (let i = 0; i < counts.length; i++) {
    const count = counts[i]
    if (!count) continue
    const tier = i + 1
    const value = (rates.get(tier) ?? NaN) * count
    const amount = Number.isSafeInteger(value) ? value : null
    prizes.push({ tier, count, amount })
    winningLines += count
    total = total !== null && amount !== null && Number.isSafeInteger(total + amount) ? total + amount : null
  }
  return { lines, cost: lines * 10, winningLines, prizes, total }
}

function evaluate(ticket, main, bonus, rates) {
  const { bankers, legs, numbers } = ticket
  const hits = numbers.filter(n => main.has(n))
  const fixedMain = bankers.filter(n => main.has(n)).length
  const fixedBonus = Number(bankers.includes(bonus))
  const fixedMiss = bankers.length - fixedMain - fixedBonus
  const freeMain = hits.length - fixedMain
  const freeBonus = Number(legs.includes(bonus))
  const freeMiss = legs.length - freeMain - freeBonus
  // For each tier, subtract the mandatory balls before choosing the remaining
  // main, special and non-matching numbers independently from the legs.
  const counts = tiers.map(([m, b]) =>
    ways(freeMain, m - fixedMain) * ways(freeBonus, b - fixedBonus) * ways(freeMiss, 6 - m - b - fixedMiss))
  const slots = 6 - bankers.length
  const extra = fixedBonus ? 'banker' : freeBonus ? 'leg' : 'none'
  const bestLine = fixedMain + Math.min(slots, freeMain)
  return { ...ticket, hits, extra, bestLine, ...totals(ways(legs.length, slots), counts, rates) }
}

/** Check a complete batch or return line-specific messages without partial results. */
export function checkTickets(text, draw) {
  const failure = (...errors) => ({ ok: false, errors, duplicates: 0, results: [], summary: null })
  if (!validDraw(draw)) return failure('這期開獎資料未齊或有誤，請重新載入或選擇其他期數。')
  if (typeof text !== 'string') return failure('請先輸入一組號碼。')
  if (text.length > 24000) return failure('每次最多輸入 24,000 個字元，請分批核對。')
  const rows = text.split(/\r\n|[\n\r\u0085\u2028\u2029]/)
  const tickets = new Map()
  const errors = []
  let entered = 0
  for (const [index, row] of rows.entries()) {
    if (!row.trim()) continue
    if (++entered > 100) return failure('每次最多輸入 100 組號碼，請分批核對。')
    const ticket = parseLine(row, index + 1)
    if (typeof ticket === 'string') {
      errors.push(`第 ${index + 1} 行：${ticket}`)
      continue
    }
    const key = [ticket.bankers, ticket.legs].map(group => [...group].sort().join(',')).join('+')
    if (!tickets.has(key)) tickets.set(key, ticket)
  }
  if (errors.length) return failure(...errors)
  if (!entered) return failure('請先輸入一組號碼。')

  const main = new Set(draw.numbers.map(Number))
  const rates = ratesFrom(draw.payoutDetails)
  const results = Array.from(tickets.values(), ticket => evaluate(ticket, main, Number(draw.extraNumber), rates))
  const counts = tiers.map(() => 0)
  let lines = 0
  let winningGroups = 0
  for (const row of results) {
    lines += row.lines
    if (row.winningLines) winningGroups++
    for (const { tier, count } of row.prizes) counts[tier - 1] += count
  }
  const summary = { ...totals(lines, counts, rates), winningGroups }
  return { ok: true, errors, duplicates: entered - tickets.size, results, summary }
}
