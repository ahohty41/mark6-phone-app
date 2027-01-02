// Bundled as a classic local script with the pure calculator and display helpers.
const byId = id => document.getElementById(id)
const draws = JSON.parse(byId('archive').textContent)
const select = byId('draw')
const grid = byId('grid')
const tickets = byId('tickets')
const bank = byId('bank')
const answer = byId('answer')
const editor = byId('editor')
const error = byId('error')
const modes = [...document.querySelectorAll('[data-mode]')]
const groups = [new Set(), new Set(), new Set()]
const bankers = new Set()
let mode = 0
let pickingBank = true

function resetOutput() {
  error.textContent = ''
  answer.hidden = true
  byId('summary').replaceChildren()
  editor.hidden = false
}
function drawChanged() {
  byId('result').innerHTML = result(draws[select.selectedIndex], select.selectedIndex === 0)
  resetOutput()
}
select.addEventListener('change', drawChanged)
byId('result').addEventListener('click', event => {
  const button = event.target.closest('#show-payout')
  if (!button) return
  const panel = byId('payout')
  panel.hidden = !panel.hidden
  button.setAttribute('aria-expanded', String(!panel.hidden))
  button.innerHTML = icon('prize') + (panel.hidden ? ' 查看派彩 ' : ' 收起派彩 ') + icon('down')
})
function deepLink() {
  const target = location.hash.match(/^#draw-(\d\d-\d{3})$/)
  if (!target) return
  const index = draws.findIndex(d => slug(d) === target[1])
  if (index < 0) {
    resetOutput()
    error.textContent = '未有指定期數，請重新選擇核對期數。'
  } else {
    select.selectedIndex = index
    drawChanged()
  }
  byId('check').scrollIntoView({ block:'start' })
}
window.addEventListener('hashchange', deepLink)
deepLink()
// Browsers can restore a previous select value on navigation.
window.addEventListener('pageshow', event => {
  if (!event.persisted && select.selectedIndex !== 0) drawChanged()
})

function renderPick() {
  resetOutput()
  const batch = mode === 3
  const chosen = groups[mode]
  const fixed = mode === 2
  modes.forEach((button,i) => button.setAttribute('aria-pressed',String(mode === i)))
  bank.hidden = !fixed
  grid.hidden = batch
  byId('batch').hidden = !batch
  if (batch) {
    byId('picked').textContent = '每行輸入一組號碼'
    return
  }
  bank.children[0].setAttribute('aria-pressed',String(pickingBank))
  bank.children[1].setAttribute('aria-pressed',String(!pickingBank))
  byId('picked').textContent = fixed
    ? `膽 ${bankers.size} 個 · 拖 ${chosen.size} 個（共最少 7 個）`
    : `已選 ${chosen.size} 個 · ${mode === 0 ? '請選 6 個號碼' : '最少選 7 個號碼'}`
  Array.from(grid.children).forEach((btn,idx) => {
    const n = idx + 1
    const isBank = fixed && bankers.has(n)
    const selected = chosen.has(n) || isBank
    btn.classList.toggle('fixed', isBank)
    btn.setAttribute('aria-pressed', String(selected))
    btn.setAttribute('aria-label', pad(n) + (fixed && selected ? isBank ? ' 膽碼' : ' 拖碼' : ''))
  })
}
modes.forEach((button,i) => button.addEventListener('click', () => {
  mode = i
  renderPick()
}))
bank.addEventListener('click', e => {
  if (e.target.tagName !== 'BUTTON') return
  pickingBank = e.target === bank.children[0]
  renderPick()
})
grid.addEventListener('click', e => {
  const btn = e.target.closest('button')
  if (!btn) return
  const n = Number(btn.textContent)
  const chosen = groups[mode]
  const fixed = mode === 2 && pickingBank
  const group = fixed ? bankers : chosen
  if (group.has(n)) group.delete(n)
  else {
    if (mode === 0 && group.size === 6) {
      error.textContent = '單式只選 6 個號碼。請先取消一個號碼，或切換到複式。'
      return
    }
    if (fixed && group.size === 5) {
      error.textContent = '最多選 5 個膽碼，請切換到「選拖碼」。'
      return
    }
    if (mode === 2) (fixed ? chosen : bankers).delete(n)
    group.add(n)
  }
  renderPick()
})
byId('clear').addEventListener('click', () => {
  if (mode === 3) tickets.value = ''
  else groups[mode].clear()
  if (mode === 2) {
    bankers.clear()
    pickingBank = true
  }
  renderPick()
})
tickets.addEventListener('input', () => { error.textContent = '' })
function ordered(set) {
  return [...set].sort((a,b) => a-b).map(pad).join(' ')
}
function rowSummary(row) {
  const chosen = (row.bankers.length ? ordered(row.bankers)+' + ' : '') + ordered(row.legs)
  const hits = row.hits.length ? ordered(row.hits) : '無'
  const bonus = row.extra !== 'none' ? ' · 特別號碼 ' + draws[select.selectedIndex].extraNumber : ''
  const prize = row.prizes.map(p => tierName(p.tier) + ' × ' + digits(p.count)).join('、')
  return `<li><b>${row.line}. ${chosen}</b><br>相符正選　${hits}${bonus}<br><strong>${prize || '未中獎'}${prize ? ' · '+money(row.total) : ''}</strong></li>`
}
byId('submit').addEventListener('click', () => {
  const draw = draws[select.selectedIndex]
  if (mode === 0 && groups[0].size !== 6) {
    error.textContent = '單式請選齊 6 個號碼。'
    return
  }
  if (mode === 1 && groups[1].size < 7) {
    error.textContent = '複式請最少選 7 個號碼。'
    return
  }
  if (mode === 2 && (!bankers.size || !groups[2].size || bankers.size + groups[2].size < 7)) {
    error.textContent = '請揀 1 至 5 個膽碼，再按「選拖碼」揀拖碼，合共最少 7 個號碼。'
    return
  }
  const text = mode === 3 ? tickets.value : (mode === 2 ? ordered(bankers) + ' + ' : '') + ordered(groups[mode])
  const report = checkTickets(text, draw)
  if (!report.ok) {
    error.textContent = report.errors.slice(0,3).join('\n') + (report.errors.length > 3 ? '\n請修正後再核對。' : '')
    return
  }
  const { summary, results, duplicates } = report
  const matches = summary.prizes.map(p => `<div><span>${tierName(p.tier)} × ${digits(p.count)} 注</span><b>${money(p.amount)}</b></div>`).join('')
  byId('summary').innerHTML = `<div class="verdict">
    第 ${draw.drawNumber} 期 · ${dateLabel(draw)}
    <h3>${summary.winningLines ? '中獎 ' + digits(summary.winningLines) + ' 注' : '今期未中獎'}</h3>
    ${results.length} 組，共 ${digits(summary.lines)} 注${duplicates ? '，略過 ' + duplicates + ' 組重複號碼' : ''}
    ${matches}<div><span>試算派彩</span><b>${money(summary.total)}</b></div></div>
    <p>按每注 HK$10 試算，${summary.total === null ? '部分派彩未有資料，' : ''}以馬會公布為準。</p>
    <ol>${results.map(rowSummary).join('')}</ol>`
  editor.hidden = true
  answer.hidden = false
  answer.focus({preventScroll:true})
  byId('check').scrollIntoView({block:'nearest'})
})
byId('edit').addEventListener('click', () => {
  resetOutput()
  modes[mode].focus({preventScroll:true})
  byId('check').scrollIntoView({block:'nearest'})
})
renderPick()
