// Làm sạch nội dung dán vào trình soạn bài: Word, Google Docs, trang web, ChatGPT → HTML gọn, an toàn, chỉ còn các thẻ trình soạn hiểu.
// Không chạy mã: dùng DOMParser (tài liệu "chết", không tải ảnh, không chạy script) rồi DOMPurify làm lớp chặn cuối.
import DOMPurify from 'dompurify'

export interface CleanResult {
  html: string
  /** Số ảnh trong nội dung dán (đã bỏ khỏi HTML; ảnh dạng data: được trả riêng để tải lên) */
  images: number
  dataImages: string[]
}

const DROP = 'script,style,meta,link,title,head,object,embed,iframe,frame,frameset,form,input,button,select,textarea,svg,canvas,video,audio,source,noscript,template,map,area,base,xml'
const INLINE_WRAP = new Set(['SPAN', 'FONT', 'LABEL', 'SMALL', 'BIG', 'MARK', 'ABBR', 'CITE', 'DFN', 'INS', 'TIME', 'VAR', 'KBD', 'SAMP', 'SUP', 'SUB'])
const BLOCKS = new Set(['P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'PRE', 'TABLE', 'SECTION', 'ARTICLE', 'HEADER', 'FOOTER', 'ASIDE', 'NAV', 'MAIN', 'FIGURE', 'FIGCAPTION', 'DL', 'DT', 'DD', 'ADDRESS', 'CENTER'])

function unwrap(el: Element) {
  const p = el.parentNode; if (!p) return
  while (el.firstChild) p.insertBefore(el.firstChild, el)
  p.removeChild(el)
}
function wrapChildren(el: Element, tag: string) {
  const w = el.ownerDocument.createElement(tag)
  while (el.firstChild) w.appendChild(el.firstChild)
  el.appendChild(w)
}
const num = (v: string | null | undefined, d = 1) => { const n = parseInt(String(v || ''), 10); return Number.isFinite(n) && n > 0 ? Math.min(n, 50) : d }

/** Kiểu chữ trong thuộc tính style (Word, Google Docs hay dùng) → thẻ đậm/nghiêng/gạch chân/gạch ngang. */
function styleToTags(doc: Document) {
  const els = Array.from(doc.body.querySelectorAll<HTMLElement>('*')).reverse() // từ trong ra ngoài
  for (const el of els) {
    const tag = el.tagName
    const st = el.style
    if (!st) continue
    const fw = st.fontWeight || ''
    const boldStyle = /^(bold|bolder)$/i.test(fw) || (/^\d+$/.test(fw) && Number(fw) >= 600)
    const normalWeight = /^(normal|lighter)$/i.test(fw) || (/^\d+$/.test(fw) && Number(fw) < 600)
    // Google Docs bọc cả bài trong <b style="font-weight:normal">: không phải in đậm
    if ((tag === 'B' || tag === 'STRONG') && normalWeight) { unwrap(el); continue }
    if (!el.firstChild) continue
    if (/^H[1-6]$/.test(tag)) continue // tiêu đề đã đậm sẵn
    if (tag === 'TABLE' || tag === 'TR' || tag === 'UL' || tag === 'OL' || tag === 'TBODY' || tag === 'THEAD') continue
    const italic = /italic|oblique/i.test(st.fontStyle || '')
    const deco = `${st.textDecorationLine || ''} ${st.textDecoration || ''}`
    const under = /underline/i.test(deco)
    const strike = /line-through/i.test(deco)
    if (tag !== 'B' && tag !== 'STRONG' && boldStyle && !el.closest('th')) wrapChildren(el, 'strong')
    if (tag !== 'I' && tag !== 'EM' && italic) wrapChildren(el, 'em')
    if (tag !== 'U' && under) wrapChildren(el, 'u')
    if (tag !== 'S' && tag !== 'STRIKE' && tag !== 'DEL' && strike) wrapChildren(el, 's')
  }
}

/** Danh sách của Word: các đoạn <p style="mso-list:..."> rời nhau → <ul>/<ol> lồng nhau theo cấp. */
function wordLists(doc: Document) {
  const isItem = (n: Node): n is HTMLElement => n.nodeType === 1 && (() => {
    const e = n as HTMLElement
    const s = e.getAttribute('style') || ''
    return /mso-list\s*:\s*(?!none|ignore)/i.test(s) && /^(P|H[1-6]|DIV)$/.test(e.tagName)
  })()
  const parents = new Set<Element>()
  doc.body.querySelectorAll('p,h1,h2,h3,h4,h5,h6,div').forEach((e) => { if (isItem(e) && e.parentElement) parents.add(e.parentElement) })
  for (const parent of parents) {
    let stack: { level: number; ordered: boolean; el: Element }[] = []
    for (const n of Array.from(parent.childNodes)) {
      if (n.nodeType === 3 && !(n.textContent || '').trim()) continue
      if (n.nodeType === 8) continue
      if (!isItem(n)) { stack = []; continue }
      const e = n as HTMLElement
      const level = num(/level(\d+)/i.exec(e.getAttribute('style') || '')?.[1])
      // Ký hiệu đầu dòng nằm trong <span style="mso-list:Ignore">
      let marker = ''
      e.querySelectorAll<HTMLElement>('[style]').forEach((s) => { if (/mso-list\s*:\s*ignore/i.test(s.getAttribute('style') || '')) { marker = marker || (s.textContent || ''); s.remove() } })
      const m = marker.replace(/[\s ]/g, '')
      const ordered = /^(?:\d+|[a-zA-Z]{1,4}|[ivxlcdmIVXLCDM]+)[.)]$/.test(m) && !/^[oO·•§¨ü]$/.test(m)
      const li = doc.createElement('li')
      // Tiêu đề có số thứ tự (mso-list) vẫn là mục danh sách
      while (e.firstChild) li.appendChild(e.firstChild)
      while (stack.length && stack[stack.length - 1].level > level) stack.pop()
      let top = stack[stack.length - 1]
      if (top && top.level === level && top.ordered !== ordered) { stack.pop(); top = stack[stack.length - 1] }
      if (!top || top.level < level) {
        const list = doc.createElement(ordered ? 'ol' : 'ul')
        if (top) {
          let host = top.el.lastElementChild
          if (!host) { host = doc.createElement('li'); top.el.appendChild(host) }
          host.appendChild(list)
        } else parent.insertBefore(list, e)
        top = { level, ordered, el: list }; stack.push(top)
      }
      top.el.appendChild(li)
      e.remove()
    }
  }
}

/** Google Docs, nhiều trang web: <ul> nằm thẳng trong <ul> → đưa vào mục liền trước. */
function fixNestedLists(doc: Document) {
  let guard = 0
  for (;;) {
    const bad = doc.body.querySelector('ul > ul, ul > ol, ol > ul, ol > ol')
    if (!bad || guard++ > 500) break
    const prev = bad.previousElementSibling
    if (prev && prev.tagName === 'LI') prev.appendChild(bad)
    else { const li = doc.createElement('li'); bad.parentNode?.insertBefore(li, bad); li.appendChild(bad) }
  }
  // Mục danh sách không nằm trong danh sách: bọc lại
  doc.body.querySelectorAll('li').forEach((li) => { const p = li.parentElement; if (p && p.tagName !== 'UL' && p.tagName !== 'OL') { const ul = doc.createElement('ul'); p.insertBefore(ul, li); ul.appendChild(li) } })
}

/** Bảng: bỏ gộp ô (colspan/rowspan) bằng ô trống để cột thẳng hàng; mỗi ô chỉ còn chữ, xuống dòng bằng <br>. */
function normalizeTables(doc: Document) {
  doc.body.querySelectorAll('table table').forEach((t) => { const txt = doc.createElement('span'); txt.textContent = (t.textContent || '').replace(/\s+/g, ' ').trim(); t.replaceWith(txt) })
  doc.body.querySelectorAll('caption,colgroup,col').forEach((e) => e.remove())
  doc.body.querySelectorAll('table').forEach((table) => {
    const rows = Array.from(table.querySelectorAll('tr'))
    const grid: (HTMLTableCellElement | null)[][] = rows.map(() => [])
    rows.forEach((tr, r) => {
      let c = 0
      for (const cell of Array.from(tr.children) as HTMLTableCellElement[]) {
        if (cell.tagName !== 'TD' && cell.tagName !== 'TH') continue
        while (grid[r][c] !== undefined) c++
        const cs = num(cell.getAttribute('colspan')); const rs = num(cell.getAttribute('rowspan'))
        for (let i = 0; i < rs && r + i < rows.length; i++) for (let j = 0; j < cs; j++) grid[r + i][c + j] = i === 0 && j === 0 ? cell : null
        c += cs
      }
    })
    const width = Math.max(1, ...grid.map((g) => g.length))
    rows.forEach((tr, r) => {
      const isHead = Array.from(tr.children).some((x) => x.tagName === 'TH')
      const cells: HTMLElement[] = []
      for (let c = 0; c < width; c++) {
        const src = grid[r][c]
        let cell: HTMLElement
        if (src) { src.removeAttribute('colspan'); src.removeAttribute('rowspan'); cell = src } else cell = doc.createElement(isHead ? 'th' : 'td')
        cells.push(cell)
      }
      while (tr.firstChild) tr.removeChild(tr.firstChild)
      cells.forEach((c) => tr.appendChild(c))
    })
    // Markdown cần dòng tiêu đề: bảng chưa có ô tiêu đề thì dùng hàng đầu
    if (!table.querySelector('th') && rows[0]) {
      Array.from(rows[0].children).forEach((td) => { const th = doc.createElement('th'); while (td.firstChild) th.appendChild(td.firstChild); td.replaceWith(th) })
    }
    // Ô chứa nhiều đoạn/danh sách → một dòng có <br>
    table.querySelectorAll('td,th').forEach((cell) => {
      cell.querySelectorAll('li').forEach((li) => { li.insertBefore(doc.createTextNode('• '), li.firstChild) })
      const blocks = Array.from(cell.querySelectorAll('p,div,h1,h2,h3,h4,h5,h6,ul,ol,li,blockquote,pre,section,article')).reverse()
      for (const e of blocks) {
        const par = e.parentNode; if (!par) continue
        if (e.previousSibling) par.insertBefore(doc.createElement('br'), e)
        par.insertBefore(doc.createElement('br'), e.nextSibling)
        unwrap(e)
      }
      while (cell.firstChild && (cell.firstChild as Element).tagName === 'BR') cell.removeChild(cell.firstChild)
      while (cell.lastChild && (cell.lastChild as Element).tagName === 'BR') cell.removeChild(cell.lastChild)
      cell.querySelectorAll('br + br').forEach((b) => b.remove())
    })
  })
}

/** Liên kết Google (google.com/url?q=...) → địa chỉ thật; chỉ giữ http(s), mailto, tel. */
function fixLinks(doc: Document) {
  doc.body.querySelectorAll('a').forEach((a) => {
    let href = (a.getAttribute('href') || '').trim()
    try {
      const u = new URL(href, 'https://x.invalid/')
      if (/(^|\.)google\.com$/.test(u.hostname) && u.pathname === '/url' && u.searchParams.get('q')) href = u.searchParams.get('q') as string
    } catch { /* giữ nguyên */ }
    if (/^(https?:|mailto:|tel:)/i.test(href)) a.setAttribute('href', href)
    else unwrap(a)
  })
  // Chữ liên kết không gạch chân thêm (liên kết đã có kiểu riêng)
  doc.body.querySelectorAll('a u').forEach((u) => unwrap(u))
  doc.body.querySelectorAll('u').forEach((u) => { if (u.children.length === 1 && u.children[0].tagName === 'A' && !(u.textContent || '').replace((u.children[0].textContent || ''), '').trim()) unwrap(u) })
}

/** Gom chữ: khoảng trắng liền nhau → một, bỏ nbsp, bỏ đoạn rỗng. */
function tidy(doc: Document) {
  const w = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT)
  const texts: Text[] = []
  for (let n = w.nextNode(); n; n = w.nextNode()) texts.push(n as Text)
  for (const t of texts) {
    if (t.parentElement?.closest('pre,code')) continue
    t.data = t.data.replace(/[   ]/g, ' ').replace(/[\r\n\t ]+/g, ' ')
  }
  doc.body.querySelectorAll('p,div,h1,h2,h3,h4,h5,h6,li,span,strong,em,u,s,b,i').forEach((e) => {
    if (!e.querySelector('img,br,hr,table') && !(e.textContent || '').trim()) { if (e.tagName === 'LI') return; e.remove() }
  })
}

