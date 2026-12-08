// Cách làm việc cho khối Sản xuất: danh sách hướng dẫn làm theo từng bước, chữ to, có ô tìm.
import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { BookOpenCheck, ListOrdered, Loader2, Search } from 'lucide-react'
import { ApiError, get } from '../lib/api'
import type { ItemRow } from '../lib/types'
import type { RBRow } from '../lib/runbookBooks'
import SearchChips from '../components/SearchChips'
import { isPathReleased, useReleaseStage } from '../lib/releaseStage'
import { useAuth } from '../store/auth'

export default function FieldGuides() {
  const nav = useNavigate()
  const [sp] = useSearchParams()
  const [q, setQ] = useState(sp.get('q') || '')
  const role = useAuth((s) => s.user?.role)
  const stage = useReleaseStage((s) => s.stage)
  const preview = useReleaseStage((s) => s.adminPreview)
  const canAsk = isPathReleased('/hoi', role, stage, preview) // chỉ nhắc "Hỏi" khi có nút Hỏi
  const [rows, setRows] = useState<ItemRow[] | null>(null)
  const [rbs, setRbs] = useState<RBRow[]>([])
  const [err, setErr] = useState('')
  useEffect(() => {
    const h = setTimeout(() => {
      // Quy trình (SOP) lên trước, rồi hướng dẫn xử lý sự cố
      Promise.all([
        get<{ items: ItemRow[] }>('/items', { type: 'sop', q: q.trim() || undefined, limit: 50, sort: 'title' }),
        get<{ runbooks: RBRow[] }>('/runbook-books/runbooks', { q: q.trim() || undefined }),
      ]).then(([a, b]) => { setRows(a.items); setRbs(b.runbooks); setErr('') }).catch((e) => setErr(e instanceof ApiError ? e.full : String(e)))
    }, q ? 300 : 0)
    return () => clearTimeout(h)
  }, [q])
  return (
    <div className="flex flex-col gap-5">
      <h1 className="fd-title">Cách làm việc</h1>
      <label className="fd-search"><Search size={26} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm: máy sấy, sao trà…" aria-label="Tìm hướng dẫn" /></label>
      <SearchChips field onPick={setQ} />
      {err && <div className="fd-card text-red-700">{err}</div>}
      {!rows && !err && <div className="fd-wait"><Loader2 size={30} className="animate-spin" />Đang tải…</div>}
      {rows && rows.length === 0 && rbs.length === 0 && <div className="fd-card text-center text-muted">{q ? 'Không thấy hướng dẫn nào khớp. Thử từ khác.' + (canAsk ? ' Hoặc bấm "Hỏi" để hỏi trợ lý.' : '') : 'Chưa có hướng dẫn nào.'}</div>}
      <div className="flex flex-col gap-3">
        {rows?.map((it) => (
          <button key={it.id} className="fd-guide" onClick={() => nav(`/items/${it.id}?run=1`)}>
            <ListOrdered size={30} /><span className="min-w-0 flex-1"><b>{it.title}</b>{it.summary && <small>{it.summary}</small>}</span><span className="go">Làm theo</span>
          </button>))}
      </div>
      {/* Hướng dẫn xử lý lỗi gom theo sổ tay */}
      {[...new Set(rbs.map((r) => r.book || 'Chưa xếp'))].map((bk) => (
        <section key={bk} className="flex flex-col gap-3">
          <h2 className="fd-cap">{bk}</h2>
          {rbs.filter((r) => (r.book || 'Chưa xếp') === bk).map((r) => (
            <button key={r.id} className="fd-guide" onClick={() => nav(`/items/${r.id}?run=1`)}>
              <BookOpenCheck size={30} /><span className="min-w-0 flex-1"><b>{r.title}</b>{(r.chapter || r.symptom) && <small>{[r.chapter, r.symptom].filter(Boolean).join(' · ')}</small>}</span><span className="go">Làm theo</span>
            </button>))}
        </section>))}
    </div>)
}
