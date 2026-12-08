// Đọc bảng tính .xlsx giữ bố cục: ô gộp, in đậm/nghiêng, màu nền/chữ, căn lề, viền, độ rộng cột, chiều cao dòng, định dạng ngày/%/nghìn.
// Chạy ngay trong trình duyệt (JSZip nạp lười), không gửi tệp đi đâu.
export interface RichCell { v: string; b?: boolean; i?: boolean; color?: string; bg?: string; h?: string; va?: string; wrap?: boolean; bd?: boolean; sz?: number; cs?: number; rs?: number; skip?: boolean }
export interface RichSheet { name: string; rows: (RichCell | null)[][]; colW: number[]; rowH: (number | undefined)[]; truncated?: boolean; cols: number }

const MAX_ROWS = 1000
const MAX_COLS = 50
const THEME = ['FFFFFF', '000000', 'E7E6E6', '44546A', '4472C4', 'ED7D31', 'A5A5A5', 'FFC000', '5B9BD5', '70AD47']
const NS_R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'

const colIdx = (ref: string) => { const m = /^([A-Z]+)/.exec(ref); return m ? m[1].split('').reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1 : 0 }
const rowIdx = (ref: string) => { const m = /(\d+)$/.exec(ref); return m ? Number(m[1]) - 1 : 0 }
const kids = (el: Element, tag: string) => Array.from(el.children).filter((c) => c.localName === tag)

