// Tấm trượt "Mẫu câu hỏi" ở khung chat: chọn mẫu đã duyệt (có ô tìm) -> điền các ô {{...}} -> "Gửi cho trợ lý" đưa lời dặn vào khung chat.
// Dùng GET /items?type=prompt&status=approved và GET /items/:id; luật ô điền dùng chung với trang soạn (lib/promptDraft).
import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Loader2, Search, Send } from 'lucide-react'
import { get } from '../lib/api'
import { extractVars, fillText, hintFor, missingVars, valOf } from '../lib/promptDraft'
import { useBackClose } from '../lib/useBackClose'
import type { ItemDetail } from '../lib/types'

interface Row { id: number; title: string; summary?: string | null; excerpt?: string | null }

export default function PromptSheet({ onClose, onUse }: { onClose: () => void; onUse: (text: string) => void }) {
  useBackClose(onClose, true)
  const [q, setQ] = useState('')
  const [rows, setRows] = useState<Row[] | null>(null)
  const [pick, setPick] = useState<{ title: string; content: string } | null>(null)
  const [loading, setLoading] = useState(false)
  const [vals, setVals] = useState<Record<string, string>>({})
  const [err, setErr] = useState('')

  useEffect(() => {
    if (pick) return
    let on = true
    const h = setTimeout(() => {
      get<{ items: Row[] }>('/items', { type: 'prompt', status: 'approved', limit: 30, sort: 'updated', ...(q.trim() ? { q: q.trim() } : {}) })
        .then((r) => { if (on) { setRows(r.items || []); setErr('') } }).catch(() => { if (on) { setRows([]); setErr('Chưa tải được danh sách. Bạn thử lại sau nhé.') } })
    }, q ? 300 : 0)
    return () => { on = false; clearTimeout(h) }
  }, [q, pick])

  async function choose(r: Row) {
    if (loading) return
    setLoading(true); setErr('')
    try {
      const d = await get<ItemDetail>(`/items/${r.id}`)
      setVals({}); setPick({ title: d.title || r.title, content: String(d.content || '') })
    } catch { setErr('Chưa mở được mẫu này. Bạn thử lại sau nhé.') } finally { setLoading(false) }
  }

  const names = useMemo(() => (pick ? extractVars(pick.content) : []), [pick])
  const text = pick ? fillText(pick.content, vals, (n) => hintFor(n).label) : ''
  const lack = pick ? missingVars(pick.content, vals) : []

  return (
    <div className="fc-sheet-wrap ps-wrap">
      <div className="fc-sheet-back" onClick={onClose} />
      <div className="fc-sheet ps-sheet" role="dialog" aria-modal="true" aria-label="Mẫu câu hỏi">
        <div className="fc-sheet-h">
          {pick ? <button type="button" onClick={() => setPick(null)} aria-label="Quay lại danh sách" style={{ display: 'flex', alignItems: 'center', gap: 6 }}><ArrowLeft size={18} />Mẫu</button> : <b>Mẫu câu hỏi</b>}
          {pick && <b className="ps-title">{pick.title}</b>}
          <button type="button" onClick={onClose}>Đóng</button>
        </div>
        {!pick ? (
          <>
            <div className="ps-search"><Search size={18} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm mẫu câu hỏi" aria-label="Tìm mẫu câu hỏi" /></div>
            <div className="fc-sheet-b ps-list" role="listbox">
              {rows === null && <div className="ps-empty"><Loader2 size={18} className="animate-spin" /></div>}
              {rows && rows.length === 0 && <div className="ps-empty">{err || (q ? 'Không có mẫu nào khớp.' : 'Chưa có mẫu câu hỏi nào được duyệt.')}</div>}
              {rows?.map((r) => <button key={r.id} type="button" role="option" aria-selected={false} onClick={() => void choose(r)} disabled={loading}><span><b>{r.title}</b>{(r.summary || r.excerpt) && <small className="ps-sum">{String(r.summary || r.excerpt).replace(/^(Vai trò|Nhiệm vụ)\s*:\s*/i, '')}</small>}</span></button>)}
            </div>
          </>
        ) : (
          <>
            <div className="ps-form">
              {names.map((n) => {
                const h = hintFor(n)
                return (
                  <label key={n}>{h.label}
                    {h.long
                      ? <textarea rows={3} value={vals[n] || ''} onChange={(e) => setVals({ ...vals, [n]: e.target.value })} placeholder={h.example} />
                      : <input value={vals[n] || ''} onChange={(e) => setVals({ ...vals, [n]: e.target.value })} placeholder={h.example} />}
                  </label>)
              })}
              <div className="ps-prev" aria-label="Lời dặn sẽ gửi">{text}</div>
              {lack.length > 0 && <div className="ps-lack" role="status">Còn thiếu: <b>{lack.map((n) => hintFor(n).label).join(', ')}</b></div>}
            </div>
            <div className="ps-foot">
              <button type="button" className="ps-send" disabled={lack.length > 0} onClick={() => { if (!lack.length) onUse(text) }}><Send size={18} />Gửi cho trợ lý</button>
            </div>
          </>
        )}
      </div>
    </div>)
}
