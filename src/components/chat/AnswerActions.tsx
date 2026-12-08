import { useState } from 'react'
import { Check, Copy, FilePlus2, ListChecks, MoreHorizontal, RotateCcw, Square, Volume2 } from 'lucide-react'
import { speak, stopSpeak, useCanSpeak } from '../../field/speak'
import { aiActionErrorText, requestAiAction, viText, type AiActionBrief } from '../../lib/aiActions'
import { blockToMarkdown, checklistKey, loadTicks, saveTicks, safeBlocks } from '../../lib/blocks'
import { useAuth } from '../../store/auth'
import { useChat, type Msg } from '../../store/chat'
import { toast } from '../../store/ui'
import { ChatActionCards } from '../AiActionCard'
import { Sheet } from './Sheet'
import { ExportItems, exportable } from './ExportActions'

// Chữ thường: [doc:ID] đổi thành "(tài liệu #ID)"
const plain = (t: string) => t.replace(/\s*\[doc:\d+(?:\s*[,;]\s*(?:doc:)?\d+)*\]/g, '').trim() // bản sao chép không lộ mã tài liệu
// Các khối (checklist, các bước, bảng, số liệu) cũng thành Markdown; checklist giữ trạng thái đã tick của anh/chị
const blocksMd = (m: Msg) => safeBlocks(m.ans?.blocks).map((b) => blockToMarkdown(b, b.type === 'checklist' ? loadTicks(checklistKey(m.question, b), b.items.length) : undefined)).join('\n\n')
/** Câu trả lời đầy đủ dạng Markdown: câu dẫn + mọi khối. Dùng cho "Sao chép" và "Soạn thành tài liệu nháp". */
export const answerMarkdown = (m: Msg) => [plain(m.text), plain(blocksMd(m))].filter(Boolean).join('\n\n')
// Câu trả lời thành nội dung tài liệu: thêm danh sách nguồn
const toDraft = (m: Msg) => {
  const src = (m.ans?.sources || []).map((s) => `- ${s.title} (tài liệu #${s.id})`)
  return [answerMarkdown(m), ...(src.length ? ['', '## Nguồn', ...src] : [])].join('\n')
}
// Vai trò được tạo tài liệu nháp của mình (quyền item:propose)
const PROPOSERS = ['reader', 'contributor', 'moderator', 'admin']
const titleOf = (q: string) => { const t = q.replace(/\s+/g, ' ').trim().replace(/[?？]+$/, ''); return (t.length > 120 ? `${t.slice(0, 119)}…` : t) || 'Ghi chú từ trợ lý' }

/**
 * Nút hành động dưới câu trả lời hỏi đáp: "Sao chép" (cả khối, dạng Markdown) và "Soạn thành tài liệu nháp" (tạo ngay nháp riêng của anh/chị qua /ai-actions).
 * Câu trả lời của Agent không có nút nháp vì Agent tự đề xuất việc (thẻ hiện ngay dưới câu trả lời).
 */
