import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'

const prefix = '/mark6-phone-app/'
const types = {html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',xml:'application/xml',txt:'text/plain; charset=utf-8',jpg:'image/jpeg',png:'image/png'}
const site = new URL('../_site/',import.meta.url)
const server = createServer(async (req,res) => {
  const path = req.url.split('?')[0]
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405).end()
  if (path === '/') return res.writeHead(302,{Location:prefix}).end()
  if (!path.startsWith(prefix)) return res.writeHead(404).end()
  const file = path.slice(prefix.length) + (path.endsWith('/')?'index.html':'')
  const match = /^(?:results\/|art\/)?[\w-]+\.(html|css|png|jpg|js|xml|txt)$/.exec(file)
  if (!match) return res.writeHead(404).end()
  try {
    const data = await readFile(new URL(file,site))
    res.writeHead(200,{'Content-Type':types[match[1]],'Cache-Control':'no-store','X-Robots-Tag':'noindex',
      'Content-Security-Policy':"default-src 'none'; style-src 'self' 'unsafe-inline'; img-src 'self'; script-src 'self'; connect-src 'none'; frame-ancestors 'self'; form-action 'none'; base-uri 'none'"})
    res.end(data)
  } catch {res.writeHead(404).end()}
})
server.listen(4176,'127.0.0.1',()=>console.log('http://127.0.0.1:4176'+prefix))
