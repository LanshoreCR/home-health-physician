import { afterAll, beforeAll, expect, test } from 'bun:test'
import { spawn } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { connect, createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const SECRET = 'outside-dist'
let dir, port, server

const freePort = () =>
  new Promise((resolve) => {
    const probe = createServer().listen(0, '127.0.0.1', () => {
      const { port: free } = probe.address()
      probe.close(() => resolve(free))
    })
  })

// Socket crudo: fetch normaliza los ".." antes de mandarlos y el ataque no llegaría.
const get = (path) =>
  new Promise((resolve, reject) => {
    let raw = ''
    const socket = connect(port, '127.0.0.1', () =>
      socket.write(`GET ${path} HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n`),
    )
    socket.on('data', (chunk) => (raw += chunk))
    socket.on('error', reject)
    socket.on('close', () => resolve({ status: Number(raw.split(' ')[1]), raw }))
  })

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'physician-server-'))
  mkdirSync(join(dir, 'dist', 'assets'), { recursive: true })
  copyFileSync(join(import.meta.dirname, '..', 'server.js'), join(dir, 'server.js'))
  writeFileSync(join(dir, 'package.json'), `{"type":"module","name":"${SECRET}"}`)
  writeFileSync(join(dir, 'dist', 'index.html'), 'spa-index')
  writeFileSync(join(dir, 'dist', 'assets', 'app.js'), 'app-code')

  port = await freePort()
  // SERVER_RUNTIME permite correrlo con node, que es lo que usa Azure.
  server = spawn(process.env.SERVER_RUNTIME ?? process.execPath, ['server.js'], {
    cwd: dir,
    env: { ...process.env, PORT: String(port) },
    stdio: 'ignore',
  })
  for (let i = 0; i < 50; i++) {
    if (await get('/').then(() => true, () => false)) return
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error('server did not start')
}, 15_000)

afterAll(async () => {
  if (server && server.exitCode === null) {
    const exited = new Promise((resolve) => server.once('exit', resolve))
    server.kill()
    await exited
  }
  rmSync(dir, { recursive: true, force: true })
})

test.each([
  '/../../etc/hosts',
  '/../package.json',
  '/%2e%2e/%2e%2e/etc/hosts',
  '/%2e%2e/package.json',
  '/..%2fpackage.json',
  '/..%5cpackage.json',
  '/..%5c..%5cwindows/win.ini',
  '/assets/../../package.json',
  '/%00',
])('rejects %s without file contents', async (path) => {
  const { status, raw } = await get(path)
  expect(status).toBe(400)
  expect(raw).not.toContain(SECRET)
})

test('a malformed URL gets a 400 and does not take the server down', async () => {
  expect((await get('/%')).status).toBe(400)
  expect((await get('/')).status).toBe(200)
})

test('serves assets as immutable', async () => {
  const { status, raw } = await get('/assets/app.js?v=1')
  expect(status).toBe(200)
  expect(raw).toContain('app-code')
  expect(raw).toContain('immutable')
  expect(raw).toContain('text/javascript')
})

test('a missing asset is a 404', async () => {
  expect((await get('/assets/gone.js')).status).toBe(404)
})

test.each(['/', '/requests/5', '/login/callback?code=abc&state=x%2Fy'])(
  'serves the SPA on %s',
  async (path) => {
    const { status, raw } = await get(path)
    expect(status).toBe(200)
    expect(raw).toContain('spa-index')
    expect(raw).toContain('no-cache')
  },
)
