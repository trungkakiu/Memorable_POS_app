// Trình xem BẢN GỐC dùng chung: hiển thị tệp đúng bố cục như lúc tải lên (PDF từng trang, Word giữ bảng/căn lề, Excel giữ ô gộp, ảnh, PowerPoint).
// Thư viện nặng (pdf.js, docx-preview, JSZip) chỉ nạp khi mở đúng loại tệp. Tệp lấy qua API có đăng nhập, không có địa chỉ công khai.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import clsx from 'clsx'
import { AlertCircle, Download, FileQuestion, Loader2, Maximize2, Minimize2, Minus, Plus } from 'lucide-react'
import { ApiError, download, fetchAttachment } from '../../lib/api'
import { base64ToBytes, kindOf, mimeOf } from '../../lib/preview'
import { bytes as fmtBytes } from '../../lib/format'
import { parseCsv } from '../../lib/csv'
import type { RichSheet } from '../../lib/xlsxRich'
import SlideDeck from '../SlideDeck'
import { toast } from '../../store/ui'

export type OriginalSource =
  | { type: 'att'; id: number; name: string; size?: number }
  | { type: 'local'; name: string; bytes: Uint8Array }

export const MAX_ORIGINAL_BYTES = 15 * 1024 * 1024
const KINDS = ['pdf', 'docx', 'xlsx', 'csv', 'image', 'pptx']
/** Tệp có bản gốc xem được đúng bố cục. */
export const hasOriginalView = (name: string) => KINDS.includes(kindOf(name))

const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n))
const FAIL = 'Không hiển thị được bản gốc, bấm Tải xuống.'

/** Đo bề rộng khung cuộn để vừa chiều ngang. */
function useWidth(ref: React.RefObject<HTMLElement | null>) {
  const [w, setW] = useState(0)
  useEffect(() => {
    const el = ref.current; if (!el) return
    const f = () => setW(el.clientWidth)
    f(); const ro = new ResizeObserver(f); ro.observe(el)
    return () => ro.disconnect()
  }, [ref])
  return w
}

// ---------------- PDF ----------------
type PdfDoc = { numPages: number; getPage: (n: number) => Promise<any>; destroy: () => Promise<void> }
function PdfPage({ pdf, n, width, scroller }: { pdf: PdfDoc; n: number; width: number; scroller: HTMLElement | null }) {
  const holder = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [vis, setVis] = useState(n <= 2)
  const [ratio, setRatio] = useState(1.414)
  const [cw, setCw] = useState(width)
  useEffect(() => { const t = setTimeout(() => setCw(width), 180); return () => clearTimeout(t) }, [width])
  useEffect(() => {
    const el = holder.current; if (!el || vis) return
    const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { setVis(true); io.disconnect() } }, { root: scroller, rootMargin: '600px 0px' })
    io.observe(el); return () => io.disconnect()
  }, [vis, scroller])
  useEffect(() => {
    if (!vis || cw < 50) return
    let task: { cancel: () => void } | null = null; let dead = false
    void (async () => {
      const page = await pdf.getPage(n)
      const v1 = page.getViewport({ scale: 1 }); setRatio(v1.height / v1.width)
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const scale = (cw / v1.width) * dpr
      const vp = page.getViewport({ scale }); const c = canvas.current; if (!c || dead) return
      c.width = Math.floor(vp.width); c.height = Math.floor(vp.height)
      task = page.render({ canvasContext: c.getContext('2d')!, viewport: vp, canvas: c })
      try { await (task as any).promise } catch { /* huỷ khi đổi cỡ */ }
    })()
    return () => { dead = true; task?.cancel() }
  }, [pdf, n, cw, vis])
  return <div ref={holder} className="ov-page" style={{ width, height: width * ratio }}><canvas ref={canvas} style={{ width: '100%', height: '100%' }} aria-label={`Trang ${n}`} /></div>
}
function PdfPages({ bytes, zoom, fitW, scroller, onFail, maxPages }: { bytes: Uint8Array; zoom: number; fitW: number; scroller: HTMLElement | null; onFail: () => void; maxPages?: number }) {
  const [pdf, setPdf] = useState<PdfDoc | null>(null)
  useEffect(() => {
    let dead = false; let doc: PdfDoc | null = null
    void (async () => {
      try {
        const pdfjs = await import('pdfjs-dist')
        pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString()
        doc = await pdfjs.getDocument({ data: bytes.slice(), useSystemFonts: true }).promise as unknown as PdfDoc
        if (dead) { void doc.destroy?.(); return }
        setPdf(doc)
      } catch { if (!dead) onFail() }
    })()
    return () => { dead = true; try { void (doc as PdfDoc | null)?.destroy?.() } catch { /* đã đóng */ } }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bytes])
  if (!pdf) return <Busy />
  const w = Math.max(120, Math.floor(fitW * zoom))
  return <div className="ov-pages" style={{ width: w }}>{Array.from({ length: maxPages ? Math.min(maxPages, pdf.numPages) : pdf.numPages }, (_, i) => <PdfPage key={i} pdf={pdf} n={i + 1} width={w} scroller={scroller} />)}</div>
}

