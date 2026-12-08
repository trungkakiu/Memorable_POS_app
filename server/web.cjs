'use strict'
// Máy chủ web cho Memorable (thay vỏ Electron): phục vụ giao diện đã build (dist/) và chuyển tiếp /api/* sang Memorable API.
// Không phụ thuộc thư viện ngoài. Trình duyệt chỉ gọi cùng origin nên không cần CORS; địa chỉ máy chủ thật nằm ở đây, không lộ ra trình duyệt.
//
//   npm run build && npm run web:start          (mặc định cổng 8080)
//   PORT=80 MEMORABLE_SERVER=https://... npm run web:start
const http = require('node:http')
const https = require('node:https')
const fs = require('node:fs')
const path = require('node:path')
const { loadConfig } = require('../electron/appConfig.cjs')

const CONFIG = loadConfig()
const UPSTREAM = new URL(CONFIG.server)
const PORT = Number(process.env.PORT) || 8080
const HOST = process.env.HOST || '0.0.0.0'
const DIST = path.resolve(__dirname, '..', 'dist')
const lib = UPSTREAM.protocol === 'https:' ? https : http
// Tệp tải lên có thể lớn / chậm: cho phép tối đa thời gian tải lên cấu hình
// Câu hỏi AI chờ lâu: MEMORABLE_ASK_TIMEOUT_SEC = 0 (mặc định) thì proxy không cắt theo thời gian
const PROXY_TIMEOUT = CONFIG.askTimeoutMs === 0 ? 0 : Math.max(CONFIG.uploadTimeoutMs, CONFIG.downloadTimeoutMs, CONFIG.askTimeoutMs)

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.ico': 'image/x-icon', '.webp': 'image/webp',
  '.wasm': 'application/wasm', '.woff': 'font/woff', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
  '.traineddata': 'application/octet-stream', '.map': 'application/json',
}

const SECURITY_HEADERS = { 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin' }

function proxy(req, res) {
  // Bỏ tiền tố /api; đích luôn là UPSTREAM cố định nên không thể bị lợi dụng để gọi máy chủ khác
  const upstreamPath = (UPSTREAM.pathname.replace(/\/+$/, '') + req.url.slice('/api'.length)) || '/'
  const headers = { ...req.headers, host: UPSTREAM.host }
  delete headers.connection
  delete headers.origin
  delete headers.referer
  const out = lib.request({ protocol: UPSTREAM.protocol, hostname: UPSTREAM.hostname, port: UPSTREAM.port || undefined, method: req.method, path: upstreamPath, headers, timeout: PROXY_TIMEOUT }, (up) => {
    res.writeHead(up.statusCode || 502, { ...up.headers, ...SECURITY_HEADERS })
    up.pipe(res)
  })
  out.on('timeout', () => out.destroy(new Error('timeout')))
  out.on('error', (e) => {
    if (res.headersSent) return res.destroy()
    res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8', ...SECURITY_HEADERS })
    res.end(JSON.stringify({ RC: 502, RM: e.message === 'timeout' ? 'Máy chủ không phản hồi (hết thời gian chờ)' : 'Không kết nối được máy chủ Memorable', RD: null }))
  })
  req.pipe(out)
}

function serveStatic(req, res) {
  let rel
  try { rel = decodeURIComponent(new URL(req.url, 'http://x').pathname) } catch { res.writeHead(400); return res.end() }
  let file = path.join(DIST, rel)
  if (file !== DIST && !file.startsWith(DIST + path.sep)) { res.writeHead(403); return res.end() } // chặn ../
  fs.stat(file, (err, st) => {
    if (!err && st.isDirectory()) file = path.join(file, 'index.html')
    else if (err && !path.extname(rel)) file = path.join(DIST, 'index.html') // đường dẫn không có đuôi tệp: trả trang chủ; tệp thiếu thật sự thì 404
    fs.stat(file, (e2, s2) => {
      if (e2 || !s2.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Chưa có bản build: chạy "npm run build" trước') }
      const ext = path.extname(file).toLowerCase()
      const immutable = rel.startsWith('/assets/') // tệp có băm tên: cache lâu; còn lại luôn kiểm tra lại
      res.writeHead(200, {
        'Content-Type': TYPES[ext] || 'application/octet-stream', 'Content-Length': s2.size,
        'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache', ...SECURITY_HEADERS,
      })
      if (req.method === 'HEAD') return res.end()
      fs.createReadStream(file).pipe(res)
    })
  })
}

const server = http.createServer((req, res) => {
  if (req.url === '/api' || req.url.startsWith('/api/') || req.url.startsWith('/api?')) return proxy(req, res)
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { Allow: 'GET, HEAD' }); return res.end() }
  serveStatic(req, res)
})
server.requestTimeout = 0 // không cắt các lượt tải lên lớn
server.listen(PORT, HOST, () => console.log(`Memorable web: http://localhost:${PORT}  ->  API ${CONFIG.server}`))
