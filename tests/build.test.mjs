import assert from 'node:assert/strict'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { test } from 'node:test'
import { Script } from 'node:vm'
import { build, stampChanges, textSitemap } from '../scripts/build.mjs'
import { mergeDraws } from '../scripts/snapshot.mjs'
import { sitemap } from '../scripts/pages.mjs'

const origin = 'https://mock-cache.vercel.app'
const read = file => readFile(file, 'utf8')
const source = name => read(new URL('../' + name, import.meta.url))
const issue = draw => draw.drawNumber.replace('/', '-')
const detail = draw => 'results/' + issue(draw) + '.html'
const locations = xml => Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/g), m => m[1])
const embedded = html => JSON.parse(html.match(/<script[^>]* id="archive"[^>]*>([^<]+)<\/script>/)[1])
const noindex = /<meta name="robots" content="noindex,nofollow">/

// Never use the default archive, build folder or a real HTTP transport.
async function fixture(t, rows) {
  const root = await mkdtemp(join(tmpdir(), 'mark6-build-'))
  t.after(async () => {
    assert.equal(dirname(resolve(root)), resolve(tmpdir()))
    assert.match(basename(root), /^mark6-build-[a-zA-Z0-9]{6}$/)
    await rm(root, { recursive: true, force: true, maxRetries: 3 })
  })
  const archive = join(root, 'draws.json')
  const output = join(root, 'public')
  const file = name => read(join(output, name))
  const block = t.mock.method(globalThis, 'fetch', () => assert.fail('Unexpected network request'))
  t.after(() => assert.equal(block.mock.callCount(), 0))
  await writeFile(archive, JSON.stringify(rows))
  const run = options => build({ origin, fetchImpl: block, ...options, archive, output })
  return { root, archive, output, file, run }
}

test('the real archive produces a matching issue index, detail pages, sitemap and local bundle', async t => {
  const raw = JSON.parse(await source('data/draws.json'))
  const rows = mergeDraws([],raw)
  assert.ok(rows.length > 1)
  const { archive, output, file, run } = await fixture(t, raw)
  const before = await read(archive)
  assert.deepEqual(await run(), rows)
  assert.equal(await read(archive), before)
  const home = await file('index.html')
  const history = await file('results/index.html')
  const [base, ...existing] = locations(await source('sitemap.xml'))
  const urls = locations(await file('sitemap.xml'))
  assert.equal(new Set(urls).size, urls.length)
  assert.equal(await file('sitemap.txt'), urls.join('\n') + '\n')
  for (const url of urls) {
    const path = url.slice(base.length)
    const page = await file(path === '' || path.endsWith('/') ? path + 'index.html' : path)
    assert.ok(page.includes('rel="canonical" href="' + url + '"'))
    assert.doesNotMatch(page, /<a\b[^>]*\shref="[^"]*index\.html/)
  }
  assert.deepEqual(urls.sort(), [base, ...existing, base + 'results/', ...rows.map(d => base + detail(d))].sort())
  assert.ok(home.includes(`rel="canonical" href="${base}"`))
  assert.ok(history.includes(`rel="canonical" href="${base}results/"`))
  assert.doesNotMatch(home + history, noindex)
  assert.ok(home.includes(`href="${detail(rows[0])}"`))
  assert.deepEqual(embedded(home), rows)
  assert.deepEqual(Array.from(home.matchAll(/<option value="(\d\d-\d{3})"/g), m => m[1]), rows.map(issue))
  assert.deepEqual(Array.from(history.matchAll(/href="(\d\d-\d{3})\.html"/g), m => m[1]), rows.map(issue))
  assert.deepEqual((await readdir(join(output, 'results'))).sort(),
    ['index.html', ...rows.map(d => issue(d) + '.html')].sort())
  for (const [i, row] of rows.entries()) {
    const html = await file(detail(row))
    assert.doesNotMatch(html, noindex)
    assert.ok(html.includes(`rel="canonical" href="${base}${detail(row)}"`))
    assert.ok(html.includes(`第 ${row.drawNumber} 期`))
    assert.ok(html.includes(`datetime="${row.drawDate}"`))
    assert.ok(html.includes(`href="../#draw-${issue(row)}"`))
    assert.deepEqual(Array.from(html.matchAll(/<b>(\d\d)<\/b>/g), m => m[1]), [...row.numbers, row.extraNumber])
    assert.equal(html.includes('<table>'), row.payoutDetails.length > 0)
    for (const neighbor of [rows[i - 1], rows[i + 1]].filter(Boolean)) {
      assert.ok(html.includes(`href="${issue(neighbor)}.html"`))
    }
  }
  assert.match(home, /src="checker\.js"/)
  const bundle = await file('checker.js')
  assert.match(bundle, /function checkTickets\(/)
  assert.doesNotMatch(bundle, /\b(?:fetch|XMLHttpRequest|sendBeacon|localStorage|sessionStorage)\b/)
  new Script(bundle, { filename: 'checker.js' })
  new Script(await file('filter.js'), { filename: 'filter.js' })
  for (const guide of ['en.html', 'check-numbers.html', 'draw-calendar.html', 'draw-reminders.html']) {
    const html = await file(guide)
    assert.match(html, /href="\.\/#check"/)
    assert.match(html, /href="results\/"/)
  }
  const names = await readdir(output)
  for (const name of ['.github', '.git', '.env', 'data', 'scripts', 'tests', 'checker-core.mjs']) {
    assert.ok(!names.includes(name), name)
  }
})

