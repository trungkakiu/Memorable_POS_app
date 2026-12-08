import { useEffect, useState } from 'react'
import { Check, X } from 'lucide-react'
import { get } from '../lib/api'
import type { ItemRow } from '../lib/types'
import { SearchBox } from './ui'

/** Chọn một tài liệu bằng ô tìm theo tên (thay cho việc gõ số). */
export default function ItemPick({ value, onChange, status }: { value: { id: number; title: string } | null; onChange: (v: { id: number; title: string } | null) => void; status?: string }) {
  const [q, setQ] = useState('')
  const [found, setFound] = useState<ItemRow[]>([])
  const [loading, setLoading] = useState(false)
  useEffect(() => {
    if (value) return
    let alive = true
    const k = q.trim()
    setLoading(true)
    const t = setTimeout(() => {
      get<{ items: ItemRow[] }>('/items', { limit: 8, ...(status ? { status } : {}), ...(k ? { q: k } : { sort: 'updated' }) })
        .then((r) => alive && setFound(r.items || [])).catch(() => alive && setFound([])).finally(() => alive && setLoading(false))
    }, k ? 300 : 0)
    return () => { alive = false; clearTimeout(t) }
  }, [q, value, status])
  if (value) {
    return <div className="flex items-center gap-2 border border-line rounded-md px-3 py-2 bg-brand-50"><Check size={16} className="text-brand-fg-strong shrink-0" /><b className="flex-1 min-w-0 truncate">{value.title}</b>
      <button type="button" className="btn ghost sm" onClick={() => onChange(null)} aria-label="Chọn tài liệu khác"><X size={14} />Đổi</button></div>
  }
  return (
    <div className="flex flex-col gap-2">
      <SearchBox value={q} onChange={setQ} placeholder="Gõ tên tài liệu để tìm…" />
      <ul className="m-0 p-0 list-none border border-line rounded-md max-h-48 overflow-auto bg-card" aria-busy={loading}>
        {found.length === 0 && <li className="px-3 py-2 text-sm text-muted">{loading ? 'Đang tìm…' : 'Không có tài liệu nào khớp'}</li>}
        {found.map((it) => <li key={it.id}><button type="button" className="w-full text-left bg-transparent border-0 px-3 py-2 cursor-pointer hover:bg-brand-50 flex flex-col" onClick={() => onChange({ id: it.id, title: it.title })}>
          <span className="font-semibold truncate">{it.title}</span>{it.space?.name && <span className="text-xs text-muted">{it.space.name}</span>}</button></li>)}
      </ul>
    </div>)
}
