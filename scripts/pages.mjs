import { colour, pad, slug, icon, dateLabel, balls, payouts, result } from './display.mjs'

export const base = 'https://ahohty41.github.io/mark6-phone-app/'
const play = 'https://play.google.com/store/apps/details?id=com.ahohty.marksixluckydraw&amp;hl=zh_HK&amp;gl=HK'
const page = draw => 'results/' + slug(draw) + '.html'
const seo = (name, url) => ({'@type':'ListItem', name, item:base + url})

function layout({ title, description, path, body, preview, appSchema }) {
  const home = !path
  const root = home ? '' : '../'
  const trail = [seo('香港六合彩', ''), seo('歷史開獎紀錄', 'results/')]
  if (path && path !== 'results/') trail.push(seo(title, path))
  const schema = home ? [
    {'@type':'WebSite', name:'香港六合彩', url:base, inLanguage:'zh-HK'},
    {...appSchema, description:'香港六合彩 Android App 提供廣東話讀號、號碼簿、自動對獎及攪珠提醒。'}
  ] : [{'@type':'BreadcrumbList', itemListElement:trail.map((x,i) => ({...x, position:i+1}))}]
  return `<!doctype html>
<html lang="zh-HK">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#fbfaf5">
  <meta name="referrer" content="no-referrer">
  ${preview ? '<meta name="robots" content="noindex,nofollow">' : ''}
  <title>${title}</title>
  <meta name="description" content="${description}">
  <link rel="canonical" href="${base}${path}">
  ${home ? `<link rel="alternate" hreflang="zh-HK" href="${base}">
  <link rel="alternate" hreflang="en" href="${base}en.html">
  <link rel="alternate" hreflang="x-default" href="${base}">` : ''}
  <meta property="og:type" content="website">
  <meta property="og:locale" content="zh_HK">
  <meta property="og:site_name" content="香港六合彩">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="${description}">
  <meta property="og:url" content="${base}${path}">
  <meta property="og:image" content="${base}art/harbor.jpg">
  <meta property="og:image:alt" content="維港與生肖水彩畫上的香港六合彩字樣">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="icon" href="${root}mark6-icon.png">
  <link rel="apple-touch-icon" href="${root}mark6-icon.png">
  <link rel="stylesheet" href="${root}site.css">
  <link rel="stylesheet" href="${root}draws.css">
  <script type="application/ld+json">${JSON.stringify({'@context':'https://schema.org','@graph':schema}).replaceAll('<','\\u003c')}</script>
  ${home ? '<script defer src="checker.js"></script>' : path === 'results/' ? '<script defer src="../filter.js"></script>' : ''}
</head>
<body>
  <header><div class="wrap top">
    <a class="brand" href="${root}index.html"><img src="${root}mark6-icon.png" width="512" height="512" alt="">香港六合彩${preview ? '<small>本機預覽</small>' : ''}</a>
    <nav aria-label="主選單">
      <a href="${root}index.html"${home ? ' aria-current="page"' : ''}>開獎結果</a>
      <a href="${home ? '' : '../index.html'}#check">免費對獎</a>
      <a href="${root}results/index.html"${!home ? ' aria-current="location"' : ''}>歷史紀錄</a>
      <a href="${home ? '' : '../index.html'}#guides">使用教學</a>
    </nav>
    <div class="tools"><a href="${root}en.html" lang="en" hreflang="en">English</a><a class="download" href="${play}">${icon('play')}下載 App</a></div>
  </div></header>
  <main>${body}</main>
  <footer><div class="wrap">
    <p>只供年滿 18 歲人士參考。本站與香港賽馬會無關，不提供投注、代購或兌獎服務。開獎資料可能延遲，結果及派彩以<a href="https://bet.hkjc.com/ch/marksix/home" rel="external">香港賽馬會公布</a>為準。</p>
    <p>25/072 至 26/137 期歷史號碼由<a href="https://cyq369.top/">彩友圈</a>提供（<a href="https://github.com/marksixdata/marksix-draws-dataset">原始資料</a>，<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>），已節選香港紀錄、整理日期及排序。其他結果及派彩來自 App 的公開開獎資料。</p>
    <nav aria-label="私隱及支援"><a href="${root}privacy-policy.html">私隱政策</a><a href="${root}privacy-policy.html#contact">聯絡支援</a><a href="${root}support.html">iOS 使用支援</a><a href="${root}sitemap.xml">Sitemap</a></nav>
  </div></footer>
</body></html>
`
}