const ALLOWED_TAGS = ['p', 'div', 'br', 'hr', 'h1', 'h2', 'h3', 'ul', 'ol', 'li', 'blockquote', 'pre', 'code', 'strong', 'em', 'u', 's', 'a', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td']

export function cleanPastedHtml(raw: string): CleanResult {
  const doc = new DOMParser().parseFromString(raw, 'text/html')
  doc.body.querySelectorAll(DROP).forEach((e) => e.remove())
  // Thẻ có dấu hai chấm (<o:p>, <w:...>) của Word
  Array.from(doc.body.querySelectorAll('*')).filter((e) => e.tagName.includes(':')).forEach((e) => unwrap(e))
  // Ảnh: đếm rồi bỏ khỏi HTML (ảnh dạng data: trả riêng để tải lên)
  const dataImages: string[] = []; let images = 0
  doc.body.querySelectorAll('img').forEach((img) => { images++; const s = img.getAttribute('src') || ''; if (/^data:image\//i.test(s)) dataImages.push(s); img.remove() })
  wordLists(doc)
  styleToTags(doc)
  // Thẻ chỉ để định kiểu: bỏ vỏ, giữ chữ
  doc.body.querySelectorAll('*').forEach((e) => { if (INLINE_WRAP.has(e.tagName)) unwrap(e) })
  doc.body.querySelectorAll('b').forEach((e) => { const s = doc.createElement('strong'); while (e.firstChild) s.appendChild(e.firstChild); e.replaceWith(s) })
  doc.body.querySelectorAll('i,cite').forEach((e) => { const s = doc.createElement('em'); while (e.firstChild) s.appendChild(e.firstChild); e.replaceWith(s) })
  doc.body.querySelectorAll('strike,del').forEach((e) => { const s = doc.createElement('s'); while (e.firstChild) s.appendChild(e.firstChild); e.replaceWith(s) })
  doc.body.querySelectorAll('h4,h5,h6').forEach((e) => { const h = doc.createElement('h3'); while (e.firstChild) h.appendChild(e.firstChild); e.replaceWith(h) })
  doc.body.querySelectorAll('h1,h2,h3').forEach((h) => { h.querySelectorAll('strong,em').forEach((x) => { if (x.tagName === 'STRONG') unwrap(x) }) })
  fixNestedLists(doc)
  normalizeTables(doc)
  fixLinks(doc)
  tidy(doc)
  const html = DOMPurify.sanitize(doc.body.innerHTML, {
    ALLOWED_TAGS, ALLOWED_ATTR: ['href', 'start'], ALLOW_DATA_ATTR: false, ALLOW_ARIA_ATTR: false,
    ALLOWED_URI_REGEXP: /^(?:https?:|mailto:|tel:)/i, KEEP_CONTENT: true,
  }) as string
  return { html: html.replace(/>\s+</g, '><').trim(), images, dataImages }
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
/** Chữ thường → đoạn: dòng trống tách đoạn, xuống dòng đơn giữ nguyên trong đoạn. */
export function plainToHtml(text: string): string {
  return text.replace(/\r\n?/g, '\n').split(/\n[ \t]*\n+/).map((p) => p.replace(/^\n+|\n+$/g, '')).filter((p) => p.trim())
    .map((p) => `<p>${p.split('\n').map((l) => esc(l)).join('<br>')}</p>`).join('')
}

/** Chữ thường có vẻ là Markdown (dán từ ChatGPT, tệp .md...): tiêu đề #, danh sách, bảng, khối mã, **đậm**. */
export function looksLikeMarkdown(text: string): boolean {
  const t = text.replace(/\r\n?/g, '\n')
  if (/^```/m.test(t)) return true
  if (/^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/m.test(t) && /^\s*\|.*\|\s*$/m.test(t)) return true
  if (/^#{1,6}\s+\S/m.test(t)) return true
  const list = (t.match(/^\s*(?:[-*+]|\d+[.)])\s+\S/gm) || []).length
  if (list >= 2) return true
  let score = 0
  if (list >= 1) score++
  if (/\*\*[^*\n]+\*\*/.test(t)) score++
  if (/\[[^\]\n]+\]\(https?:\/\/[^)\s]+\)/.test(t)) score++
  if (/^>\s+\S/m.test(t)) score++
  return score >= 2
}