// Fixed historical *synthetic* fixtures make simulated refreshes independent
// of the machine clock and of whichever draw heads the production archive.
const prior = {
  drawNumber: '23/131', drawDate: '2023-12-30', numbers: ['01','03','05','07','09','11'],
  extraNumber: '13', payoutDetails: []
}
const recent = {
  drawNumber: '24/001', drawDate: '2024-01-02', numbers: ['02','04','06','08','10','12'],
  extraNumber: '14', payoutDetails: []
}

test('previews mark each generated page noindex and refuse even mocked refreshes', async t => {
  const rows = [recent, prior]
  const { run, file, archive } = await fixture(t, rows)
  await run({ preview: true })
  for (const name of ['index.html', 'results/index.html', 'privacy-policy.html','support.html',
    'check-numbers.html','draw-reminders.html','draw-calendar.html','en.html', ...rows.map(detail)]) {
    assert.match(await file(name), noindex)
  }
  assert.ok((await file(detail(recent))).includes('href="../index.html#draw-24-001"'))
  assert.ok((await file('en.html')).includes('href="results/index.html"'))
  await assert.rejects(run({ preview: true, refresh: true }), /Preview/)
  assert.deepEqual(JSON.parse(await read(archive)), rows)
})

test('only the configured public Google marker is produced, outside the sitemap', async t => {
  const {run,file} = await fixture(t,[prior])
  const verification = 'google0123456789abcdef.html'
  await assert.rejects(run({verification:'../'+verification}),/Invalid verification/)
  await run({preview:true,verification})
  await assert.rejects(file(verification),{code:'ENOENT'})
  await run({verification})
  assert.equal(await file(verification),'google-site-verification: '+verification)
  assert.ok(!(await file('sitemap.xml')).includes(verification))
  assert.ok(!(await file('sitemap.txt')).includes(verification))
})

test('sitemap publication rejects missing, duplicate or off-site entries', async () => {
  const [home] = locations(await source('sitemap.xml'))
  const entry = '<url><loc>'+home+'</loc></url>'
  assert.throws(() => textSitemap(entry, ['index.html','results/index.html']), /Missing/)
  assert.throws(() => textSitemap(entry+entry,['index.html']), /duplicate/)
  assert.throws(() => textSitemap(entry.replace(home,'https://other.test/'),['index.html']), /Unexpected/)
})

test('a future archive cannot replace the site', async t => {
  const { run } = await fixture(t,[{...recent,drawDate:'2099-01-02',drawNumber:'99/001'}])
  await assert.rejects(run(),/Future draw in archive/)
})

