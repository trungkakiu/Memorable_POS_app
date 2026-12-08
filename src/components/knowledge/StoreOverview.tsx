// Màn chọn kho của trang Kho tri thức: bảng tổng quan có số liệu. Chọn kho vẫn là việc chính (bấm khối Kho chung hoặc một thẻ kho).
// Dữ liệu một lần gọi GET /drive/scopes (máy chủ, không AI, theo quyền xem của người dùng).
import { KeyboardEvent, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import clsx from 'clsx'
import { ArrowRight, FileSpreadsheet, FileText, Layers, Search, Workflow, X } from 'lucide-react'
import { get } from '../../lib/api'
import type { ItemRow } from '../../lib/types'
import UploadLauncher from '../upload/UploadLauncher'
import { SCOPE_LABEL, type Scope } from './scope'

export interface ScopeStat {
  scope: Scope; label: string; file_count: number; official: number; pending: number; overdue: number
  last_updated_at: string | null; days_since_update: number | null; top_spaces: { id: number; name: string; count: number }[]; stale_data?: number
}
export interface Overview {
  scopes: ScopeStat[]; total: number; official: number; pending: number; overdue: number
  recent: { id: number; title: string; scope: Scope; updated_at: string }[]
  attention: { id: number; title: string; scope: Scope; reason: 'pending' | 'overdue' | 'stale'; since: string; days: number }[]
}
export type Kho = Scope | 'all'

export const SCOPE_ICON: Record<Scope, typeof Layers> = { process: Workflow, document: FileText, business: FileSpreadsheet }
const SHORT: Record<Scope, string> = { process: 'Quy trình', document: 'Tài liệu', business: 'Nghiệp vụ' }
const ORDER: Scope[] = ['process', 'document', 'business']
const fmt = (n: number) => n.toLocaleString('vi-VN')
/** Huy hiệu kho: cùng một màu ở thanh tỉ lệ, thẻ kho, danh sách và tab kho. */
export function ScopeBadge({ scope }: { scope: Scope }) {
  return <span className={clsx('ks-badge', `sc-${scope}`)}>{SHORT[scope]}</span>
}
export const ScopeDot = ({ scope }: { scope: Scope }) => <i className={clsx('ks-dot', `sc-${scope}`)} aria-hidden />

const onEnter = (fn: () => void) => (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn() } }
const ds = (q: string) => `/kho-tri-thuc?kho=all&xem=ds&${q}`

export function QuickSearch() {
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<ItemRow[] | null>(null)
  useEffect(() => {
    const kw = q.trim()
    if (kw.length < 2) { setHits(null); return }
    let on = true
    const t = setTimeout(() => { get<{ items: ItemRow[] }>('/items', { q: kw, limit: 6 }).then((r) => { if (on) setHits(r.items) }).catch(() => { if (on) setHits([]) }) }, 300)
    return () => { on = false; clearTimeout(t) }
  }, [q])
  return (
    <div className="ks-find">
      <label className="ks-search"><Search size={18} aria-hidden />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm tài liệu trong toàn kho" aria-label="Tìm tài liệu trong toàn kho" />
        {q && <button type="button" className="ks-x" aria-label="Xóa ô tìm" onClick={() => setQ('')}><X size={16} /></button>}
      </label>
      {hits && (
        <div className="ks-hits" role="listbox" aria-label="Kết quả tìm">
          {hits.length === 0 && <div className="ks-hit-empty">Không có tài liệu khớp</div>}
          {hits.map((h) => (
            <button key={h.id} type="button" role="option" className="ks-hit" onClick={() => nav(`/items/${h.id}`)}>
              <span className="ks-hit-t">{h.title}</span><span className="ks-hit-s">{h.space?.name || ''}</span>
            </button>))}
          <button type="button" className="ks-hit more" onClick={() => nav(ds(`q=${encodeURIComponent(q.trim())}`))}>Xem tất cả<ArrowRight size={15} /></button>
        </div>)}
    </div>)
}

function Card({ s, onPick }: { s: ScopeStat; onPick: () => void }) {
  const Icon = SCOPE_ICON[s.scope]
  return (
    <div role="button" tabIndex={0} className={clsx('ks-card', `sc-${s.scope}`)} onClick={onPick} onKeyDown={onEnter(onPick)} aria-label={`Vào ${SCOPE_LABEL[s.scope]}, ${fmt(s.file_count)} tài liệu`}>
      <span className="ks-card-ic" aria-hidden><Icon size={28} /></span>
      <ArrowRight size={18} className="ks-card-go" aria-hidden />
      <span className="ks-card-num">{fmt(s.file_count)}</span>
      <b className="ks-card-name">{SHORT[s.scope]}</b>
    </div>)
}

export default function StoreOverview({ data, loading, last, onPick }: { data?: Overview; loading: boolean; last: Kho | null; onPick: (k: Kho) => void }) {
  const by = Object.fromEntries((data?.scopes || []).map((s) => [s.scope, s])) as Record<Scope, ScopeStat | undefined>
  const total = data?.total ?? 0
  const num = (n?: number) => (data ? fmt(n ?? 0) : loading ? '…' : '0')
  return (
    <div className="ks-over">
      <h1 className="sr-only">Kho tri thức</h1>
      <div className="ks-top"><QuickSearch /><UploadLauncher className="btn" /></div>

      <div role="button" tabIndex={0} className={clsx('ks-all', last === 'all' && 'last')} onClick={() => onPick('all')} onKeyDown={onEnter(() => onPick('all'))} aria-label={`Vào Kho chung, ${num(total)} tài liệu`}>
        <span className="ks-all-ic" aria-hidden><Layers size={30} /></span>
        <span className="ks-all-txt"><b className="ks-all-name">Kho chung</b><span className="ks-all-n">{num(total)}<small>tài liệu</small></span></span>
        <span className="ks-all-go">Vào kho<ArrowRight size={18} /></span>
      </div>

      <div className="ks-cards">{ORDER.map((k) => by[k] && <Card key={k} s={by[k]!} onPick={() => onPick(k)} />)}</div>
      {!data && !loading && <div className="ks-note">Chưa tải được số liệu kho. Bấm một kho ở trên vẫn mở được.</div>}

    </div>)
}

