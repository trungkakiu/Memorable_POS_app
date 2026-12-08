import { useEffect, useMemo } from 'react'
import clsx from 'clsx'
import { Brain } from 'lucide-react'
import { useChat } from '../../store/chat'

// Chọn trợ lý chuyên trách của công ty (do quản trị tạo) ngay trong khung hỏi đáp. Không có trợ lý nào thì không hiện gì.
// Trợ lý chỉ đọc lĩnh vực của nó, và người hỏi vẫn chỉ thấy tài liệu mình có quyền.
let lastLoad = 0
const REFRESH_MS = 60 * 1000

export function useCompanyAssistants() {
  const agents = useChat((s) => s.agents)
  const loadAgents = useChat((s) => s.loadAgents)
  useEffect(() => {
    if (Date.now() - lastLoad < REFRESH_MS) return
    lastLoad = Date.now()
    void loadAgents()
  }, [loadAgents])
  return useMemo(() => agents.filter((a) => a.visibility === 'company'), [agents])
}

export function AssistantPicker() {
  const list = useCompanyAssistants()
  const agentId = useChat((s) => s.agentId)
  const selectAgent = useChat((s) => s.selectAgent)
  if (!list.length) return null
  return (
    <label className={clsx('flex items-center gap-2 mb-2 text-[11px]')}>
      <span className="inline-flex items-center gap-1 font-bold text-muted shrink-0"><Brain size={12} />Hỏi trợ lý</span>
      <select className="select !py-1 !text-xs flex-1 min-w-0 max-sm:!min-h-[44px]" aria-label="Chọn trợ lý chuyên trách" value={agentId ?? ''} onChange={(e) => selectAgent(e.target.value ? Number(e.target.value) : null)}>
        <option value="">Trợ lý chung của công ty</option>
        {list.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
      </select>
    </label>)
}

/** Câu hỏi gợi ý của trợ lý đang chọn; hiện khi chưa có tin nhắn nào. */
export function AssistantStarters() {
  const agent = useChat((s) => s.agents.find((a) => a.id === s.agentId))
  const empty = useChat((s) => s.msgs.length === 0)
  const ask = useChat((s) => s.ask)
  const busy = useChat((s) => s.busy)
  const qs = agent && agent.visibility === 'company' ? agent.starter_questions || [] : []
  if (!empty || !qs.length) return null
  return (
    <div className="mt-2 flex flex-wrap gap-1.5" aria-label="Câu hỏi gợi ý">
      {qs.map((q) => <button key={q} type="button" disabled={busy} className="rounded-full border border-line bg-brand-50 px-2.5 py-1 text-[11.5px] max-sm:min-h-[44px] max-sm:px-3.5 font-semibold text-brand-fg-strong cursor-pointer hover:bg-brand-100 text-left" onClick={() => void ask(q)}>{q}</button>)}
    </div>)
}
