import { readFile, writeFile, mkdir, copyFile, rename } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { fetchSnapshot, mergeDraws } from './snapshot.mjs'
import { base, homePage, historyPage, drawPage, sitemap } from './pages.mjs'
import { slug } from './display.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const read = name => readFile(join(root, name), 'utf8')
const assets = ['site.css','draws.css','mark6-icon.png','mark6-harbour.png','draw-calendar.png',
  'art/harbor.jpg','art/red.png','art/green.png','art/blue.png',
  'en-01.png','en-04.png','en-05.png','zh-01.png','zh-04.png','zh-05.png',
  'privacy-policy.html','support.html','ios/1.0.20-10/demo.mp4','ios/1.0.20-10/overview.pdf']
const guides = ['check-numbers.html','draw-calendar.html','draw-reminders.html','en.html']

export function render(draws, index, xml, preview, stored = draws) {
  if (!draws.length) throw new Error('Empty archive')
  const files = new Map([
    ['index.html',homePage(draws,index,preview)],
    ['results/index.html',historyPage(draws,preview)],
    ['sitemap.xml',sitemap(stored,xml)]
  ])
  draws.forEach((d,i) => files.set('results/'+slug(d)+'.html',drawPage(draws,i,preview)))
  return files
}

// Same public URLs in both formats. Fail before publishing if the XML and
// the actual static pages diverge. Verification files are not content pages.
export function textSitemap(xml, paths) {
  const pages = new Set(paths.map(path => base + path.replace(/(^|\/)index\.html$/, '$1')))
  const links = Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/g), match => match[1])
  for (const url of links) {
    if (!pages.delete(url)) throw new Error('Unexpected or duplicate sitemap URL')
  }
  if (!links.length || pages.size) throw new Error('Missing sitemap URL')
  return links.join('\n') + '\n'
}

// Keep explicit filenames for file:// previews. On Pages link directly
// to the canonical directory while preserving the checker fragment.
function directoryLinks(html) {
  return html.replace(/(<a\b[^>]*?\shref=")((?:\.\.\/)?(?:results\/)?)index\.html(?=["#])/g,
    (_, start, folder) => start + (folder || './'))
}

export function serialize(draws) {
  return '[\n'+draws.map(d => JSON.stringify(d)).join(',\n')+'\n]\n'
}

// Only local build times are trusted. A new dividend changes that draw and
// the checker, not every URL. Unknown dates on the original seed stay absent.
export function stampChanges(previous, draws, now) {
  const before = new Map(mergeDraws([],previous).map(row => [row.drawNumber,row]))
  const metadata = new Map(previous.map(row => [row.drawNumber,row]))
  return draws.map(draw => {
    const old = before.get(draw.drawNumber)
    const saved = metadata.get(draw.drawNumber)
    const added = !old ? now : saved.addedAt
    const updated = JSON.stringify(old) === JSON.stringify(draw) ? saved.updatedAt : now
    for (const instant of [added,updated]) {
      if (instant !== undefined && (typeof instant !== 'string' || !(instant <= now) ||
          !Number.isFinite(Date.parse(instant)) || new Date(instant).toISOString() !== instant)) {
        throw new Error('Invalid archive timestamp')
      }
    }
    return {...draw, ...(added && {addedAt:added}), ...(updated && {updatedAt:updated})}
  })
}

// A classic JS bundle also works for a double-clicked, completely offline preview.
async function bundle() {
  const parts = await Promise.all(['checker-core.mjs','scripts/display.mjs','scripts/checker.js'].map(read))
  return "(() => {\n'use strict'\n" + parts.map(s => s.replace(/^export (?=function |const )/gm,'')).join('\n') + '\n})()\n'
}

export async function build({ preview = false, refresh = false, origin, fetchImpl, output = join(root, '_site'),
  archive = join(root, 'data/draws.json'), verification = '' } = {}) {
  if (refresh && preview) throw new Error('Preview never reads the network')
  if (verification && !/^google[a-f0-9]{16}\.html$/.test(verification)) throw new Error('Invalid verification filename')
  const previous = JSON.parse(await readFile(archive,'utf8'))
  const draws = mergeDraws(previous, refresh ? await fetchSnapshot(origin,fetchImpl) : [])
  const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0,10)
  if (draws.length && draws[0].drawDate > today) throw new Error('Future draw in archive')
  const stored = stampChanges(previous,draws,new Date().toISOString())
  const files = render(draws, await read('index.html'), await read('sitemap.xml'), preview,stored)
  files.set('checker.js',await bundle())
  files.set('filter.js',await read('scripts/filter.js'))
  for (const name of guides) {
    const english = name === 'en.html'
    const nav = english ? '<nav aria-label="Main navigation">' : '<nav aria-label="使用教學">'
    const links = english
      ? '<a href="index.html#check">Free checker (中文)</a> <a href="results/index.html">Draw history (中文)</a>'
      : '<a href="index.html#check">網上免費對獎</a> <a href="results/index.html">歷史紀錄</a>'
    const html = await read(name)
    if (!html.includes(nav)) throw new Error('Missing navigation in ' + name)
    files.set(name,html.replace(nav, nav + '\n        ' + links))
  }

  const pages = [...files.keys(), ...assets].filter(name => name.endsWith('.html'))
  files.set('sitemap.txt', textSitemap(files.get('sitemap.xml'), pages))
  // Google requires this public marker at the URL prefix for ongoing verification.
  if (!preview && verification) files.set(verification, 'google-site-verification: '+verification)

  // The Pages artifact is assembled only from the whitelist. No checkout,
  // workflow, source tree, env file, test fixture or editor file is copied.
  for (const folder of ['results','art','ios/1.0.20-10']) await mkdir(join(output,folder), {recursive:true})
  for (const asset of assets) {
    if (asset.endsWith('.html')) files.set(asset,await read(asset))
    else await copyFile(join(root,asset),join(output,asset))
  }
  if (preview) {
    for (const [name,text] of files) {
      if (name.endsWith('.html') && !text.includes('noindex')) {
        files.set(name,text.replace(/<meta charset="utf-8">/i, '$&\n  <meta name="robots" content="noindex,nofollow">'))
      }
    }
  }
  for (const [name, text] of files) {
    const content = !preview && name.endsWith('.html') ? directoryLinks(text) : text
    await writeFile(join(output,name), content)
  }
  if (refresh) {
    await writeFile(archive+'.tmp', serialize(stored))
    await rename(archive+'.tmp',archive)
  }
  return draws
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  if (args.length > 1 || args.some(s => !['--refresh','--preview'].includes(s))) throw new Error('Choose --preview or --refresh')
  const draws = await build({preview:args.includes('--preview'), refresh:args.includes('--refresh'),
    origin:process.env.SITE_CACHE_ORIGIN, verification:process.env.GOOGLE_SITE_FILE})
  console.log('Static site built in _site with',draws.length,'draws through',draws[0].drawNumber)
}
