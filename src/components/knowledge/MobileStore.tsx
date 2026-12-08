// Kho tri thức trên điện thoại (rộng tối đa 600px), làm theo kiểu ứng dụng chứ không thu nhỏ bản máy tính:
//   Màn đầu: ô tìm + danh sách 5 kho dạng dòng (tên, số tài liệu, công tắc "Trợ lý dùng" cho Quản trị viên). Bấm kho để vào danh sách.
//   Danh sách: mỗi tài liệu một dòng (tên tối đa 2 dòng, một dòng phụ ngắn, nút "⋯"), tải thêm; nút "Lọc" mở tấm trượt từ đáy; nút "Chọn"
//   (hoặc nhấn giữ một dòng) vào chế độ chọn nhiều với thanh thao tác ở đáy; nút "+" nổi để tải lên. Không cây thư mục, không bảng nhiều cột.
// Địa chỉ: ?kho=all|business|document|runbook|prompt & loai & q & space_id & status & ai & updated_before. Không có ?kho là màn đầu.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Bot, Check, ChevronRight, FilterX, Library, ListChecks, MoreVertical, Plus, Search, SlidersHorizontal, X } from 'lucide-react'
import clsx from 'clsx'
import { createPortal } from 'react-dom'
import { get, useGet } from '../../lib/api'
import { can } from '../../lib/permissions'
import { useAuth } from '../../store/auth'
import { dt, STATUS_LABEL, TYPE_LABEL } from '../../lib/format'
import { num } from '../../lib/format'
import { friendlyName } from '../../lib/friendlyName'
import type { ItemRow } from '../../lib/types'
import { useIsOfficial } from '../Knowledge'
import { itemState } from '../../pages/ItemsParts'
import { readable } from '../overview/HomeBlocks'
import { MoreMenu } from '../ui'
import UploadHub from '../upload/UploadHub'
import KhoStrip from './KhoStrip'
import BulkBar from './BulkBar'
import BulkJobBar from './BulkJobBar'
import Switch from './Switch'
import KnowledgeSets from './KnowledgeSets'
import { KHO_LIST, isLoai, legacyKho, type Kho, type KhoCounts, type Loai } from './kho'
import { bulkWithConfirm } from '../../lib/bulkItems'
import { toggleAiGroup, type AiScopeOverview } from '../../lib/aiScope'

interface Resp { items: ItemRow[]; total: number; page: number; pages: number }
const PAGE = 20
const FKEYS = ['space_id', 'status', 'ai', 'updated_before'] as const

