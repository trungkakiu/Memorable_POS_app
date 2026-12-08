// Khối "Dành cho bạn" ở trang chủ: tối đa 5 dòng, mỗi dòng một mục. Gồm việc đang làm dở trên máy này, bắt buộc đọc, bài nháp, tài liệu mới hợp phòng ban.
import { useNavigate } from 'react-router-dom'
import { BellRing, FilePen, FileText, PlayCircle, Sparkles } from 'lucide-react'
import { useWorkspace } from './workspace'
import { trackHome, useForYou } from '../lib/home'

const ICON = { required: BellRing, draft: FilePen, new: Sparkles, updated: FileText } as const
const MAX = 5

export default function ForYou() {
  const nav = useNavigate()
  const runs = useWorkspace((s) => s.runs)
  const data = useForYou()
  const doing = Object.values(runs).sort((a, b) => b.at - a.at).slice(0, 2)
  const rows = [
    ...doing.map((r) => ({ key: `run${r.itemId}`, Ico: PlayCircle, title: r.title, note: `Làm tiếp ${Object.keys(r.results).length}/${r.total}`, warn: false, to: `/items/${r.itemId}?resume=1`, id: r.itemId })),
    ...(data?.items || []).map((x) => ({ key: `${x.kind}${x.id}`, Ico: ICON[x.kind], title: x.title, note: x.note, warn: x.kind === 'required', to: x.kind === 'draft' ? `/items/${x.id}` : x.kind === 'required' ? `/items/${x.id}?run=1` : `/items/${x.id}`, id: x.id })),
  ].slice(0, MAX)
  if (!rows.length) return null
  return (
    <section aria-label="Dành cho bạn" data-testid="for-you">
      <h2 className="rd-home-h">Dành cho bạn</h2>
      <div className="rd-worklist one">
        {rows.map((r) => (
          <button key={r.key} onClick={() => { trackHome('foryou_click', r.id); nav(r.to) }}>
            <r.Ico size={18} /><span className="t">{r.title}</span><span className={`s ${r.warn ? 'warn' : 'accent'}`}>{r.note}</span>
          </button>))}
      </div>
    </section>)
}
