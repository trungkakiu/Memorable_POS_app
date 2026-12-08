// Cấm hộp thoại của trình duyệt (alert / prompt / confirm): dùng toast, confirmDialog, promptDialog trong src/store/ui.ts.
// Chạy: npm run check:no-native-dialogs (cũng chạy trước npm run build). Hàm trùng tên do chính tệp tự khai báo (function confirm...) không bị tính.
const fs = require('fs'); const path = require('path')
const root = path.join(__dirname, '..', 'src'); const bad = []
const walk = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (/\.(ts|tsx|js|jsx)$/.test(f.name)) check(p) } }
function check(p) {
  const src = fs.readFileSync(p, 'utf8'); const lines = src.split(/\r?\n/)
  const local = new Set([...src.matchAll(/(?:function|const|let|var)\s+(alert|prompt|confirm)\b/g)].map((m) => m[1]))
  lines.forEach((ln, i) => {
    const code = ln.replace(/\/\/.*$/, '')
    for (const m of code.matchAll(/(^|[^\w.$])(window\.|globalThis\.)?(alert|prompt|confirm)\(/g)) {
      if (!m[2] && local.has(m[3])) continue
      bad.push(`${path.relative(path.join(__dirname, '..'), p)}:${i + 1}: ${m[2] || ''}${m[3]}(`)
    }
  })
}
walk(root)
if (bad.length) { console.error('LỖI: còn dùng hộp thoại của trình duyệt (dùng toast / confirmDialog / promptDialog):\n' + bad.join('\n')); process.exit(1) }
console.log('OK: không có alert/prompt/confirm của trình duyệt.')
