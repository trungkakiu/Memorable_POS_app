// Ô "Nghiệp vụ": tấm hai cấp (Lĩnh vực → Nghiệp vụ), tìm nhanh, "+ Thêm nghiệp vụ" ngay trong tấm, và lựa chọn mặc định "Để AI xếp".
// Điện thoại: tấm trượt từ dưới lên, nút Back (Android) đóng tấm. Dùng lại giao diện của ô chọn sổ tay (rbk-*).
import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import clsx from 'clsx'
import { Briefcase, Check, ChevronDown, ChevronLeft, ChevronRight, Plus, Search, Sparkles, X } from 'lucide-react'
import { ApiError, post } from '../../lib/api'
import { AUTO_PLACE, NghiepVu, NvSpace, Placement, SuggestedPlace, placeText, suggestText, useNghiepVuTree } from '../../lib/nghiepVu'
import { toast } from '../../store/ui'
import { useSheetBack } from '../runbook/useSheetBack'

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').replace(/\s+/g, ' ').trim().toLowerCase()

interface Props {
  value: Placement
  onChange: (p: Placement) => void
  suggestion?: SuggestedPlace | null
  /** Đang chờ máy đọc tệp để gợi ý */
  waiting?: boolean
  /** Đang ở trong một lĩnh vực cố định: bỏ cấp lĩnh vực, chỉ chọn nghiệp vụ của lĩnh vực đó */
  lockSpace?: number | null
  invalid?: boolean
  id?: string
  /** Chữ ở ô khi "Để AI xếp" mà chưa có gợi ý */
  autoLabel?: string
}

