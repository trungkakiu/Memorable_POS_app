import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Plus, FilterX, Lock, Search, Sparkles, X } from 'lucide-react'
import UploadLauncher from '../components/upload/UploadLauncher'
import { useGet } from '../lib/api'
import { can } from '../lib/permissions'
import { dt, FRESH_LABEL, RISK_LABEL, STATUS_LABEL, TYPE_LABEL } from '../lib/format'
import type { ItemRow } from '../lib/types'
import { Empty, FilterButton, MoreMenu, PageHeader, Seg } from '../components/ui'
import { ErrorBox, Loading, Pager } from '../components/shared'
import { useIsOfficial } from '../components/Knowledge'
import { itemState, StateBadge, tagText } from './ItemsParts'
import { readable } from '../components/overview/HomeBlocks'
import { useAuth } from '../store/auth'
import { loadView, saveView } from '../lib/viewState'
import type { Scope } from '../components/knowledge/scope'

interface Resp { items: ItemRow[]; total: number; page: number; pages: number; limit: number }
const opt = (m: Record<string, string>) => Object.entries(m).map(([v, l]) => <option key={v} value={v}>{l}</option>)

/** `scope`: kho đang chọn ở trang Kho tri thức (bỏ trống là Kho chung). `embedded`: nằm trong trang Kho tri thức nên không tự vẽ tiêu đề. */
export default function Items({ scope, embedded = false }: { scope?: Scope; embedded?: boolean }) {
  const nav = useNavigate()
  const user = useAuth((s) => s.user)!
  const { spaces, tags } = useAuth()
  const [sp, setSp] = useSearchParams()
  const [page, setPage] = useState(1)
  const f = {
    type: sp.get('type') || '', status: sp.get('status') || '', space_id: sp.get('space_id') || '', risk_level: sp.get('risk_level') || '',
    freshness: sp.get('freshness') || '', tag: sp.get('tag') || '', owner_id: sp.get('owner_id') || '', is_official: sp.get('is_official') || '', sort: sp.get('sort') || 'updated',
    q: sp.get('q') || '',
  }
  // Các tham số của trang Kho tri thức (kho, cách xem) phải còn nguyên khi xóa lọc
  const keep = () => { const n = new URLSearchParams(); for (const k of ['kho', 'xem']) { const v = sp.get(k); if (v) n.set(k, v) } return n }
  const set = (k: string, v: string) => { const n = new URLSearchParams(sp); if (v) n.set(k, v); else n.delete(k); setSp(n, { replace: true }); setPage(1) }
  // Ô tìm: gõ xong 300ms mới lọc, giữ trong URL để quay lại vẫn còn
  const [kw, setKw] = useState(f.q)
  // Nhớ bộ lọc lần trước: mở Kho tri thức không kèm bộ lọc thì khôi phục; mở từ liên kết có bộ lọc riêng thì giữ nguyên
  useEffect(() => {
    if (!embedded && ![...sp.keys()].length) { const saved = loadView<string>('items'); if (saved) { const n = new URLSearchParams(saved); setSp(n, { replace: true }); setKw(n.get('q') || '') } }
  }, []) // eslint-disable-line
  useEffect(() => { if (!embedded) saveView('items', sp.toString()) }, [sp]) // eslint-disable-line
  useEffect(() => { const t = setTimeout(() => { if (kw.trim() !== f.q) set('q', kw.trim()) }, 300); return () => clearTimeout(t) }, [kw]) // eslint-disable-line
  const { data, loading, error, reload } = useGet<Resp>('/items', { ...f, q: f.q || undefined, scope, page, limit: 20 })
  const dirty = Object.entries(f).some(([k, v]) => v && !(k === 'sort' && v === 'updated'))
  const [filters, setFilters] = useState(false)
  // Các bộ lọc đang bật, mỗi cái có nút bỏ riêng: phần lọc chi tiết đang đóng vẫn thấy được
  const chips = ([
    f.q && { k: 'q', l: `Từ khóa: “${f.q}”` },
    f.status && { k: 'status', l: `Trạng thái: ${STATUS_LABEL[f.status] || f.status}` },
    f.type && { k: 'type', l: `Loại: ${TYPE_LABEL[f.type] || f.type}` },
    f.space_id && { k: 'space_id', l: `Lĩnh vực: ${spaces.find((s) => String(s.id) === f.space_id)?.name || f.space_id}` },
    f.risk_level && { k: 'risk_level', l: `Rủi ro: ${RISK_LABEL[f.risk_level] || f.risk_level}` },
    f.freshness && { k: 'freshness', l: `Hạn kiểm tra lại: ${FRESH_LABEL[f.freshness] || f.freshness}` },
    f.tag && { k: 'tag', l: `Thẻ: #${tags.find((t) => String(t.id) === f.tag)?.name || f.tag}` },
    f.owner_id && { k: 'owner_id', l: f.owner_id === String(user.id) ? 'Của tôi' : `Chủ sở hữu #${f.owner_id}` },
    f.is_official && { k: 'is_official', l: 'Bản chính thức' },
  ].filter(Boolean)) as { k: string; l: string }[]
  const statusOpts = [{ value: '', label: 'Tất cả' }, ...Object.entries(STATUS_LABEL).map(([value, label]) => ({ value, label }))]

  return (
    <div className="flex flex-col gap-4">
      {(() => {
        const actions = can(user.role, 'upload') ? <>
          <UploadLauncher start={scope} />
          {can(user.role, 'write') && <MoreMenu items={[
            { label: 'Dán văn bản để AI soạn', icon: <Sparkles size={15} />, onClick: () => nav('/import-knowledge') },
            { label: 'Tạo thủ công', icon: <Plus size={15} />, onClick: () => nav('/items/new') },
          ]} />}
        </> : undefined
        // Trong trang Kho tri thức: nút nằm ngay hàng chọn cách xem, không thêm tiêu đề
        return embedded ? (actions ? <div className="flex justify-end gap-2 flex-wrap">{actions}</div> : null) : <PageHeader title="Kho tri thức" actions={actions} />
      })()}
      <div className="card !p-4 flex flex-col gap-3">
      <div className="flex items-center gap-3 flex-wrap it-bar">
        <label className="search-box flex-1 min-w-[240px]"><Search size={17} /><input className="input" value={kw} onChange={(e) => setKw(e.target.value)} placeholder="Tìm theo tên hoặc tóm tắt…" aria-label="Tìm tài liệu" /></label>
        <select className="select !w-auto" aria-label="Lọc theo lĩnh vực" value={f.space_id} onChange={(e) => set('space_id', e.target.value)}><option value="">Mọi lĩnh vực</option>{spaces.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
        <FilterButton open={filters} onToggle={() => setFilters(!filters)} count={chips.filter((c) => !['q', 'space_id', 'status', 'owner_id', 'is_official'].includes(c.k)).length} />
        {dirty && <button className="btn ghost sm" onClick={() => { setSp(keep()); setKw(''); setPage(1) }}><FilterX size={14} />Xóa lọc</button>}
      </div>
      {/* Lọc nhanh luôn hiện: trạng thái, của tôi, bản chính thức; còn lại nằm trong "Lọc thêm" */}
      <div className="it-quick" role="group" aria-label="Lọc nhanh">
        <div className="it-seg"><Seg sm value={f.status} onChange={(v) => set('status', v)} options={statusOpts} /></div>
        <label className="it-pick" title="Chỉ tài liệu của bạn"><input type="checkbox" checked={f.owner_id === String(user.id)} onChange={(e) => set('owner_id', e.target.checked ? String(user.id) : '')} />Của tôi</label>
        <label className="it-pick" title="Chỉ tài liệu đã được xác nhận là bản chính thức"><input type="checkbox" checked={f.is_official === 'true'} onChange={(e) => set('is_official', e.target.checked ? 'true' : '')} />Bản chính thức</label>
      </div>
      {filters && <>
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3 items-end">
        <div className="field"><label>Loại</label><select className="select" value={f.type} onChange={(e) => set('type', e.target.value)}><option value="">Tất cả</option>{opt(TYPE_LABEL)}</select></div>
        <div className="field"><label>Mức rủi ro</label><select className="select" value={f.risk_level} onChange={(e) => set('risk_level', e.target.value)}><option value="">Tất cả</option>{opt(RISK_LABEL)}</select></div>
        <div className="field"><label>Hạn kiểm tra lại</label><select className="select" value={f.freshness} onChange={(e) => set('freshness', e.target.value)}><option value="">Tất cả</option>{opt(FRESH_LABEL)}</select></div>
        <div className="field"><label>Thẻ</label><select className="select" value={f.tag} onChange={(e) => set('tag', e.target.value)}><option value="">Tất cả</option>{tags.map((t) => <option key={t.id} value={t.id}>#{t.name}</option>)}</select></div>
        <div className="field"><label>Sắp xếp</label><select className="select" value={f.sort} onChange={(e) => set('sort', e.target.value)}><option value="updated">Mới cập nhật</option><option value="title">Tiêu đề A→Z</option><option value="next_review">Hạn kiểm tra lại</option></select></div>
      </div></>}
      {chips.length > 0 && (
        <div className="flex gap-2 flex-wrap items-center text-xs"><span className="text-muted font-semibold">Đang lọc:</span>
          {chips.map((c) => <button key={c.k} className="inline-flex items-center gap-1 rounded-md bg-brand-50 text-brand-800 border border-brand-200 px-2.5 py-1 font-semibold cursor-pointer hover:bg-brand-100" title="Bỏ bộ lọc này" onClick={() => { if (c.k === 'q') setKw(''); set(c.k, '') }}>{c.l}<X size={12} /></button>)}
        </div>)}
      </div>

      <ErrorBox error={error} onRetry={reload} />
      {/* Máy tính: bảng gọn mỗi hàng 2 dòng (tiêu đề + lĩnh vực/thẻ); điện thoại: thẻ, không cuộn ngang */}
      <div className="tbl-wrap ls-table">
        <table className="tbl ls-tbl">
          <thead><tr><th>Tài liệu</th><th>Trạng thái</th><th>Chủ sở hữu</th><th>Hạn kiểm tra lại</th><th>Cập nhật</th></tr></thead>
          <tbody>
            {loading && !data && <tr><td colSpan={5}><Loading /></td></tr>}
            {data && data.items.length === 0 && <tr><td colSpan={5}><Empty text="Không có mục nào khớp bộ lọc" /></td></tr>}
            {data?.items.map((it) => <Row key={it.id} it={it} onOpen={() => nav(`/items/${it.id}`)} />)}
          </tbody>
        </table>
      </div>
      <div className="ls-cards" aria-label="Danh sách tài liệu">
        {loading && !data && <Loading />}
        {data && data.items.length === 0 && <Empty text="Không có mục nào khớp bộ lọc" />}
        {data?.items.map((it) => <Card key={it.id} it={it} onOpen={() => nav(`/items/${it.id}`)} />)}
      </div>
      {data && <Pager page={data.page} pages={data.pages} total={data.total} onPage={setPage} />}
    </div>
  )
}

function SubLine({ it }: { it: ItemRow }) {
  const tg = tagText(it.tags)
  const parts = [it.data_kind === 'business' ? 'Nghiệp vụ' : it.type !== 'document' ? TYPE_LABEL[it.type] : '', it.space?.name || ''].filter(Boolean).join(' · ')
  return (
    <div className="ls-sub" title={[parts, tg.all].filter(Boolean).join(' · ')}>
      {parts}{tg.text && <span className="ls-tags">{parts ? ' · ' : ''}{tg.text}</span>}
    </div>)
}

function Row({ it, onOpen }: { it: ItemRow; onOpen: () => void }) {
  const st = itemState(it, useIsOfficial(it.id))
  return (
    <tr className="clickable" onClick={onOpen}>
      <td className="ls-title-cell">
        <a className="ls-title" href={`#/items/${it.id}`} title={it.title} onClick={(e) => { if (e.ctrlKey || e.metaKey) e.stopPropagation(); else e.preventDefault() }}>
          {it.sensitivity_level === 'restricted' && <Lock size={13} aria-label="Hạn chế" />}{readable(it.title, it.summary)}</a>
        <SubLine it={it} />
      </td>
      <td><StateBadge {...st} /></td>
      <td className="ls-owner">{it.owner?.name}</td>
      <td className="whitespace-nowrap">{dt(it.next_review_date, false)}</td>
      <td className="whitespace-nowrap text-muted">{dt(it.updated_at)}</td>
    </tr>)
}

function Card({ it, onOpen }: { it: ItemRow; onOpen: () => void }) {
  const st = itemState(it, useIsOfficial(it.id))
  return (
    <button type="button" className="ls-card" onClick={onOpen}>
      <span className="ls-card-top">
        <span className="ls-card-title">{it.sensitivity_level === 'restricted' && <Lock size={13} aria-label="Hạn chế" />}{readable(it.title, it.summary)}</span>
        <StateBadge {...st} />
      </span>
      <SubLine it={it} />
      <span className="ls-card-meta">{[it.owner?.name, it.updated_at && `cập nhật ${dt(it.updated_at, false)}`, it.next_review_date && `kiểm tra lại ${dt(it.next_review_date, false)}`].filter(Boolean).join(' · ')}</span>
    </button>)
}