function row(d, prefix) {
  return `<a class="entry" href="${prefix}${slug(d)}.html"><span>第 ${d.drawNumber} 期</span>${dateLabel(d)}${balls(d,true)}${icon('right')}</a>`
}

function checker(draws) {
  return `<section id="check" class="card checker" aria-labelledby="check-title">
    <div class="headline"><h2 id="check-title">${icon('ticket')}免費對獎</h2>
      <label class="select"><span class="sr">核對期數</span><select id="draw">${draws.map(d => `<option value="${slug(d)}">第 ${d.drawNumber} 期</option>`).join('')}</select>${icon('down')}</label>
    </div>
    <noscript>請啟用 JavaScript 使用本機對獎工具。開獎結果及派彩可直接在「開獎詳情」查看。</noscript>
    <div id="editor">
      <div class="segments" role="group" aria-label="對獎方式">${['單式','複式','膽拖','批量輸入'].map((name,i) => `<button type="button" aria-pressed="${!i}" data-mode="${i}">${name}</button>`).join('')}</div>
      <div id="bank" hidden><button aria-pressed="true" type="button">選膽碼</button><button aria-pressed="false" type="button">選拖碼</button></div>
      <div class="pick-info"><span id="picked" aria-live="polite">請選 6 個號碼</span><button type="button" id="clear">${icon('reset')}清除</button></div>
      <div id="grid" role="group" aria-label="選擇號碼">${Array.from({length:49},(_,i)=>`<button type="button" class="${colour(i+1)}" aria-pressed="false">${pad(i+1)}</button>`).join('')}</div>
      <div id="batch" hidden><textarea rows="8" id="tickets" aria-label="每行一組號碼" placeholder="01 02 03 04 05 06&#10;07 08 + 09 10 11 12 13" spellcheck="false" autocomplete="off" autocorrect="off" maxlength="24000"></textarea><p>每行一組，最多 100 組。號碼用空格或逗號分隔，膽碼與拖碼用「+」分開。重複組合只計一次。</p></div>
      <p id="error" role="alert"></p>
      <button type="button" class="primary" id="submit">${icon('check')}立即對獎</button>
    </div>
    <div id="answer" hidden tabindex="-1"><div id="summary"></div><button type="button" class="primary" id="edit">修改號碼</button></div>
    <p class="local">${icon('lock')}號碼只喺你嘅裝置核對，唔會上傳或儲存</p>
  </section>`
}

export function homePage(draws, original, preview) {
  const latest = draws[0]
  const guideStart = original.indexOf('<section class="wrap" id="guides"')
  const end = original.indexOf('</main>', guideStart)
  if (guideStart < 0 || end < 0) throw new Error('Missing App guides')
  const guides = original.slice(guideStart, end)
  const appSchema = JSON.parse(original.match(/<script type="application\/ld\+json">([\s\S]+?)<\/script>/)[1])
  const body = `<div class="wrap dashboard">
    <div class="left">
      <section class="card latest">
        <img src="art/harbor.jpg" width="1280" height="533" fetchpriority="high" alt="香港六合彩，維港日出與龍、虎、兔">
        <div id="result" aria-live="polite">${result(latest,true)}</div>
      </section>
      <section class="card recent">
        <div class="headline"><h2>${icon('history')}近期開獎</h2><a href="results/index.html">全部紀錄 ${icon('arrow')}</a></div>
        ${draws.slice(1,4).map(d => row(d,'results/')).join('')}
      </section>
    </div>
    ${checker(draws)}
  </div>
  <p class="wrap caveat">以上為非官方資料，更新可能延遲。請核對期數，開獎結果及派彩以香港賽馬會公布為準。</p>
  <script type="application/json" id="archive">${JSON.stringify(draws).replaceAll('<','\\u003c')}</script>
  <div class="wrap app-note"><div><strong>想每期自動對獎？</strong>用 Android App 儲存號碼、設定攪珠提醒，仲可以聽廣東話讀號。</div><a href="${play}">到 Google Play 免費下載 ${icon('arrow')}</a></div>
  ${guides}`
  return layout({path:'', title:'香港六合彩｜開獎結果、派彩及免費網上對獎', preview, body, appSchema,
    description:`查香港六合彩第 ${latest.drawNumber} 期（${latest.drawDate}）開獎結果及歷史派彩。免費網上核對單式、複式及膽拖，一次最多 100 組號碼，毋須登入或下載。`})
}

