import { createReadStream, readdirSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, sep } from 'node:path'

const ROOT = join(import.meta.dirname, 'dist')
const ASSETS = join(ROOT, 'assets') + sep
const PORT = process.env.PORT ?? 8080

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
}

// Se arma una sola vez al arrancar: la URL solo se busca en este mapa y nunca se
// usa para construir una ruta de disco (CWE-73).
const FILES = new Map(
  readdirSync(ROOT, { recursive: true })
    .map((name) => [`/${name.split(sep).join('/')}`, join(ROOT, name)])
    .filter(([, file]) => statSync(file).isFile()),
)
const INDEX = FILES.get('/index.html')
if (!INDEX) throw new Error('dist/index.html is missing: run the build first')

/** null si la URL está mal codificada o intenta salir de dist. */
const parsePath = (url) => {
  try {
    const path = decodeURIComponent(url.split('?')[0])
    if (path.includes('\\') || path.includes('\0') || path.split('/').includes('..')) return null
    return path
  } catch {
    // decodeURIComponent lanza con un "%" suelto; sin el catch se cae el proceso.
    return null
  }
}

const sendError = (res, status) => {
  res.writeHead(status, { 'Cache-Control': 'no-store' }).end()
}

createServer((req, res) => {
  const path = parsePath(req.url ?? '/')
  if (path === null) return sendError(res, 400)

  // Un asset que no existe es 404; cualquier otra ruta la resuelve la SPA.
  const file = FILES.get(path) ?? (path.startsWith('/assets/') ? undefined : INDEX)
  if (!file) return sendError(res, 404)

  res.writeHead(200, {
    'Content-Type': MIME[extname(file)] ?? 'application/octet-stream',
    'Cache-Control': file.startsWith(ASSETS)
      ? 'public, max-age=31536000, immutable'
      : 'no-cache',
  })
  createReadStream(file).on('error', () => res.destroy()).pipe(res)
}).listen(PORT)