test('refresh adds a new issue and later dividends without replacing history or duplicating URLs', async t => {
  const { run, archive, file } = await fixture(t, [prior])
  await run()
  assert.deepEqual(embedded(await file('index.html')), [prior])
  const paid = { ...recent, payoutDetails: [{ prizeLevel: 2, winningUnits: 3.5, dividend: 123450 }] }
  let calls = 0
  const refresh = data => run({ refresh: true, fetchImpl: async (url, options) => {
    calls++
    assert.equal(url, origin + '/api/site-snapshot')
    assert.equal(options.method, 'GET')
    return Response.json({ success: true, data })
  } })
  for (const [incoming, latest] of [
    [[prior, { ...recent, ignored: '<invalid-field>' }], recent],
    [[paid], paid],
    [[prior, recent], paid]
  ]) {
    const expected = [latest, prior]
    assert.deepEqual(await refresh(incoming), expected)
    assert.deepEqual(mergeDraws([],JSON.parse(await read(archive))), expected)
    const home = await file('index.html')
    assert.deepEqual(embedded(home), expected)
    assert.doesNotMatch(home, /invalid-field/)
    assert.ok((await file(detail(prior))).includes(`href="${issue(latest)}.html"`))
    const page = await file(detail(latest))
    if (latest.payoutDetails.length) {
      assert.match(page, /<td>3\.5<\/td><td>HK\$123,450<\/td>/)
      assert.match(home, /HK\$123,450/)
    } else {
      assert.doesNotMatch(page, /<table>/)
    }
    const urls = locations(await file('sitemap.xml'))
    assert.equal(await file('sitemap.txt'), urls.join('\n') + '\n')
    for (const draw of expected) assert.equal(urls.filter(url => url.endsWith('/' + detail(draw))).length, 1)
  }
  assert.equal(calls, 3)
})

test('lastmod follows new results and later payouts without advancing on cache hits', async () => {
  const t1 = '2024-01-02T13:47:00.000Z', t2 = '2024-01-02T14:20:00.000Z'
  const added = stampChanges([prior],[recent,prior],t1)
  const rows = [{...recent,payoutDetails:[{prizeLevel:1,winningUnits:1,dividend:8000000}]},prior]
  const saved = stampChanges(added,rows,t2)
  assert.deepEqual(stampChanges(saved,rows,'2024-01-03T12:00:00.000Z'),saved)
  const xml = sitemap(saved,await source('sitemap.xml'))
  assert.equal(xml.split(t1).length-1,1)
  assert.equal(xml.split(t2).length-1,2)
  assert.ok(xml.includes('24-001.html</loc><lastmod>'+t2))
  assert.ok(xml.includes('23-131.html</loc></url>'))
  assert.throws(()=>stampChanges([{...recent,updatedAt:'<invalid/>'}],[recent],t2),/timestamp/)
})

test('bad snapshots leave the previous site and saved archive byte-for-byte intact', async t => {
  const { root, run } = await fixture(t, [prior])
  await run()
  const entries = async () => (await readdir(root, { recursive: true, withFileTypes: true }))
    .filter(entry => entry.isFile()).map(entry => join(entry.parentPath, entry.name)).sort()
  const files = await entries()
  const saved = new Map()
  for (const path of files) saved.set(path, await readFile(path))
  for (const [response, error] of [
    [new Response(null, { status: 503 }), /Invalid snapshot response/],
    [new Response('{', { headers: { 'content-type': 'application/json' } }), /Malformed snapshot/],
    [Response.json({ success: true, data: [] }), /Unavailable snapshot/],
    [Response.json({ success: true, data: [recent, { ...prior, extraNumber: '15' }] }), /Conflicting results/]
  ]) {
    await assert.rejects(run({ refresh: true, fetchImpl: async () => response }), error)
    assert.deepEqual(await entries(), files)
    for (const [path, expected] of saved) assert.ok((await readFile(path)).equals(expected), basename(path))
  }
})