export function historyPage(draws,preview) {
  return layout({path:'results/', title:'香港六合彩歷史開獎紀錄｜按期數及日期查號碼、派彩', preview,
    description:`翻查香港六合彩第 ${draws.at(-1).drawNumber} 至 ${draws[0].drawNumber} 期攪珠紀錄，按日期或期數篩選，查看六個正選號碼、特別號碼及各期已有派彩。`,
    body:`<div class="wrap narrow"><p class="crumb"><a href="../index.html">香港六合彩</a> ／ 歷史紀錄</p>
    <section class="card history"><div class="headline"><h1>歷史開獎紀錄</h1><span id="count" aria-live="polite">共 ${draws.length} 期</span></div>
      <input type="search" id="search" aria-label="按期數或日期搜尋" placeholder="搜尋期數或日期，如 27/001">
      <p id="empty" hidden>搵唔到相符嘅期數。試下輸入年份同月份。</p>
      ${draws.map(d => row(d,'')).join('\n')}
    </section></div>`})
}

export function drawPage(draws,index,preview) {
  const d = draws[index]
  const link = (other, label) => other ? `<a href="${slug(other)}.html">${label} ${other.drawNumber}</a>` : '<span></span>'
  const hasTable = d.payoutDetails.length > 0
  return layout({path:page(d), title:`香港六合彩第 ${d.drawNumber} 期開獎結果${hasTable ? '及派彩' : ''}｜${d.drawDate}`, preview,
    description:`${d.drawDate} 香港六合彩第 ${d.drawNumber} 期正選號碼 ${d.numbers.join('、')}，特別號碼 ${d.extraNumber}。${hasTable ? '查看中獎注數、每注派彩及免費對獎。' : '免費核對當期單式、複式及膽拖號碼。'}`,
    body:`<div class="wrap narrow"><p class="crumb"><a href="../index.html">香港六合彩</a> ／ <a href="index.html">歷史紀錄</a> ／ 第 ${d.drawNumber} 期</p>
    <article class="card detail">
      <div class="headline"><h1>第 ${d.drawNumber} 期開獎結果</h1>${dateLabel(d)}</div>
      ${balls(d)}
      <a class="primary" href="../index.html#draw-${slug(d)}">${icon('ticket')} 核對第 ${d.drawNumber} 期號碼</a>
      <div class="headline"><h2>${icon('prize')}各獎級派彩</h2><span class="issue">每注 HK$10</span></div>
      ${payouts(d)}
      <nav aria-label="切換期數">${link(draws[index+1],'‹ 上一期')}<a href="index.html">全部紀錄</a>${link(draws[index-1],'下一期')} </nav>
    </article></div>`})
}

export function sitemap(draws,original) {
  if (!original.includes('</urlset>')) throw new Error('Invalid base sitemap')
  const tag = instant => instant ? `<lastmod>${instant}</lastmod>` : ''
  const latest = key => draws.map(d => d[key]).filter(Boolean).sort().at(-1)
  const home = `<loc>${base}</loc>`
  const url = (path, at) => `  <url><loc>${base}${path}</loc>${tag(at)}</url>`
  const urls = [url('results/',latest('addedAt')), ...draws.map(d => url(page(d),d.updatedAt))]
  return original.replace(home,home+tag(latest('updatedAt'))).replace('</urlset>',urls.join('\n') + '\n</urlset>')
}
