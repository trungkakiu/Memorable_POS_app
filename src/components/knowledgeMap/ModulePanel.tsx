// Kho kiến thức đã chia module (API của phiên Kho tri thức: GET /knowledge-modules/map). Bấm kho thì các nơ-ron nguồn sáng lên,
// bấm module thì bay tới nơ-ron của tài liệu nguồn. Chưa có module nào (chưa chạy Agent phân loại) thì nói rõ, không để trống im lặng.
import { useEffect, useMemo, useState } from 'react'
import clsx from 'clsx'
import { Layers } from 'lucide-react'
import { get } from '../../lib/api'

export interface MCollection { id: number; name: string; description?: string | null; status?: string; modules?: number; zone?: number | null }
export interface MModule { id: number; title: string; kind: string; collection_id: number | null; item_id: number; degree?: number; cluster?: number | null; zone?: number }
export interface MLink { a: number; b: number; kind: string; weight: number }
export interface ModuleData {
  collections: MCollection[]; modules: MModule[]; documents: { id: number; title: string; space_id: number }[]
  /** Liên kết giữa module (chỉ khi người xem thấy cả hai đầu), cụm và thống kê: GET /knowledge-modules/map */
  links?: MLink[]; clusters?: { id: number; size: number; label: string; collection_id: number | null }[]
  stats?: { modules: number; collections_total?: number; links: number; isolated: number; isolated_pct: number; avg_degree: number; clusters: number; zones?: number; cross_zone_links?: number; cross_zone_pct?: number }
  /** Phân khu: vùng chủ đề lớn (tính ở máy chủ). Mỗi kho và mỗi module có `zone` */
  zones?: { id: number; label: string; collection_ids: number[]; size: number }[]
}
export interface Related { module_id: number; title: string; kind: string; kind_label: string; weight: number; reason: string | null }

/** Module liên quan của một module (kèm loại liên kết và lý do ngắn): GET /knowledge-modules/:id -> links */
export function RelatedList({ moduleId, onPick }: { moduleId: number; onPick: (id: number) => void }) {
  const [rel, setRel] = useState<Related[] | null>(null)
  useEffect(() => {
    let alive = true
    setRel(null)
    get<{ links?: Related[] }>(`/knowledge-modules/${moduleId}`).then((r) => { if (alive) setRel(r?.links || []) }).catch(() => { if (alive) setRel([]) })
    return () => { alive = false }
  }, [moduleId])
  if (rel === null) return <p className="km-rel-none">Đang tìm module liên quan…</p>
  if (!rel.length) return <p className="km-rel-none">Chưa có module liên quan.</p>
  return (
    <ul className="km-rel" aria-label="Module liên quan">
      {rel.map((r) => (
        <li key={r.module_id}>
          <button onClick={() => onPick(r.module_id)}>
            <span className="t">{r.title}</span>
            <small><b>{r.kind_label}</b>{r.reason ? ` · ${r.reason}` : ''}</small>
          </button>
        </li>))}
    </ul>)
}

const KIND: Record<string, string> = { procedure: 'Quy trình', policy: 'Quy định', spec: 'Thông số', faq: 'Hỏi đáp', concept: 'Khái niệm', other: 'Khác' }
const n0 = (x: number) => x.toLocaleString('vi-VN')

export default function ModulePanel({ data, state, collection, moduleId, onCollection, onModule }: {
  data: ModuleData | null | 'error'; state: 'loading' | 'ready'
  collection: number | 'none' | null; moduleId: number | null
  onCollection: (c: number | 'none' | null) => void; onModule: (m: MModule) => void
}) {
  const byId = useMemo(() => new Map((data && data !== 'error' ? data.modules : []).map((m) => [m.id, m])), [data])
  const [q, setQ] = useState('')
  const ok = data && data !== 'error' ? data : null
  const mods = ok ? ok.modules : []
  const cols = ok ? ok.collections.filter((c) => c.status !== 'archived') : []
  const docTitle = useMemo(() => new Map((ok ? ok.documents : []).map((d) => [d.id, d.title])), [ok])
  const counts = useMemo(() => {
    const m = new Map<number | 'none', number>()
    for (const x of mods) { const k = x.collection_id ?? 'none'; m.set(k, (m.get(k) || 0) + 1) }
    return m
  }, [mods])
  const s = q.trim().toLowerCase()
  const shown = mods.filter((m) => (collection === null || (collection === 'none' ? m.collection_id === null : m.collection_id === collection)) && (!s || m.title.toLowerCase().includes(s)))

  return (
    <section className="km-mods" aria-label="Kho kiến thức đã chia module">
      <header className="km-mods-head">
        <h2><Layers size={17} aria-hidden="true" /> Kho kiến thức</h2>
        <span>{state === 'loading' ? 'Đang tải…' : `${n0(mods.length)} module trong ${n0(cols.length)} kho${ok?.stats ? ` · ${n0(ok.stats.links)} liên kết` : ''}`}</span>
      </header>
      {data === 'error' && <p className="km-none">Chưa lấy được danh sách module. Bản đồ vẫn dùng bình thường.</p>}
      {state === 'ready' && ok && !mods.length && (
        <p className="km-none">Chưa có module nào. Khi tài liệu được xuất bản, hệ thống sẽ tự chia thành module nhỏ và xếp vào kho theo chủ đề; module sẽ hiện ở đây.</p>)}
      {mods.length > 0 && (
        <div className="km-mods-body">
          <ul className="km-cols" aria-label="Các kho">
            <li><button className={clsx(collection === null && 'on')} onClick={() => onCollection(null)}><span>Tất cả</span><small>{n0(mods.length)}</small></button></li>
            {cols.map((c) => (
              <li key={c.id}><button className={clsx(collection === c.id && 'on')} onClick={() => onCollection(c.id)} title={c.description || undefined}>
                <span>{c.name}{c.status === 'proposed' ? ' (chờ xác nhận)' : ''}</span><small>{n0(counts.get(c.id) ?? c.modules ?? 0)}</small></button></li>))}
            {(counts.get('none') || 0) > 0 && <li><button className={clsx(collection === 'none' && 'on')} onClick={() => onCollection('none')}><span>Chưa xếp kho</span><small>{n0(counts.get('none') || 0)}</small></button></li>}
          </ul>
          <div className="km-modlist">
            <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm module…" aria-label="Tìm module" />
            <ul>
              {shown.slice(0, 80).map((m) => (
                <li key={m.id}><button className={clsx(moduleId === m.id && 'on')} onClick={() => onModule(m)}>
                  <span className="t">{m.title}</span>
                  <small>{KIND[m.kind] || 'Khác'} · {docTitle.get(m.item_id) || 'tài liệu nguồn'}{m.degree ? ` · ${m.degree} liên kết` : ''}</small></button>
                  {moduleId === m.id && <RelatedList moduleId={m.id} onPick={(id) => { const t = byId.get(id); if (t) onModule(t) }} />}</li>))}
              {!shown.length && <li className="km-none">Không có module khớp.</li>}
              {shown.length > 80 && <li className="km-none">Còn {n0(shown.length - 80)} module, hãy gõ tìm để thu hẹp.</li>}
            </ul>
          </div>
        </div>)}
    </section>)
}
