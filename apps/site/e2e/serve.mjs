// Serve il sito generato come un hosting statico.
import { createReadStream, existsSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../.output/public', import.meta.url))
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.xml': 'application/xml', '.txt': 'text/plain' }
const isFile = path => path.startsWith(root) && existsSync(path) && statSync(path).isFile()
createServer((req, res) => {
  const path = join(root, normalize(new URL(req.url, 'http://localhost').pathname))
  const file = [path, join(path, 'index.html')].find(isFile)
  res.writeHead(file ? 200 : 404, { 'content-type': types[extname(file ?? '.html')] ?? 'application/octet-stream' })
  createReadStream(file ?? join(root, '404.html')).pipe(res)
}).listen(Number(process.env.PORT ?? 3300))