// ---------------- Word ----------------
function DocxPage({ bytes, zoom, fitW, onFail }: { bytes: Uint8Array; zoom: number; fitW: number; onFail: () => void }) {
  const host = useRef<HTMLDivElement>(null)
  const [nat, setNat] = useState(0)
  const [busy, setBusy] = useState(true)
  useEffect(() => {
    let dead = false
    void (async () => {
      try {
        const { renderAsync } = await import('docx-preview')
        const el = host.current; if (!el) return
        el.innerHTML = ''
        await renderAsync(bytes.slice().buffer as ArrayBuffer, el, el, { className: 'docx', inWrapper: true, ignoreWidth: false, ignoreHeight: false, breakPages: true, useBase64URL: true, renderHeaders: true, renderFooters: true, renderFootnotes: true })
        if (dead) return
        const sec = el.querySelector<HTMLElement>('section.docx')
        setNat((sec?.offsetWidth || 794) + 16); setBusy(false)
      } catch { if (!dead) onFail() }
    })()
    return () => { dead = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bytes])
  const scale = nat && fitW ? (fitW / nat) * zoom : 1
  return (
    <div>
      {busy && <Busy />}
      <div ref={host} className="ov-docx" style={{ zoom: scale, visibility: busy ? 'hidden' : 'visible', height: busy ? 0 : undefined }} />
    </div>)
}

// ---------------- Excel / CSV ----------------
function SheetTable({ s, zoom, fitW }: { s: RichSheet; zoom: number; fitW: number }) {
  const total = s.colW.reduce((a, b) => a + b, 0)
  const fit = total && fitW ? clamp(fitW / total, 0.45, 1) : 1
  return (
    <div style={{ zoom: fit * zoom }}>
      <table className="ov-sheet" style={{ width: total || undefined }}>
        <colgroup>{s.colW.map((w, i) => <col key={i} style={{ width: w }} />)}</colgroup>
        <tbody>
          {s.rows.map((r, ri) => {
            if (s.rowH[ri] === 0) return null
            return (
              <tr key={ri} style={s.rowH[ri] ? { height: s.rowH[ri] } : undefined}>
                {Array.from({ length: s.cols }, (_, ci) => {
                  const c = r[ci]
                  if (c?.skip) return null
                  if (!c) return <td key={ci} data-r={ri + 1} data-c={ci} />
                  return (
                    <td key={ci} data-r={ri + 1} data-c={ci} colSpan={c.cs} rowSpan={c.rs} className={clsx(c.bd && 'bd', c.wrap && 'wrap')}
                      style={{ fontWeight: c.b ? 700 : undefined, fontStyle: c.i ? 'italic' : undefined, color: c.color, background: c.bg, textAlign: (c.h === 'centerContinuous' ? 'center' : c.h) as any, verticalAlign: c.va === 'center' ? 'middle' : c.va === 'top' ? 'top' : undefined, fontSize: c.sz ? `${Math.round(c.sz * 96 / 72)}px` : undefined }}>
                      {c.v}
                    </td>)
                })}
              </tr>)
          })}
        </tbody>
      </table>
      {s.truncated && <div className="text-xs text-muted p-2">Chỉ hiển thị {s.rows.length} dòng đầu, hãy tải tệp về để xem đầy đủ.</div>}
    </div>)
}
function SheetView({ bytes, csv, zoom, fitW, onFail, thumb }: { bytes: Uint8Array; csv: boolean; zoom: number; fitW: number; onFail: () => void; thumb?: boolean }) {
  const [sheets, setSheets] = useState<RichSheet[] | null>(null)
  const [cur, setCur] = useState(0)
  useEffect(() => {
    let dead = false
    void (async () => {
      try {
        if (csv) {
          const rows = parseCsv(new TextDecoder().decode(bytes).replace(/^﻿/, '')).slice(0, 1000)
          const cols = Math.min(50, Math.max(1, ...rows.map((r) => r.length)))
          if (!dead) setSheets([{ name: 'CSV', cols, colW: Array(cols).fill(120), rowH: [], rows: rows.map((r) => r.slice(0, cols).map((v, i) => ({ v, b: false, bd: true, h: undefined, i: undefined, color: undefined, bg: undefined, wrap: i < 0 }))) }])
        } else {
          const { parseXlsxRich } = await import('../../lib/xlsxRich')
          const r = await parseXlsxRich(bytes)
          if (!dead) { if (!r.length) onFail(); else setSheets(r) }
        }
      } catch { if (!dead) onFail() }
    })()
    return () => { dead = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bytes])
  if (!sheets) return <Busy />
  const s0 = sheets[Math.min(cur, sheets.length - 1)]
  const s = thumb ? { ...s0, rows: s0.rows.slice(0, 12), truncated: false } : s0
  return (
    <div>
      {!thumb && sheets.length > 1 && <div className="ov-tabs" role="tablist">{sheets.map((x, i) => <button key={i} type="button" role="tab" aria-selected={i === cur} className={clsx(i === cur && 'on')} onClick={() => setCur(i)}>{x.name}</button>)}</div>}
      <SheetTable s={s} zoom={zoom} fitW={fitW} />
    </div>)
}

// ---------------- Ảnh ----------------
function ImageView({ bytes, name, zoom, fitW }: { bytes: Uint8Array; name: string; zoom: number; fitW: number }) {
  const url = useMemo(() => URL.createObjectURL(new Blob([bytes as BlobPart], { type: mimeOf(name) })), [bytes, name])
  useEffect(() => () => URL.revokeObjectURL(url), [url])
  return <div className="ov-img"><img src={url} alt={name} style={{ width: Math.max(80, fitW * zoom), maxWidth: zoom <= 1 ? '100%' : 'none' }} /></div>
}

const Busy = () => <div className="ov-busy"><Loader2 className="animate-spin" size={26} /><div>Đang mở bản gốc…</div></div>

// ---------------- Khung chính ----------------
/** thumb: bản thu nhỏ trong khung chat (không thanh công cụ, chỉ trang đầu Word/PDF, vài dòng đầu Excel); bấm vào để mở bản đầy đủ do nơi gọi lo. */
export default function OriginalView({ src, height = 'auto', canDownload = true, compact = false, thumb = false }: { src: OriginalSource; height?: number | string; canDownload?: boolean; compact?: boolean; thumb?: boolean }) {
  const kind = kindOf(src.name)
  const size = src.type === 'local' ? src.bytes.length : src.size
  const tooBig = size != null && size > MAX_ORIGINAL_BYTES
  const [bytes, setBytes] = useState<Uint8Array | null>(src.type === 'local' ? src.bytes : null)
  const [err, setErr] = useState('')
  const [zoom, setZoom] = useState(1)
  const [full, setFull] = useState(false)
  const scroller = useRef<HTMLDivElement>(null)
  const fitW = useWidth(scroller)
  const key = src.type === 'att' ? `a${src.id}` : `l${src.name}:${src.bytes.length}`
  const supported = hasOriginalView(src.name)

  useEffect(() => {
    setErr(''); setZoom(1)
    if (src.type === 'local') { setBytes(src.bytes); return }
    if (tooBig || !supported) return
    let on = true; setBytes(null)
    fetchAttachment(src.id, kind === 'image').then((r) => { if (on) { const b = base64ToBytes(r.base64); if (b.length > MAX_ORIGINAL_BYTES) setErr('big'); else setBytes(b) } })
      .catch((e) => on && setErr(e instanceof ApiError && e.status === 403 ? 'Bạn không có quyền xem tệp này.' : FAIL))
    return () => { on = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  useEffect(() => {
    if (!full) return
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') setFull(false) }
    window.addEventListener('keydown', h); document.body.classList.add('ov-noscroll')
    return () => { window.removeEventListener('keydown', h); document.body.classList.remove('ov-noscroll') }
  }, [full])

  // Hai ngón: phóng to / thu nhỏ trong khung
  useEffect(() => {
    const el = scroller.current; if (!el) return
    let d0 = 0; let z0 = 1
    const dist = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY)
    const start = (e: TouchEvent) => { if (e.touches.length === 2) { d0 = dist(e.touches); z0 = zoomRef.current } }
    const move = (e: TouchEvent) => { if (e.touches.length === 2 && d0) { e.preventDefault(); setZoom(clamp(z0 * dist(e.touches) / d0, 0.5, 4)) } }
    const end = () => { d0 = 0 }
    el.addEventListener('touchstart', start, { passive: true }); el.addEventListener('touchmove', move, { passive: false }); el.addEventListener('touchend', end)
    return () => { el.removeEventListener('touchstart', start); el.removeEventListener('touchmove', move); el.removeEventListener('touchend', end) }
  }, [bytes])
  const zoomRef = useRef(1); zoomRef.current = zoom

  async function dl() {
    try {
      if (src.type === 'att') { const r = await download(`/attachments/${src.id}/download`, undefined, src.name); if (r.ok) toast.ok('Đã tải tệp') } else {
        const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([src.bytes as BlobPart], { type: mimeOf(src.name) })); a.download = src.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000)
      }
    } catch (e) { toast.error(e) }
  }
  const fail = useCallback(() => setErr(FAIL), [])
  const zoomBtns = kind !== 'pptx'

  let body: React.ReactNode
  if (!supported) body = <Notice icon="q" text="Loại tệp này chưa xem được đúng bố cục. Bấm Tải xuống để mở bằng ứng dụng của máy." />
  else if (tooBig || err === 'big') body = <Notice icon="q" text={`Tệp lớn${size ? ` (${fmtBytes(size)})` : ''} nên không hiển thị ngay. Bấm Tải xuống để xem.`} />
  else if (err) body = <Notice icon="e" text={err} />
  else if (!bytes) body = <Busy />
  else switch (kind) {
    case 'pdf': body = <PdfPages bytes={bytes} zoom={zoom} fitW={Math.max(0, (thumb ? Math.min(fitW, 380) : fitW) - 16)} scroller={scroller.current} onFail={fail} maxPages={thumb ? 1 : undefined} />; break
    case 'docx': body = <DocxPage bytes={bytes} zoom={zoom} fitW={Math.max(0, thumb ? Math.min(fitW, 440) : fitW)} onFail={fail} />; break
    case 'xlsx': case 'csv': body = <SheetView bytes={bytes} csv={kind === 'csv'} zoom={zoom} fitW={fitW} onFail={fail} thumb={thumb} />; break
    case 'image': body = <ImageView bytes={bytes} name={src.name} zoom={zoom} fitW={Math.max(0, fitW - 16)} />; break
    case 'pptx': body = <SlideDeck bytes={bytes} height={full ? 'calc(100dvh - 120px)' : typeof height === 'number' ? height : 480} onFail={fail} />; break
    default: body = null
  }

  const styleH = full ? undefined : height === 'auto' ? undefined : { height, overflow: 'auto' as const }
  return (
    <div className={clsx('ov-root', full && 'full', compact && 'compact', thumb && 'thumb')} data-testid="original-view">
      {!thumb && <div className="ov-bar">
        {zoomBtns && supported && !tooBig && !err && <>
          <button type="button" className="ov-b" onClick={() => setZoom((z) => clamp(+(z - 0.25).toFixed(2), 0.5, 4))} aria-label="Thu nhỏ"><Minus size={20} /></button>
          <button type="button" className="ov-b pct" onClick={() => setZoom(1)} aria-label="Vừa chiều ngang" title="Vừa chiều ngang">{Math.round(zoom * 100)}%</button>
          <button type="button" className="ov-b" onClick={() => setZoom((z) => clamp(+(z + 0.25).toFixed(2), 0.5, 4))} aria-label="Phóng to"><Plus size={20} /></button>
        </>}
        <span className="flex-1" />
        {canDownload && <button type="button" className="ov-b txt" onClick={() => void dl()}><Download size={19} /><span>Tải xuống</span></button>}
        {supported && <button type="button" className="ov-b" onClick={() => setFull(!full)} aria-label={full ? 'Thu nhỏ khung' : 'Toàn màn hình'} title={full ? 'Thu nhỏ khung' : 'Toàn màn hình'}>{full ? <Minimize2 size={20} /> : <Maximize2 size={20} />}</button>}
      </div>}
      <div ref={scroller} className={clsx('ov-body', 'k-' + kind)} style={styleH}>{body}</div>
      {canDownload && !thumb && (err || tooBig || !supported) && <div className="ov-foot"><button type="button" className="ov-b txt pri" onClick={() => void dl()}><Download size={19} /><span>Tải xuống</span></button></div>}
    </div>)
}

function Notice({ icon, text }: { icon: 'q' | 'e'; text: string }) {
  return <div className="ov-note">{icon === 'e' ? <AlertCircle size={30} /> : <FileQuestion size={30} strokeWidth={1.5} />}<div>{text}</div></div>
}