export default function MobileStore() {
  const nav = useNavigate()
  const role = useAuth((s) => s.user?.role)
  const { spaces } = useAuth()
  const admin = can(role, 'admin')
  const [sp, setSp] = useSearchParams()
  const old = legacyKho(sp.get('kho'), sp.get('loai'))
  const kho: Kho | null = old.kho
  const loai: Loai | null = kho === 'business' && isLoai(old.loai) ? old.loai : null
  const q = sp.get('q') || ''
  const f = { space_id: sp.get('space_id') || '', status: sp.get('status') || '', ai: sp.get('ai') || '', updated_before: sp.get('updated_before') || '' }
  const nFilters = FKEYS.filter((k) => f[k]).length
  const bo = admin && sp.get('bo') === '1'

  const counts = useGet<KhoCounts>('/drive/scopes')
  const scope = useGet<AiScopeOverview>('/ai-scope', {}, admin)
  const aiOff = useMemo(() => (scope.data ? Object.fromEntries(scope.data.kho.map((k) => [k.ref, k.off])) : undefined), [scope.data])

  const patch = (p: Record<string, string | null>, push = true) => {
    const n = new URLSearchParams(sp)
    for (const [k, v] of Object.entries(p)) { if (v) n.set(k, v); else n.delete(k) }
    setSp(n, { replace: !push })
  }

  // ---- danh sách (nối trang)
  const [rows, setRows] = useState<ItemRow[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState(false)
  const [tick, setTick] = useState(0)
  const seq = useRef(0)
  const listKey = JSON.stringify([kho, loai, q, f, tick])
  const params = useMemo(() => ({ ...Object.fromEntries(Object.entries(f).filter(([, v]) => v)), q: q || undefined, kho: kho && kho !== 'all' ? kho : undefined, loai: loai || undefined }), [listKey]) // eslint-disable-line
  const fetchPage = useCallback(async (p: number) => {
    const id = ++seq.current
    setLoading(true); setErr(false)
    try {
      const r = await get<Resp>('/items', { ...params, page: p, limit: PAGE })
      if (id !== seq.current) return
      setRows((cur) => (p === 1 ? r.items : [...cur, ...r.items])); setTotal(r.total); setPage(p)
    } catch { if (id === seq.current) setErr(true) } finally { if (id === seq.current) setLoading(false) }
  }, [params])
  useEffect(() => { if (kho) { setRows([]); void fetchPage(1) } }, [fetchPage, kho])

  // ---- chọn nhiều
  const [selecting, setSelecting] = useState(false)
  const [picked, setPicked] = useState<Map<number, boolean>>(new Map())
  const [allMatch, setAllMatch] = useState(false)
  useEffect(() => { setPicked(new Map()); setAllMatch(false) }, [listKey])
  const exitSelect = () => { setSelecting(false); setPicked(new Map()); setAllMatch(false) }
  useEffect(() => { if (!kho) exitSelect() }, [kho])
  const toggleOne = (r: ItemRow) => { setAllMatch(false); setPicked((m) => { const n = new Map(m); if (n.has(r.id)) n.delete(r.id); else n.set(r.id, !!r.ai_excluded); return n }) }
  const pageAll = rows.length > 0 && rows.every((r) => picked.has(r.id))
  const matchFilter = useMemo(() => ({ ...Object.fromEntries(Object.entries(f).filter(([, v]) => v)), ...(q ? { q } : {}), ...(kho && kho !== 'all' ? { kho } : {}), ...(loai ? { loai } : {}) }), [listKey]) // eslint-disable-line
  const count = allMatch ? total : picked.size
  const allOff = allMatch ? f.ai === 'off' : picked.size > 0 && [...picked.values()].every(Boolean)
  const refreshAll = () => { void counts.reload(); void scope.reload(); setTick((n) => n + 1) }

  // ---- tấm lọc từ đáy, tải lên
  const [sheet, setSheet] = useState(false)
  const [hub, setHub] = useState(false)
  const [aiSheet, setAiSheet] = useState(false)
  const [qText, setQText] = useState(q)
  useEffect(() => { setQText(q) }, [q])
  const submitSearch = (e: React.FormEvent) => { e.preventDefault(); const t = qText.trim(); if (kho) patch({ q: t || null }, false); else patch({ kho: 'all', q: t || null }) }

  if (bo) return <div className="ms"><KnowledgeSets onBack={() => patch({ bo: null })} onChanged={refreshAll} /></div>

  // ================= Màn đầu =================
  if (!kho) {
    return (
      <div className="ms">
        <header className="ms-top">
          <h1>Kho tri thức</h1>
          <MoreMenu label="" triggerClass="btn outline icon ms-more" icon={<MoreVertical size={18} />} items={[
            { label: 'Bật/tắt trợ lý theo kho', icon: <Bot size={15} />, hidden: !admin || !aiOff, onClick: () => setAiSheet(true) },
            { label: 'Bộ tri thức', icon: <Library size={15} />, hidden: !admin, onClick: () => patch({ bo: '1' }) },
            { label: 'Lô tải gần đây', onClick: () => nav('/lo-tai-len') },
          ]} />
        </header>
        <form className="ms-search" onSubmit={submitSearch} role="search">
          <Search size={18} aria-hidden />
          <input type="search" value={qText} onChange={(e) => setQText(e.target.value)} placeholder="Tìm tài liệu" aria-label="Tìm tài liệu" enterKeyHint="search" />
        </form>
        <KhoStrip kho="all" loai={null} counts={counts.data} onKho={(k) => patch({ kho: k, loai: null })} onLoai={() => undefined}
          aiOff={admin ? aiOff : undefined} hideCurrent list />
        {admin && scope.data && <button type="button" className="ms-set" onClick={() => patch({ bo: '1' })}><Library size={16} aria-hidden /><span>Bộ tri thức</span><b>{scope.data.active_set.name}</b><ChevronRight size={16} aria-hidden /></button>}
        {admin && <BulkJobBar onChanged={refreshAll} />}
        {can(role, 'upload') && <Fab onClick={() => setHub(true)} />}
        {hub && <UploadHub onClose={() => { setHub(false); refreshAll() }} />}
        {aiSheet && aiOff && <KhoAiSheet off={aiOff} counts={counts.data} onClose={() => setAiSheet(false)} onToggle={(k, on) => void toggleAiGroup('kho', k, on, refreshAll)} />}
      </div>)
  }

  // ================= Danh sách một kho =================
  const label = KHO_LIST.find((k) => k.key === kho)?.label || 'Kho'
  const clearFilters = () => patch({ space_id: null, status: null, ai: null, updated_before: null }, false)
  return (
    <div className={clsx('ms', selecting && 'sel')}>
      <header className="ms-top lst">
        <button type="button" className="ms-back" onClick={() => patch({ kho: null, loai: null, q: null, space_id: null, status: null, ai: null, updated_before: null })} aria-label="Về danh sách kho"><ArrowLeft size={22} aria-hidden /></button>
        <h1>{label}</h1>
        {admin && <button type="button" className={clsx('ms-chip', selecting && 'on')} onClick={() => (selecting ? exitSelect() : setSelecting(true))}><ListChecks size={16} aria-hidden />{selecting ? 'Xong' : 'Chọn'}</button>}
        <button type="button" className={clsx('ms-chip', nFilters > 0 && 'on')} onClick={() => setSheet(true)}><SlidersHorizontal size={16} aria-hidden />Lọc{nFilters ? ` (${nFilters})` : ''}</button>
      </header>
      <form className="ms-search sticky" onSubmit={submitSearch} role="search">
        <Search size={18} aria-hidden />
        <input type="search" value={qText} onChange={(e) => setQText(e.target.value)} onBlur={() => { if (qText.trim() !== q) patch({ q: qText.trim() || null }, false) }} placeholder={`Tìm trong ${label.toLowerCase()}`} aria-label="Tìm tài liệu" enterKeyHint="search" />
        {qText && <button type="button" className="ms-clear" aria-label="Xóa chữ tìm" onClick={() => { setQText(''); patch({ q: null }, false) }}><X size={16} aria-hidden /></button>}
      </form>
      {kho === 'business' && (
        <div className="ms-chips" role="group" aria-label="Loại nghiệp vụ">
          {[{ key: null as Loai | null, label: 'Tất cả', n: counts.data?.kho_counts?.business }, { key: 'process' as Loai | null, label: 'Quy trình', n: counts.data?.business_kinds?.process }, { key: 'rule' as Loai | null, label: 'Quy tắc', n: counts.data?.business_kinds?.rule },
            { key: 'knowledge' as Loai | null, label: 'Kiến thức chuyên môn', n: counts.data?.business_kinds?.knowledge }, { key: 'table' as Loai | null, label: 'Bảng tra cứu', n: counts.data?.business_kinds?.table }].map((l) => (
            <button key={l.key ?? 'all'} type="button" className={clsx('kh-chip', loai === l.key && 'on')} aria-pressed={loai === l.key} onClick={() => patch({ loai: l.key }, false)}>{l.label}<i>{l.n === undefined ? '…' : num(l.n)}</i></button>))}
        </div>)}
      {admin && aiOff && !selecting && (
        <div className="ms-kai"><span>Trợ lý dùng kho này</span><Switch checked={!aiOff[kho]} label={`Trợ lý dùng ${label}`} onChange={(on) => void toggleAiGroup('kho', kho, on, refreshAll)} /></div>)}
      {admin && <BulkJobBar onChanged={refreshAll} />}
      {nFilters > 0 && <div className="ms-active"><span>Đang lọc: {num(total)} kết quả</span><button type="button" onClick={clearFilters}><FilterX size={14} aria-hidden />Xóa lọc</button></div>}
      {selecting && pageAll && !allMatch && total > rows.length && <div className="bk-banner">Đã chọn {num(rows.length)} tài liệu.<button type="button" onClick={() => setAllMatch(true)}>Chọn tất cả {num(total)} kết quả khớp lọc</button></div>}
      {selecting && allMatch && <div className="bk-banner">Đang chọn tất cả {num(total)} kết quả khớp lọc.<button type="button" onClick={() => { setAllMatch(false); setPicked(new Map()) }}>Bỏ chọn</button></div>}

      <ul className="ms-list" aria-label="Danh sách tài liệu">
        {rows.map((r) => <Row key={r.id} it={r} admin={admin} selecting={selecting} on={allMatch || picked.has(r.id)}
          onPick={() => toggleOne(r)} onStartSelect={() => { if (admin) { setSelecting(true); toggleOne(r) } }} onOpen={() => nav(`/items/${r.id}`)} onChanged={refreshAll} />)}
      </ul>
      {!loading && !err && rows.length === 0 && <p className="ms-empty">Không có tài liệu nào{nFilters || q ? ' khớp bộ lọc' : ''}.</p>}
      {err && <p className="ms-empty">Chưa tải được. <button type="button" className="ms-link" onClick={() => void fetchPage(1)}>Thử lại</button></p>}
      {loading && <p className="ms-empty">Đang tải…</p>}
      {!loading && rows.length < total && <button type="button" className="btn outline ms-more-btn" onClick={() => void fetchPage(page + 1)}>Tải thêm ({num(total - rows.length)} còn lại)</button>}

      {selecting && (allMatch || picked.size > 0) && <BulkBar sel={allMatch ? { filter: matchFilter } : { ids: [...picked.keys()] }} count={count} byFilter={allMatch} allOff={allOff} archivedView={f.status === 'archived'} onClear={exitSelect} onDone={refreshAll} />}
      {!selecting && can(role, 'upload') && <Fab onClick={() => setHub(true)} />}
      {hub && <UploadHub start={kho === 'business' ? 'bizmenu' : kho === 'document' ? 'docmenu' : kho === 'runbook' ? 'runbook' : undefined} onClose={() => { setHub(false); refreshAll() }} />}
      {sheet && <FilterSheet f={f} admin={admin} spaces={spaces} total={total} onClose={() => setSheet(false)} onApply={(v) => { patch(v, false); setSheet(false) }} />}
    </div>)
}

/** Nút "+" nổi: nằm ngoài khung trang (khung có hiệu ứng làm position:fixed lệch khi trang dài). */
function Fab({ onClick }: { onClick: () => void }) {
  return createPortal(<button type="button" className="ms-fab" onClick={onClick} aria-label="Tải lên"><Plus size={26} aria-hidden /></button>, document.body)
}

function Row({ it, admin, selecting, on, onPick, onStartSelect, onOpen, onChanged }: { it: ItemRow; admin: boolean; selecting: boolean; on: boolean; onPick: () => void; onStartSelect: () => void; onOpen: () => void; onChanged: () => void }) {
  const st = itemState(it, useIsOfficial(it.id))
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const longed = useRef(false)
  const down = () => { longed.current = false; if (!admin || selecting) return; timer.current = setTimeout(() => { longed.current = true; onStartSelect() }, 480) }
  const up = () => { if (timer.current) clearTimeout(timer.current) }
  const click = () => { if (longed.current) { longed.current = false; return } if (selecting) onPick(); else onOpen() }
  const sub = [TYPE_LABEL[it.type] || '', st.label, it.updated_at ? dt(it.updated_at, false) : ''].filter(Boolean).join(' · ')
  return (
    <li className={clsx('mr', on && 'on')}>
      {selecting && <button type="button" className={clsx('mr-chk', on && 'on')} role="checkbox" aria-checked={on} aria-label={`Chọn ${it.title}`} onClick={onPick}>{on && <Check size={16} aria-hidden />}</button>}
      <button type="button" className="mr-main" onClick={click} onPointerDown={down} onPointerUp={up} onPointerLeave={up} onPointerCancel={up} onContextMenu={(e) => { if (admin) e.preventDefault() }}>
        <span className="mr-t">{readable(it.title, it.summary)}</span>
        <span className="mr-s">{sub}{(it.ai_excluded || it.ai_blocked_by) && <em className="bk-aioff">Trợ lý không dùng</em>}</span>
        {it.owner?.name && <span className="mr-o">{friendlyName(it.owner.name)}{it.space?.name ? ` · ${it.space.name}` : ''}</span>}
      </button>
      {!selecting && (admin ? <MoreMenu label="" triggerClass="mr-dots" icon={<MoreVertical size={20} />} items={[
        { label: 'Mở', onClick: onOpen },
        { label: it.ai_excluded ? 'Bật lại cho trợ lý' : 'Tắt khỏi trợ lý', onClick: () => void bulkWithConfirm({ ids: [it.id] }, it.ai_excluded ? 'ai_on' : 'ai_off', undefined, onChanged).then((d) => { if (d) onChanged() }) },
        { label: it.status === 'archived' ? 'Khôi phục' : 'Lưu trữ', danger: it.status !== 'archived', onClick: () => void bulkWithConfirm({ ids: [it.id] }, it.status === 'archived' ? 'restore' : 'archive', undefined, onChanged).then((d) => { if (d) onChanged() }) },
      ]} /> : <ChevronRight className="mr-go" size={18} aria-hidden />)}
    </li>)
}

/** Tấm trượt từ đáy: bật / tắt "Trợ lý dùng" cho từng kho (Quản trị viên). Tắt kho lớn thì hiện hộp xác nhận kèm số tài liệu. */
function KhoAiSheet({ off, counts, onClose, onToggle }: { off: Record<string, boolean>; counts?: KhoCounts; onClose: () => void; onToggle: (k: Kho, on: boolean) => void }) {
  return createPortal(
    <div className="fs-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="fs" role="dialog" aria-modal="true" aria-label="Bật tắt trợ lý theo kho">
        <div className="fs-grab" aria-hidden />
        <div className="fs-head"><b>Trợ lý dùng kho nào?</b><button type="button" className="ms-x" onClick={onClose} aria-label="Đóng"><X size={20} aria-hidden /></button></div>
        <ul className="fs-kho">
          {KHO_LIST.map((k) => (
            <li key={k.key}>
              <span className="fs-kho-t"><b>{k.label}</b><small>{(k.key === 'all' ? counts?.total : counts?.kho_counts?.[k.key]) ?? '…'} tài liệu</small></span>
              <Switch checked={!off[k.key]} label={`Trợ lý dùng ${k.label}`} onChange={(on) => onToggle(k.key, on)} />
            </li>))}
        </ul>
        <p className="fs-note">Tắt thì nhân viên vẫn xem được tài liệu, chỉ trợ lý không dùng để trả lời.</p>
      </div>
    </div>, document.body)
}

function FilterSheet({ f, admin, spaces, total, onClose, onApply }: { f: Record<string, string>; admin: boolean; spaces: { id: number; name: string }[]; total: number; onClose: () => void; onApply: (v: Record<string, string | null>) => void }) {
  const [v, setV] = useState({ ...f })
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [onClose])
  const set = (k: string, x: string) => setV((c) => ({ ...c, [k]: x }))
  const n = Object.values(v).filter(Boolean).length
  return createPortal(
    <div className="fs-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="fs" role="dialog" aria-modal="true" aria-label="Lọc tài liệu">
        <div className="fs-grab" aria-hidden />
        <div className="fs-head"><b>Lọc{n ? ` (${n})` : ''}</b><button type="button" className="ms-x" onClick={onClose} aria-label="Đóng"><X size={20} aria-hidden /></button></div>
        <div className="fs-body">
          <label className="field"><span>Lĩnh vực</span><select className="select" value={v.space_id} onChange={(e) => set('space_id', e.target.value)}><option value="">Mọi lĩnh vực</option>{spaces.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
          <label className="field"><span>Trạng thái</span><select className="select" value={v.status} onChange={(e) => set('status', e.target.value)}><option value="">Tất cả (trừ đã lưu trữ)</option>{Object.entries(STATUS_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          {admin && <div className="field"><span>Trợ lý</span>
            <div className="fs-seg" role="group" aria-label="Trợ lý">{[['', 'Tất cả'], ['on', 'Đang dùng'], ['off', 'Đã tắt']].map(([k, l]) => <button key={k} type="button" className={clsx(v.ai === k && 'on')} aria-pressed={v.ai === k} onClick={() => set('ai', k)}>{l}</button>)}</div></div>}
          <label className="field"><span>Cập nhật trước ngày</span><input className="input" type="date" value={v.updated_before} onChange={(e) => set('updated_before', e.target.value)} /></label>
        </div>
        <div className="fs-foot">
          <button type="button" className="btn outline" onClick={() => setV({ space_id: '', status: '', ai: '', updated_before: '' })} disabled={!n}>Xóa lọc</button>
          <button type="button" className="btn" onClick={() => onApply({ space_id: v.space_id || null, status: v.status || null, ai: v.ai || null, updated_before: v.updated_before || null })}>Xem kết quả{n ? '' : ` (${num(total)})`}</button>
        </div>
      </div>
    </div>, document.body)
}
