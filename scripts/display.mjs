// Shared HTML for the static pages and for changing draws in the local checker.
// Only validated archive fields and integer ticket values are interpolated.
const red = new Set([1, 2, 7, 8, 12, 13, 18, 19, 23, 24, 29, 30, 34, 35, 40, 45, 46])
const blue = new Set([3, 4, 9, 10, 14, 15, 20, 25, 26, 31, 36, 37, 41, 42, 47, 48])
export const colour = n => red.has(+n) ? 'red' : blue.has(+n) ? 'blue' : 'green'
export const pad = n => String(n).padStart(2, '0')
export const slug = draw => draw.drawNumber.replace('/', '-')
export const tierName = tier => ('頭二三四五六七八九'[tier - 1] || '第' + tier) + '獎'
export const digits = n => n.toLocaleString('en-US', { maximumFractionDigits: 3 })
export const money = n => n == null ? '暫未有資料' : 'HK$' + digits(n)
export function dateLabel(draw) {
  const day = '日一二三四五六'[new Date(draw.drawDate).getUTCDay()]
  return `<time datetime="${draw.drawDate}">${draw.drawDate.replaceAll('-', '.')}（${day}）</time>`
}

const glyphs = {
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  right: 'm9 6 6 6-6 6',
  down: 'm6 9 6 6 6-6',
  history: 'M3 11a9 9 0 1 1 2 7M3 4v7h6m3-4v5l3 2',
  check: 'M21 11v1a9 9 0 1 1-5-8M8 11l4 4 10-11',
  prize: 'M7 3h10v6a5 5 0 0 1-10 0ZM7 5H3v2a5 5 0 0 0 5 5m9-7h4v2a5 5 0 0 1-5 5m-4 2v6m-4 1h8',
  ticket: 'M3 5h18v5a2 2 0 0 0 0 4v5H3v-5a2 2 0 0 0 0-4ZM15 5v2m0 4v2m0 4v2M6.5 12l1.6 1.6L12 10',
  reset: 'M3 5v6h6m-6 0a9 9 0 1 1 2 7',
  lock: 'M6 10h12a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1Zm2 0V7a4 4 0 0 1 8 0v3m-4 4v3',
  play: 'M5 3v18l15-9ZM5 3l11 12m-11 6L16 9',
  book: 'M12 6C8 4 5 4 2 5v14c3-1 6-1 10 1 4-2 7-2 10-1V5c-3-1-6-1-10 1Zm0 0v14',
}
export function icon(name) {
  return `<svg class="ic" aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="${glyphs[name]}"/></svg>`
}

export function balls(draw, small = false) {
  const ball = n => `<span class="${colour(n)}"><b>${n}</b></span>`
  return `<span class="${small ? 'minis' : 'lanterns'}"><span class="sr">正選號碼</span>${draw.numbers.map(ball).join(' ')} <i aria-hidden="true">+</i> <span class="sr">特別號碼</span>${ball(draw.extraNumber)}</span>`
}
export function payouts(draw) {
  const rows = draw.payoutDetails
  if (!rows.length) return '<p class="notice">本期暫未有派彩資料，仍可核對號碼及獎級。實際派彩請以馬會公布為準。</p>'
  const levels = new Set([1, 2, 3, 4, 5, 6, 7, ...rows.map(p => p.prizeLevel)])
  return `<table><caption class="sr">第 ${draw.drawNumber} 期派彩</caption><thead><tr><th>獎級</th><th>中獎注數</th><th>每注派彩</th></tr></thead>
  <tbody>${Array.from(levels, level => {
    const p = rows.find(row => row.prizeLevel === level)
    const count = !p ? '待公布' : p.winningUnits ? digits(p.winningUnits) : '無人中獎'
    const value = !p ? '待公布' : !p.winningUnits ? '—' : p.dividend ? money(p.dividend) : '待公布'
    return `<tr><th scope="row">${tierName(level)}</th><td>${count}</td><td>${value}</td></tr>`
  }).join('')}</tbody></table>`
}
export function result(draw, latest) {
  return `<div class="headline"><div><h1>${latest ? '最新開獎結果' : '過往開獎結果'}</h1><span class="issue">第 ${draw.drawNumber} 期</span></div>${dateLabel(draw)}</div>
    ${balls(draw)}
    <div class="actions"><a href="results/${slug(draw)}.html">${icon('book')} 開獎詳情 ${icon('right')}</a>
    <button type="button" id="show-payout" aria-expanded="false" aria-controls="payout">${icon('prize')} 查看派彩 ${icon('down')}</button></div>
    <div id="payout" hidden>${payouts(draw)}<p class="small">每注以 HK$10 計算，實際派彩以馬會公布為準。</p></div>`
}