export default function BusinessPicker({ value, onChange, suggestion, waiting, lockSpace, invalid, id, autoLabel }: Props) {
  const { spaces, error, reload } = useNghiepVuTree()
  const [open, setOpen] = useState(false)
  const [narrow, setNarrow] = useState(() => window.matchMedia('(max-width: 699px)').matches)
  const [level, setLevel] = useState<number | null>(null) // lĩnh vực đang mở ở cấp 2
  const [q, setQ] = useState('')
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [dup, setDup] = useState<NghiepVu | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => { const mq = window.matchMedia('(max-width: 699px)'); const f = () => setNarrow(mq.matches); mq.addEventListener('change', f); return () => mq.removeEventListener('change', f) }, [])
  const close = () => { setOpen(false); setLevel(lockSpace ?? null); setQ(''); setAdding(false); setName(''); setDup(null) }
  useSheetBack(open, close)
  // Esc đóng tấm nhỏ thôi, không đóng luôn hộp tải lên bên dưới
  useEffect(() => {
    if (!open) return
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }
    document.addEventListener('keydown', h, true)
    return () => document.removeEventListener('keydown', h, true)
  }) // eslint-disable-line react-hooks/exhaustive-deps

  const cur: NvSpace | null = spaces?.find((s) => s.id === (lockSpace ?? level)) || null
  const choose = (p: Placement) => { onChange(p); close() }
  const flat = useMemo(() => {
    const k = norm(q); if (!k || !spaces) return []
    return spaces.flatMap((s) => s.nghiep_vu.map((b) => ({ s, b }))).filter(({ s, b }) => norm(b.name).includes(k) || norm(s.name).includes(k)).slice(0, 40)
  }, [q, spaces])
  const searchable = (spaces?.length ?? 0) > 6

  async function create() {
    const nm = name.trim()
    if (!cur) return
    if (nm.length < 2) return toast.warn('Hãy gõ tên (ít nhất 2 chữ).')
    const same = cur.nghiep_vu.find((b) => norm(b.name) === norm(nm))
    if (same) { setDup(same); return }
    setBusy(true)
    try {
      const r = await post<NghiepVu>('/nghiep-vu', { space_id: cur.id, name: nm })
      await reload()
      toast.ok('Đã thêm nghiệp vụ mới')
      choose({ auto: false, spaceId: cur.id, businessId: r.id })
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) { const fresh = await reload(); const f = fresh.find((s) => s.id === cur.id)?.nghiep_vu.find((b) => norm(b.name) === norm(nm)); if (f) setDup(f); else toast.error(e.full) }
      else toast.error(e instanceof ApiError ? e.full : 'Chưa thêm được. Thử lại nhé.')
    } finally { setBusy(false) }
  }
  const resetAdd = () => { setAdding(false); setName(''); setDup(null) }
  const add = adding
    ? <div className="rbk-addrow nv-addrow">
      <input className="input" autoFocus value={name} maxLength={150} placeholder="Ví dụ: Nhập kho" aria-label="Tên nghiệp vụ mới"
        onFocus={(e) => { const t = e.currentTarget; window.setTimeout(() => t.scrollIntoView({ block: 'center' }), 300) }}
        onChange={(e) => { setName(e.target.value); setDup(null) }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void create() } if (e.key === 'Escape') resetAdd() }} />
      <button type="button" className="btn" disabled={busy} onClick={() => void create()}>Thêm</button>
      <button type="button" className="btn outline" onClick={resetAdd}>Hủy</button>
      {dup && <div className="rbk-dupmsg" role="alert">Đã có nghiệp vụ này. <button type="button" className="rbk-link" onClick={() => choose({ auto: false, spaceId: dup.space_id, businessId: dup.id })}>Chọn “{dup.name}”</button></div>}
    </div>
    : <button type="button" className="rbk-add" onClick={() => { setAdding(true); setName(''); setDup(null) }}><Plus size={16} aria-hidden />Thêm nghiệp vụ</button>

  const sel = (sp: number, b: number | null) => !value.auto && value.spaceId === sp && value.businessId === b
  const bizRow = (b: NghiepVu, sub?: string) => (
    <button key={b.id} type="button" role="option" aria-selected={sel(b.space_id, b.id)} className={clsx('rbk-opt', 'ch', sel(b.space_id, b.id) && 'on')} onClick={() => choose({ auto: false, spaceId: b.space_id, businessId: b.id })}>
      <span className="nm">{b.name}{sub && <small>{sub}</small>}</span>
      <span className="meta">{b.created_by_ai && <em className="nv-ai">AI tạo</em>}{sel(b.space_id, b.id) && <Check size={16} aria-hidden />}</span>
    </button>)

  const panel = (
    <div className="rbk-sheetp" onClick={(e) => { if (e.target === e.currentTarget) close() }}>
      <div className="rbk-pop" role="dialog" aria-label="Chọn nghiệp vụ">
        <div className="rbk-pop-h">
          {cur && lockSpace == null ? <button type="button" className="rbk-ic" onClick={() => { setLevel(null); resetAdd() }} aria-label="Quay lại danh sách lĩnh vực"><ChevronLeft size={20} /></button> : null}
          <b>{cur ? cur.name : 'Chọn nghiệp vụ'}</b>
          <button type="button" className="rbk-ic" onClick={close} aria-label="Đóng"><X size={18} /></button>
        </div>
        {!cur && searchable && <label className="rbk-pop-s"><Search size={16} aria-hidden /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm lĩnh vực hoặc nghiệp vụ" aria-label="Tìm lĩnh vực hoặc nghiệp vụ" /></label>}
        <div className="rbk-pop-l">
          {error && <div className="rbk-err">{error}</div>}
          {!spaces && !error && <div className="rbk-hint">Đang tải…</div>}
          {!cur && !q.trim() && lockSpace == null && (
            <button type="button" role="option" aria-selected={value.auto} className={clsx('rbk-opt', value.auto && 'on')} onClick={() => choose(AUTO_PLACE)}>
              <span className="nm"><span className="nv-auto"><Sparkles size={16} aria-hidden />Để AI xếp</span>{suggestion?.space && <small>{suggestText(suggestion)}</small>}</span>
              {value.auto && <Check size={16} aria-hidden />}
            </button>)}
          {!cur && q.trim() && (flat.length === 0 ? <div className="rbk-hint">Không thấy. Xóa chữ tìm để xem hết.</div> : flat.map(({ s, b }) => bizRow(b, s.name)))}
          {!cur && !q.trim() && spaces?.map((s) => (
            <button key={s.id} type="button" className={clsx('rbk-opt', !value.auto && value.spaceId === s.id && 'on')} onClick={() => { setLevel(s.id); resetAdd() }}>
              <span className="nm">{s.name}</span>
              <span className="meta">{s.created_by_ai && <em className="nv-ai">AI tạo</em>}{s.nghiep_vu_count} nghiệp vụ{!value.auto && value.spaceId === s.id && <Check size={16} aria-hidden />}<ChevronRight size={16} aria-hidden /></span>
            </button>))}
          {cur && (<>
            <button type="button" role="option" aria-selected={sel(cur.id, null)} className={clsx('rbk-opt', sel(cur.id, null) && 'on')} onClick={() => choose({ auto: false, spaceId: cur.id, businessId: null })}>
              <span className="nm">Chưa chọn nghiệp vụ</span>{sel(cur.id, null) && <Check size={16} aria-hidden />}
            </button>
            {cur.nghiep_vu.map((b) => bizRow(b))}
            {cur.nghiep_vu.length === 0 && <div className="rbk-hint">Lĩnh vực này chưa có nghiệp vụ nào.</div>}
          </>)}
        </div>
        {!q.trim() && cur && <div className="rbk-pop-f">{add}</div>}
      </div>
    </div>)

  const picked = !value.auto ? placeText(spaces, value) : ''
  const label = value.auto
    ? (suggestion?.space ? <><span className="nv-lbl">AI xếp vào:</span> {suggestText(suggestion)}{suggestion.space.uncertain ? ' (chưa chắc)' : ''}</> : autoLabel || (waiting ? 'Để AI xếp (gợi ý hiện sau khi chọn tệp)' : 'Để AI xếp'))
    : !picked ? 'Chưa chọn nghiệp vụ' : picked.split(' › ').map((p, i, a) => <span key={i}>{p}{i < a.length - 1 && <em> › </em>}</span>)
  return (
    <div className="rbk-pick nv-pick">
      <button type="button" id={id} className={clsx('rbk-pick-btn', invalid && 'bad')} aria-expanded={open} aria-haspopup="dialog"
        onClick={() => { if (open) close(); else { setOpen(true); setLevel(lockSpace ?? (!value.auto && value.spaceId ? value.spaceId : null)) } }}>
        {value.auto ? <Sparkles size={16} aria-hidden /> : <Briefcase size={16} aria-hidden />}
        <span className={clsx('t', ((value.auto && !suggestion?.space) || !picked && !value.auto) && 'ph')}>{label}</span>
        <ChevronDown size={16} aria-hidden />
      </button>
      {open && (narrow ? createPortal(panel, document.body) : <><div className="rbk-back" onClick={close} aria-hidden />{panel}</>)}
    </div>)
}