export function AnswerMore({ m }: { m: Msg }) {
  const role = useAuth((s) => s.user?.role)
  const feats = useChat((s) => s.status?.features)
  const off = useChat((s) => s.status?.features_off)
  const [made, setMade] = useState<AiActionBrief[]>([])
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)
  const ans = m.ans
  if (!ans || m.err || ans.level_blocked) return null
  const hasBlocks = safeBlocks(ans.blocks).length > 0
  const canDraft = Boolean(m.question && !ans.agentName && !ans.web && !ans.localFile && !ans.analysis && !ans.insufficient_info && role && PROPOSERS.includes(role)
    && !(feats && !feats.includes('agent_actions')) && !off?.includes('agent_actions') && answerMarkdown(m).length >= 40)
  const checks0 = safeBlocks(ans.blocks).some((b) => b.type === 'checklist')
  const canExport = exportable(m, answerMarkdown(m))
  if (!canDraft && !checks0 && !canExport) return null
  async function draft() {
    setBusy(true)
    try {
      const title = titleOf(m.question!)
      const r = await requestAiAction({ type: 'create_draft', payload: { title, content: toDraft(m) }, summary: `Soạn câu trả lời “${title.slice(0, 80)}” thành tài liệu nháp`, reason: 'Anh/chị bấm "Soạn thành tài liệu nháp" dưới câu trả lời' })
      setMade((x) => [...x, { id: r.id, type: r.type, status: r.status, summary: r.summary, link: r.link }])
      if (r.status === 'done') toast.ok('Đã lưu thành tài liệu nháp của anh/chị')
      else if (r.error) toast.warn(viText(r.error))
    } catch (e) { toast.error(aiActionErrorText(e)) } finally { setBusy(false) }
  }
  const drafted = made.some((x) => x.status === 'done')
  // Nút lưu đổi tên theo dạng câu trả lời: checklist → "Lưu checklist", các bước → "Lưu các bước", còn lại → "Soạn nháp"
  const kinds = safeBlocks(ans.blocks).map((b) => b.type)
  const saveLabel = kinds.includes('checklist') ? 'Lưu checklist' : kinds.includes('steps') ? 'Lưu các bước' : kinds.includes('table') ? 'Lưu bảng' : 'Soạn nháp'
  const checks = safeBlocks(ans.blocks).filter((b): b is Extract<ReturnType<typeof safeBlocks>[number], { type: 'checklist' }> => b.type === 'checklist')
  const ticksOf = (b: (typeof checks)[number]) => loadTicks(checklistKey(m.question, b), b.items.length)
  const anyTick = checks.some((b) => ticksOf(b).size > 0)
  const resetTicks = () => { checks.forEach((b) => { saveTicks(checklistKey(m.question, b), new Set()) }); window.dispatchEvent(new Event('blk-ticks-reset')); setOpen(false) }
  const copyList = async () => { setOpen(false); try { await navigator.clipboard.writeText(checks.map((b) => blockToMarkdown(b, ticksOf(b), 'text')).join('\n\n')); toast.ok('Đã sao chép danh sách') } catch { toast.error('Không sao chép được') } }
  const item = (icon: React.ReactNode, label: string, fn: () => void, disabled?: boolean) => <button type="button" role="menuitem" className="sh-act" disabled={disabled} onClick={fn}>{icon}{label}</button>
  return (
    <>
      <button type="button" className="ans-btn tiny" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label="Thêm thao tác với câu trả lời" title="Thêm"><MoreHorizontal size={17} /></button>
      {open && (
        <Sheet title="Câu trả lời này" onClose={() => setOpen(false)}>
          <div className="sh-acts" role="menu">
            {checks.length > 0 && item(<ListChecks size={17} />, 'Sao chép danh sách', () => void copyList())}
            {checks.length > 0 && item(<RotateCcw size={17} />, 'Bỏ tick hết', resetTicks, !anyTick)}
            {canExport && <ExportItems m={m} markdown={answerMarkdown(m)} onStart={() => setOpen(false)} />}
            {canDraft && !drafted && item(<FilePlus2 size={17} />, busy ? 'Đang lưu…' : saveLabel, () => { setOpen(false); void draft() }, busy)}
          </div>
        </Sheet>)}
      {made.length > 0 && <div className="basis-full w-full"><ChatActionCards actions={made} /></div>}
    </>)
}

const copyable = (m: Msg) => {
  const a = m.ans
  if (!a || m.err || a.level_blocked || a.insufficient_info || a.analysis || a.web) return false
  return (m.text || "").trim().length >= 40 || safeBlocks(a.blocks).length > 0
}

/** Biểu tượng sao chép cả câu trả lời (Markdown) */
export function CopyAnswer({ m }: { m: Msg }) {
  const [done, setDone] = useState(false)
  if (!copyable(m)) return null
  const copy = async () => {
    try { await navigator.clipboard.writeText(answerMarkdown(m)); setDone(true); setTimeout(() => setDone(false), 1500) } catch { toast.error('Không sao chép được') }
  }
  return <button type="button" className="ans-btn tiny" onClick={() => void copy()} title="Sao chép" aria-label="Sao chép câu trả lời">{done ? <Check size={16} /> : <Copy size={16} />}</button>
}

/** Biểu tượng đọc to câu trả lời; bấm lần nữa để dừng. Máy không đọc được thì ẩn. */
export function SpeakAnswer({ m }: { m: Msg }) {
  const can = useCanSpeak()
  const [on, setOn] = useState(false)
  if (!can || !copyable(m)) return null
  const toggle = () => {
    if (on) { stopSpeak(); setOn(false); return }
    const text = answerMarkdown(m).replace(/\(tài liệu #\d+\)/g, '')
    setOn(speak(text, () => setOn(false)))
  }
  return <button type="button" className="ans-btn tiny" onClick={toggle} title={on ? 'Dừng đọc' : 'Đọc to'} aria-label={on ? 'Dừng đọc' : 'Đọc to câu trả lời'} aria-pressed={on}>{on ? <Square size={14} /> : <Volume2 size={16} />}</button>
}
