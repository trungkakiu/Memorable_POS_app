// Danh sách theo Phân khu -> Kho -> Module (mặc định trên điện thoại hoặc máy không có 3D). Mỗi cấp gập/mở được; gõ tìm thì tự mở phần khớp.
// Cùng một cách chia vùng với bản đồ 3D (zones từ máy chủ), nên danh sách và bản đồ luôn nhất quán.
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import clsx from 'clsx'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { RelatedList, type MModule, type ModuleData } from './ModulePanel'
import { KIND_LABEL } from './model'

const n0 = (x: number) => x.toLocaleString('vi-VN')
const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd')

interface ColBlock { id: number | 'none'; name: string; mods: MModule[] }
interface ZoneBlock { id: number; label: string; cols: ColBlock[]; size: number }

export default function ZoneList({ data, q, docTitle }: { data: ModuleData; q: string; docTitle: Map<number, string> }) {
  const [openZ, setOpenZ] = useState<Set<number>>(new Set())
  const [openC, setOpenC] = useState<Set<string>>(new Set())
  const [openM, setOpenM] = useState<number | null>(null)
  const [limit, setLimit] = useState<Record<string, number>>({})

  const zones: ZoneBlock[] = useMemo(() => {
    const colName = new Map(data.collections.map((c) => [c.id, c.name]))
    const out: ZoneBlock[] = []
    for (const z of data.zones || []) {
      const mine = data.modules.filter((m) => m.zone === z.id)
      const byCol = new Map<number | 'none', MModule[]>()
      for (const m of mine) { const k = m.collection_id ?? 'none'; const a = byCol.get(k); if (a) a.push(m); else byCol.set(k, [m]) }
      const cols: ColBlock[] = [...byCol.entries()].map(([id, mods]) => ({ id, name: id === 'none' ? 'Chưa xếp kho' : colName.get(id) || 'Kho kiến thức', mods }))
        .sort((a, b) => Number(a.id === 'none') - Number(b.id === 'none') || b.mods.length - a.mods.length || a.name.localeCompare(b.name, 'vi'))
      out.push({ id: z.id, label: z.label, cols, size: mine.length })
    }
    return out
  }, [data])

  const s = fold(q.trim())
  const max = Math.max(1, ...zones.map((z) => z.size))
  const toggle = <T,>(set: Set<T>, v: T): Set<T> => { const n = new Set(set); if (n.has(v)) n.delete(v); else n.add(v); return n }

  return (
    <div className="km-list km-zlist">
      {zones.map((z) => {
        const zoneHit = !!s && fold(z.label).includes(s)
        const cols = z.cols.map((c) => {
          const colHit = !!s && fold(c.name).includes(s)
          const mods = !s || zoneHit || colHit ? c.mods : c.mods.filter((m) => fold(m.title).includes(s))
          return { ...c, mods, colHit }
        }).filter((c) => !s || zoneHit || c.colHit || c.mods.length)
        if (s && !cols.length) return null
        const isOpen = openZ.has(z.id) || (!!s && cols.length > 0)
        return (
          <section key={z.id} className="km-card km-zone">
            <button className="km-card-head" aria-expanded={isOpen} onClick={() => setOpenZ((o) => toggle(o, z.id))}>
              <span className="km-card-title">{isOpen ? <ChevronDown size={16} aria-hidden="true" /> : <ChevronRight size={16} aria-hidden="true" />} {z.label}</span>
              <span className="km-bar2" aria-hidden="true"><i style={{ width: `${Math.max(3, (z.size / max) * 100)}%` }} /></span>
              <span className="km-card-n">{n0(z.cols.filter((c) => c.id !== 'none').length)} kho · {n0(z.size)} module</span>
            </button>
            {isOpen && (
              <div className="km-zcols">
                {cols.map((c) => {
                  const key = `${z.id}:${c.id}`
                  const open = openC.has(key) || (!!s && c.mods.length > 0 && !zoneHit)
                  const lim = limit[key] || 30
                  return (
                    <div key={key} className="km-zcol">
                      <button className="km-zcol-head" aria-expanded={open} onClick={() => setOpenC((o) => toggle(o, key))}>
                        {open ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />}
                        <span className="t">{c.name}</span><small>{n0(c.mods.length)}</small>
                      </button>
                      {open && (
                        <ul className="km-rows">
                          {c.mods.slice(0, lim).map((m) => (
                            <li key={m.id} className={clsx(openM === m.id && 'on')}>
                              <button className="km-mrow" aria-expanded={openM === m.id} onClick={() => setOpenM(openM === m.id ? null : m.id)}>
                                <span className="t">{m.title}</span>
                                <small>{KIND_LABEL[m.kind] || 'Khác'}{m.degree ? ` · ${m.degree} liên kết` : ''}</small>
                              </button>
                              {openM === m.id && (
                                <div className="km-mdetail">
                                  <p className="km-msrc">Tài liệu nguồn: {docTitle.get(m.item_id) || 'tài liệu nguồn'}</p>
                                  <RelatedList moduleId={m.id} onPick={(id) => setOpenM(id)} />
                                  <Link className="btn outline km-open" to={`/items/${m.item_id}`}>Mở tài liệu nguồn</Link>
                                </div>)}
                            </li>))}
                          {c.mods.length > lim && <li><button className="btn ghost" onClick={() => setLimit((l) => ({ ...l, [key]: lim + 60 }))}>Xem thêm {Math.min(60, c.mods.length - lim)} module</button></li>}
                        </ul>)}
                    </div>)
                })}
              </div>)}
          </section>)
      })}
      {s && !zones.some((z) => fold(z.label).includes(s) || z.cols.some((c) => fold(c.name).includes(s) || c.mods.some((m) => fold(m.title).includes(s)))) && <p className="km-none">Không có phân khu, kho hay module khớp.</p>}
    </div>)
}