function colorOf(el: Element | undefined | null): string | undefined {
  if (!el) return undefined
  const rgb = el.getAttribute('rgb'); if (rgb && rgb.length >= 6) return `#${rgb.slice(-6)}`
  const th = el.getAttribute('theme'); if (th != null && THEME[Number(th)]) return `#${THEME[Number(th)]}`
  return undefined
}
const DATE_BUILTIN = new Set([14, 15, 16, 17, 22, 45, 46, 47])
function serialToDate(n: number) { const d = new Date(Math.round((n - 25569) * 86400000)); const p = (x: number) => String(x).padStart(2, '0'); return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}` }
function fmtNum(raw: string, kind: string): string {
  const n = Number(raw); if (!isFinite(n) || raw === '') return raw
  if (kind === 'date') return serialToDate(n)
  if (kind === 'pct') return `${Math.round(n * 10000) / 100}%`
  if (kind === 'thousand') return n.toLocaleString('en-US', { maximumFractionDigits: 2 })
  return raw.length > 12 ? String(Math.round(n * 1e6) / 1e6) : raw
}
const strip = (code: string) => code.replace(/\[.*?\]|"[^"]*"/g, '')

export async function parseXlsxRich(bytes: Uint8Array): Promise<RichSheet[]> {
  const JSZip = (await import('jszip')).default
  const zip = await JSZip.loadAsync(bytes)
  const parser = new DOMParser()
  const xml = async (p: string) => { const f = zip.file(p); return f ? parser.parseFromString(await f.async('string'), 'application/xml') : null }

  const ss = await xml('xl/sharedStrings.xml')
  const shared = ss ? Array.from(ss.getElementsByTagName('si')).map((si) => {
    const parts: string[] = []
    for (const c of Array.from(si.children)) { if (c.localName === 't') parts.push(c.textContent || ''); else if (c.localName === 'r') kids(c, 't').forEach((t) => parts.push(t.textContent || '')) }
    return parts.join('')
  }) : []

  // Kiểu ô
  const st = await xml('xl/styles.xml')
  const numFmts = new Map<number, string>()
  st && Array.from(st.getElementsByTagName('numFmt')).forEach((n) => numFmts.set(Number(n.getAttribute('numFmtId')), n.getAttribute('formatCode') || ''))
  const fonts = st ? Array.from(st.getElementsByTagName('fonts')[0]?.children || []).map((f) => ({ b: kids(f, 'b').length > 0, i: kids(f, 'i').length > 0, color: colorOf(kids(f, 'color')[0]), sz: Number(kids(f, 'sz')[0]?.getAttribute('val')) || undefined })) : []
  const fills = st ? Array.from(st.getElementsByTagName('fills')[0]?.children || []).map((f) => { const p = kids(f, 'patternFill')[0]; return p && p.getAttribute('patternType') === 'solid' ? colorOf(kids(p, 'fgColor')[0]) : undefined }) : []
  const borders = st ? Array.from(st.getElementsByTagName('borders')[0]?.children || []).map((b) => ['left', 'right', 'top', 'bottom'].some((s) => { const e = kids(b, s)[0]; return !!e && !!e.getAttribute('style') })) : []
  const xfs = st ? Array.from(st.getElementsByTagName('cellXfs')[0]?.children || []).map((x) => {
    const al = kids(x, 'alignment')[0]
    const id = Number(x.getAttribute('numFmtId') || 0); const code = strip((numFmts.get(id) || '').toLowerCase())
    let kind = ''
    if (DATE_BUILTIN.has(id) || (code && /[dmy]/.test(code) && !/[#0]/.test(code))) kind = 'date'
    else if (id === 9 || id === 10 || code.includes('%')) kind = 'pct'
    else if (id === 3 || id === 4 || /#,##0|0,0/.test(code)) kind = 'thousand'
    return { font: fonts[Number(x.getAttribute('fontId') || 0)], bg: fills[Number(x.getAttribute('fillId') || 0)], bd: !!borders[Number(x.getAttribute('borderId') || 0)], h: al?.getAttribute('horizontal') || undefined, va: al?.getAttribute('vertical') || undefined, wrap: al?.getAttribute('wrapText') === '1', kind }
  }) : []

  const wb = await xml('xl/workbook.xml'); const rels = await xml('xl/_rels/workbook.xml.rels')
  const relMap = new Map<string, string>()
  rels && Array.from(rels.getElementsByTagName('Relationship')).forEach((r) => relMap.set(r.getAttribute('Id') || '', (r.getAttribute('Target') || '').replace(/^\/?(xl\/)?/, 'xl/')))
  const defs = wb ? Array.from(wb.getElementsByTagName('sheet')) : []
  const out: RichSheet[] = []
  for (let si = 0; si < defs.length && si < 12; si++) {
    const d = defs[si]
    if (d.getAttribute('state') === 'hidden' || d.getAttribute('state') === 'veryHidden') continue
    const rid = d.getAttribute('r:id') || d.getAttributeNS(NS_R, 'id') || ''
    const doc = await xml(relMap.get(rid) || `xl/worksheets/sheet${si + 1}.xml`); if (!doc) continue
    // Cột
    const colW: number[] = []; const hiddenCol = new Set<number>()
    Array.from(doc.getElementsByTagName('col')).forEach((c) => {
      const mn = Number(c.getAttribute('min')) - 1; const mx = Math.min(Number(c.getAttribute('max')) - 1, MAX_COLS - 1)
      const w = Number(c.getAttribute('width')) || 0
      for (let k = mn; k <= mx; k++) { if (c.getAttribute('hidden') === '1') hiddenCol.add(k); else if (w) colW[k] = Math.round(w * 7 + 5) }
    })
    // Ô gộp
    const merges = new Map<string, { cs: number; rs: number }>(); const covered = new Set<string>()
    Array.from(doc.getElementsByTagName('mergeCell')).forEach((m) => {
      const [a, b] = (m.getAttribute('ref') || '').split(':'); if (!a || !b) return
      const c1 = colIdx(a); const r1 = rowIdx(a); const c2 = Math.min(colIdx(b), MAX_COLS - 1); const r2 = rowIdx(b)
      merges.set(`${r1},${c1}`, { cs: c2 - c1 + 1, rs: r2 - r1 + 1 })
      for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) if (r !== r1 || c !== c1) covered.add(`${r},${c}`)
    })
    const rows: (RichCell | null)[][] = []; const rowH: (number | undefined)[] = []; let truncated = false; let cols = 0
    for (const row of Array.from(doc.getElementsByTagName('row'))) {
      const ri = Number(row.getAttribute('r')) - 1
      if (ri >= MAX_ROWS) { truncated = true; break }
      while (rows.length <= ri) { rows.push([]); rowH.push(undefined) }
      const ht = Number(row.getAttribute('ht')); if (ht) rowH[ri] = Math.round(ht * 96 / 72)
      if (row.getAttribute('hidden') === '1') rowH[ri] = 0
      const r = rows[ri]
      for (const c of Array.from(row.children).filter((x) => x.localName === 'c')) {
        const ci = colIdx(c.getAttribute('r') || ''); if (ci >= MAX_COLS) continue
        const t = c.getAttribute('t'); const v = kids(c, 'v')[0]?.textContent ?? ''
        const xf = xfs[Number(c.getAttribute('s') || 0)]
        let val = v
        if (t === 's') val = shared[Number(v)] ?? ''
        else if (t === 'inlineStr') val = Array.from(c.getElementsByTagName('t')).map((x) => x.textContent || '').join('')
        else if (t === 'b') val = v === '1' ? 'TRUE' : 'FALSE'
        else if (t === 'str' || t === 'e') val = v
        else if (v !== '') val = fmtNum(v, xf?.kind || '')
        const m = merges.get(`${ri},${ci}`)
        while (r.length <= ci) r.push(null)
        const isNum = !t || t === 'n'
        const cell: RichCell = { v: val, b: xf?.font?.b, i: xf?.font?.i, color: xf?.font?.color && xf.font.color !== '#000000' ? xf.font.color : undefined, bg: xf?.bg && xf.bg.toUpperCase() !== '#FFFFFF' ? xf.bg : undefined, h: xf?.h && xf.h !== 'general' ? xf.h : (isNum && val !== '' ? 'right' : undefined), va: xf?.va, wrap: xf?.wrap, bd: xf?.bd, sz: xf?.font?.sz, cs: m?.cs, rs: m?.rs }
        r[ci] = cell
        cols = Math.max(cols, ci + (m?.cs || 1))
      }
    }
    // Ô bị ô gộp phủ lên thì bỏ qua khi vẽ
    covered.forEach((k) => { const [r, c] = k.split(',').map(Number); while (rows.length <= r) { rows.push([]); rowH.push(undefined) } while (rows[r].length <= c) rows[r].push(null); rows[r][c] = { v: '', skip: true } })
    while (rows.length && rows[rows.length - 1].every((x) => !x || (!x.v && !x.bg && !x.bd && !x.skip))) { rows.pop(); rowH.pop() }
    cols = Math.min(Math.max(cols, ...rows.map((r) => r.length)), MAX_COLS)
    out.push({ name: d.getAttribute('name') || `Sheet ${si + 1}`, rows, colW: Array.from({ length: cols }, (_, k) => (hiddenCol.has(k) ? 0 : colW[k] || 90)), rowH, truncated, cols })
  }
  return out
}
