// Ô chọn "Sổ tay › Chương": tấm hai cấp (sổ tay → chương), tìm nhanh, tạo sổ tay / chương mới ngay trong tấm.
import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import clsx from 'clsx'
import { BookMarked, Check, ChevronDown, ChevronLeft, ChevronRight, Plus, Search, X } from 'lucide-react'
import { ApiError, post } from '../../lib/api'
import { RBook, bookPath, useBookTree } from '../../lib/runbookBooks'
import { toast } from '../../store/ui'
import { useSheetBack } from './useSheetBack'

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').replace(/\s+/g, ' ').trim().toLowerCase()

export default function BookPicker({ value, onChange, invalid }: { value: number | null; onChange: (id: number | null) => void; invalid?: boolean }) {
  const { books, error, reload } = useBookTree()
  const [open, setOpen] = useState(false)
  const [narrow, setNarrow] = useState(() => window.matchMedia('(max-width: 699px)').matches)
  const [level, setLevel] = useState<number | null>(null) // sổ tay đang mở ở cấp 2
  const [q, setQ] = useState('')
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [dup, setDup] = useState<RBook | null>(null)
  const [busy, setBusy] = useState(false)
  const path = bookPath(books, value)
  useEffect(() => { const mq = window.matchMedia('(max-width: 699px)'); const f = () => setNarrow(mq.matches); mq.addEventListener('change', f); return () => mq.removeEventListener('change', f) }, [])
  const close = () => { setOpen(false); setLevel(null); setQ(''); setAdding(false); setName(''); setDup(null) }
  useSheetBack(open, close)

  const cur = books?.find((b) => b.id === level) || null
  const pick = (id: number) => { onChange(id); close() }
  const selBook = (b: RBook) => value === b.id || !!b.chapters?.some((c) => c.id === value)
  const flat = useMemo(() => {
    const k = norm(q); if (!k || !books) return []
    return books.flatMap((b) => [b, ...(b.chapters || [])]).filter((x) => norm(x.title).includes(k))
  }, [q, books])
  const searchable = (books?.length ?? 0) > 5 || (books || []).some((b) => (b.chapters?.length ?? 0) > 5)

  async function create() {
    const title = name.trim()
    if (title.length < 2) return toast.warn('Hãy gõ tên (ít nhất 2 chữ).')
    const siblings = cur ? cur.chapters || [] : books || []
    const same = siblings.find((b) => norm(b.title) === norm(title))
    if (same) { setDup(same); return }
    setBusy(true)
    try {
      const r = await post<RBook>('/runbook-books', { title, parent_id: cur?.id || undefined })
      await reload()
      toast.ok(cur ? 'Đã tạo chương mới' : 'Đã tạo sổ tay mới')
      pick(r.id)
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) { await reload(); const f = (cur ? cur.chapters || [] : books || []).find((b) => norm(b.title) === norm(title)); if (f) setDup(f); else toast.error(e.full) }
      else toast.error(e instanceof ApiError ? e.full : 'Chưa tạo được. Thử lại nhé.')
    } finally { setBusy(false) }
  }
  const add = (
    adding
      ? <div className="rbk-addrow">
        <input className="input" autoFocus value={name} maxLength={150} placeholder={cur ? 'Tên chương, ví dụ: Lỗi nhiệt' : 'Tên sổ tay, ví dụ: Máy sấy'} aria-label={cur ? 'Tên chương mới' : 'Tên sổ tay mới'}
          onFocus={(e) => { const t = e.currentTarget; window.setTimeout(() => t.scrollIntoView({ block: 'center' }), 300) }}
          onChange={(e) => { setName(e.target.value); setDup(null) }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void create() } if (e.key === 'Escape') { setAdding(false); setName(''); setDup(null) } }} />
        <button type="button" className="btn" disabled={busy} onClick={() => void create()}>Tạo</button>
        <button type="button" className="btn outline" onClick={() => { setAdding(false); setName(''); setDup(null) }}>Hủy</button>
        {dup && <div className="rbk-dupmsg" role="alert">Đã có {cur ? 'chương' : 'sổ tay'} này. <button type="button" className="rbk-link" onClick={() => pick(dup.id)}>Chọn “{dup.title}”</button></div>}
      </div>
      : <button type="button" className="rbk-add" onClick={() => { setAdding(true); setName(''); setDup(null) }}><Plus size={16} aria-hidden />{cur ? 'Chương mới' : 'Sổ tay mới'}</button>)

  const optRow = (b: RBook, label: string, sub?: string, chapter?: boolean) => (
    <button key={b.id} type="button" role="option" aria-selected={value === b.id} className={clsx('rbk-opt', chapter && 'ch', value === b.id && 'on')} onClick={() => pick(b.id)}>
      <span className="nm">{label}{sub && <small>{sub}</small>}</span>{value === b.id && <Check size={16} aria-hidden />}
    </button>)

  const panel = (
    <div className="rbk-sheetp" onClick={(e) => { if (e.target === e.currentTarget) close() }}>
      <div className="rbk-pop" role="dialog" aria-label="Chọn sổ tay">
        <div className="rbk-pop-h">
          {cur ? <button type="button" className="rbk-ic" onClick={() => { setLevel(null); setAdding(false); setDup(null) }} aria-label="Quay lại danh sách sổ tay"><ChevronLeft size={20} /></button> : null}
          <b>{cur ? cur.title : 'Chọn sổ tay'}</b>
          <button type="button" className="rbk-ic" onClick={close} aria-label="Đóng"><X size={18} /></button>
        </div>
        {!cur && searchable && <label className="rbk-pop-s"><Search size={16} aria-hidden /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm sổ tay hoặc chương" aria-label="Tìm sổ tay hoặc chương" /></label>}
        <div className="rbk-pop-l">
          {error && <div className="rbk-err">{error}</div>}
          {!books && !error && <div className="rbk-hint">Đang tải…</div>}
          {!cur && q.trim() && (flat.length === 0 ? <div className="rbk-hint">Không thấy. Xóa chữ tìm để xem hết.</div>
            : flat.map((b) => optRow(b, b.title, b.parent_id ? bookPath(books, b.id).text : undefined)))}
          {!cur && !q.trim() && books?.map((b) => b.is_default
            ? optRow(b, b.title)
            : (
              <button key={b.id} type="button" className={clsx('rbk-opt', selBook(b) && 'on')} onClick={() => { setLevel(b.id); setAdding(false); setDup(null) }}>
                <span className="nm">{b.title}</span>
                <span className="meta">{b.chapters?.length ? `${b.chapters.length} chương` : `${b.runbook_count} hướng dẫn`}{selBook(b) && <Check size={16} aria-hidden />}<ChevronRight size={16} aria-hidden /></span>
              </button>))}
          {cur && (<>
            {optRow(cur, 'Đặt thẳng vào sổ tay này')}
            {(cur.chapters || []).map((c) => optRow(c, c.title, undefined, true))}
          </>)}
        </div>
        {!q.trim() && (cur ? !cur.is_default : true) && <div className="rbk-pop-f">{add}</div>}
      </div>
    </div>)

  return (
    <div className="rbk-pick">
      <button type="button" className={clsx('rbk-pick-btn', invalid && 'bad')} aria-expanded={open} aria-haspopup="dialog" onClick={() => { if (open) close(); else { setOpen(true); const b = books?.find((x) => x.id === value || x.chapters?.some((c) => c.id === value)); setLevel(b && !b.is_default && b.chapters?.length ? b.id : null) } }}>
        <BookMarked size={16} aria-hidden />
        <span className={clsx('t', !path.text && 'ph')}>{path.text ? path.text.split(' › ').map((p, i, a) => <span key={i}>{p}{i < a.length - 1 && <em> › </em>}</span>) : 'Chưa xếp'}</span>
        <ChevronDown size={16} aria-hidden />
      </button>
      {open && (narrow ? createPortal(panel, document.body) : <><div className="rbk-back" onClick={close} aria-hidden />{panel}</>)}
    </div>)
}
