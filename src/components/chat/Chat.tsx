import { useAnchorScroll } from './useAnchorScroll'
import { BubbleBoundary } from './BubbleBoundary'
import { AiDownEscape } from './AiDownEscape'
import { ClipboardEvent, DragEvent, KeyboardEvent, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import clsx from 'clsx'
import {
  Globe, Layers, FileText, AlertCircle, AlertTriangle, Check, Mic, Bot, CheckCircle2, Eye, ExternalLink, Plus, Wrench, FileUp, Info, Loader2, Maximize2, Minimize2, Paperclip, Send, ShieldCheck, Sparkles, Trash2, UploadCloud, X, RotateCcw,
} from 'lucide-react'
import { fromBrowserFile, isAiVisionName, pickLocalFiles, UPLOAD_MB } from '../../lib/api'
import { bytes as fmtBytes, dt, FILE_ICON, FRESH_LABEL, KNOWLEDGE_LABEL, TOOL_LABEL, TRUST_LABEL, TYPE_LABEL } from '../../lib/format'
import { KIND_LABEL, extOf, kindOf } from '../../lib/preview'
import { can } from '../../lib/permissions'
import { useAuth } from '../../store/auth'
import { AskMode, ChatFile, MODE_FEATURE, MODE_HINT, MODE_LABEL, Msg, WEB_SCOPE_LABEL, WebScope, getChatBytes, useChat } from '../../store/chat'
import { WebBlock, WebText } from '../WebAnswer'
import { toast } from '../../store/ui'
import { UserMsgTools } from './UserMsgTools'
import { AttachImage, AttachStrip, LocalThumb } from '../Attachments'
import { FileSource, PreviewModal } from '../FileViewer'
import { Md } from '../shared'
import { Pill, Seg } from '../ui'
import { ConflictList, FileAskBlock, MemoryUsed, PolicySelect } from '../Knowledge'
import { TIER_LABEL, TIER_TONE } from '../../lib/format'
import { LimitedList } from '../ShowMore'
import { AnswerFeedback } from './AnswerFeedback'
import { AssistantPicker, AssistantStarters } from './AssistantPicker'
import { DocSuggestions, LevelBlockedCard } from './LevelBlocked'
import { DATA_TOOL_LABEL } from '../../lib/format'
import { InsufficientActions, canAskExpert } from './AskExpert'
import { AnswerBlocks } from './AnswerBlocks'
import { ClarifyCard } from './ClarifyCard'
import { FillCard } from './FillCard'
import { routeLine } from '../knowledge/scope'
import { blocksText } from '../../lib/blocks'
import { ChatActionCards } from '../AiActionCard'
import { Sheet } from './Sheet'
import { Recorder, startRecorder, sttError, transcribeFile } from '../../lib/stt'
import { VoiceWave, useVoiceWave } from '../ui/VoiceWave'
import Thinking from './Thinking'
import { HistoryButton, NewChatButton, discardChat } from './ChatThreads'
import { ProcedureCard } from './ProcedureCard'
import { FileCards, filesOf } from './FileCard'
import { DocCard } from './DocCard'
import { WebDocCards, webDocsOf } from './WebDocCards'
import { bulletize, isVerified, cleanCites, AnswerBar, CiteProvider, FollowChips, citeOrder } from './AnswerParts'
import { TASK_MAX } from '../../lib/instruction'

const STARTERS = ['Quy trình sấy gồm những bước nào?', 'Tiêu chuẩn đóng gói sản phẩm là gì?', 'Tài liệu nào đang đến hạn kiểm tra lại?']
const routeItemId = (p: string) => { const m = /^\/items\/(\d+)/.exec(p); return m ? Number(m[1]) : undefined }

/** Tệp đính kèm trong tin nhắn của người dùng: ảnh → thumbnail, loại khác → thẻ; bấm để xem trước. */
function ChatFileChip({ msgId, index, f, onOpen }: { msgId: number; index: number; f: ChatFile; onOpen: (s: FileSource) => void }) {
  const bytes = getChatBytes(msgId, index)
  const image = kindOf(f.name) === 'image'
  const open = () => { if (bytes) onOpen({ type: 'local', name: f.name, bytes }); else if (f.attId) onOpen({ type: 'att', id: f.attId, name: f.name, size: f.size }) }
  const canOpen = !!bytes || !!f.attId
  return (
    <button className={clsx('relative border rounded-lg overflow-hidden bg-card/95 text-left', canOpen ? 'cursor-pointer hover:shadow' : 'cursor-default', f.status === 'error' ? 'border-red-300' : 'border-white/40')}
      title={f.status === 'error' ? `${f.name} — lỗi: ${f.error}` : `${f.name} — bấm để xem trước`} onClick={open} style={{ color: '#1c2030' }}>
      {image ? (bytes ? <LocalThumb file={{ name: f.name, size: f.size, bytes }} className="w-20 h-20" /> : f.attId ? <AttachImage id={f.attId} className="w-20 h-20 object-cover" /> : <span className="w-20 h-20 grid place-items-center text-2xl">🖼️</span>)
        : <span className="flex items-center gap-2 px-2.5 py-2 max-w-[200px]"><span className="text-xl">{FILE_ICON[extOf(f.name)] || '📎'}</span>
          <span className="min-w-0"><span className="block text-xs font-bold truncate">{f.name}</span><span className="block text-[10.5px] text-muted">{KIND_LABEL[kindOf(f.name)]} · {fmtBytes(f.size)}</span></span></span>}
      <span className="absolute top-1 right-1 bg-card rounded-sm p-0.5 shadow-sm">
        {f.status === 'saving' ? <Loader2 size={12} className="animate-spin text-brand-fg" /> : f.status === 'saved' ? <CheckCircle2 size={12} className="text-green-600" /> : <AlertCircle size={12} className="text-red-600" />}</span>
    </button>)
}

/** Có huy hiệu nào đáng hiện không (chế độ khác mặc định, trợ lý, tệp, đã xác minh, không đủ thông tin, AI đọc ảnh/PDF). */
const statusPills = (m: Msg) => {
  const a = m.ans
  if (!a) return false
  return Boolean(a.analysis || (a.task || (a.mode && a.mode !== 'documents' && !a.agentName)) || a.fileChat || (a.insufficient_info && !a.level_blocked && !(m.question && canAskExpert(a))))
}
const fmtTokens = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1).replace('.', ',')}k` : String(n))
const toolText = (t: { tool: string; args?: Record<string, unknown> }) => {
  if (t.tool === 'data_tools') { const a = t.args || {}; return `${DATA_TOOL_LABEL[String(a.tool)] || String(a.tool || 'tra nhanh')}${a.id ? ` (tài liệu #${String(a.id)})` : ''}` }
  const v = Object.values(t.args || {}).join(', ')
  return `${TOOL_LABEL[t.tool] || t.tool}${v ? `: ${v}` : ''}`
}

/** Câu hỏi của người dùng ngay trước tin báo lỗi, để nút "Thử lại" gửi lại đúng câu đó. */
const retryQuestion = (msgs: Msg[], i: number) => { for (let j = i - 1; j >= 0; j--) { if (msgs[j].role === 'user') return msgs[j].text || '' } return '' }

export function Messages({ msgs, busy, onOpenItem, onPick, onAsk, compact }: { msgs: Msg[]; busy: boolean; onOpenItem: (id: number) => void; onPick: (q: string) => void; onAsk: (q: string, mode: AskMode) => void; compact?: boolean }) {
  const end = useRef<HTMLDivElement>(null)
  const feats = useChat((s) => s.status?.features)
  const companyAssistant = useChat((s) => s.agents.some((a) => a.id === s.agentId && a.visibility === 'company')) // đang chọn trợ lý công ty: chỉ hiện câu gợi ý của trợ lý
  const [view, setView] = useState<FileSource | null>(null)
  useAnchorScroll(end, msgs.length, busy)
  const convKey = useChat((s) => (s.agentId && s.convId ? `${s.agentId}:${s.convId}` : ''))
  useEffect(() => { if (convKey) void useChat.getState().restoreClarify() }, [convKey]) // eslint-disable-line
  const lastAi = msgs.reduce((r, x, i) => (x.role === 'ai' ? i : r), -1)
  const { pathname } = useLocation()
  const itemId = routeItemId(pathname)
  const starters = itemId ? [`Tóm tắt nội dung tài liệu #${itemId} và các lưu ý quan trọng`, ...STARTERS.slice(0, 2)] : STARTERS

  if (msgs.length === 0) return (
    <div className="m-auto text-center flex flex-col items-center gap-2 py-2 w-full">
      <div><div className="font-extrabold text-ink">Em có thể giúp gì cho anh/chị?</div>
        <div className="text-xs text-muted mt-1 max-w-[340px] mx-auto">Trả lời chỉ dựa trên các mục anh/chị được xem; mục “Hạn chế” không gửi cho AI. Có thể <b>kéo thả hoặc dán tệp, ảnh</b> để hỏi về chúng.</div></div>
      {!companyAssistant && <div className="flex flex-col gap-2 w-full max-w-[420px]">{starters.map((x) => <button key={x} className="cat-chip" onClick={() => onPick(x)}>{x}</button>)}</div>}
    </div>)

  return (
    <>
      {msgs.map((m0, mi) => { const m: Msg = m0.text == null ? { ...m0, text: '' } : m0; return m.role === 'sys' ? (
        <div key={m.id} className="rounded-lg border border-brand-200 bg-card px-3 py-2.5 text-[12.5px] flex items-start gap-2 shadow-sm">
          <Info size={15} className="text-brand-fg shrink-0 mt-0.5" /><div className="flex-1 leading-snug">{m.note === 'newthread' ? <>{m.text.split(' · ')[0]}<button type="button" className="ct-note-link" onClick={() => window.dispatchEvent(new Event('chat:open-history'))}>Đoạn cũ ở Lịch sử</button></> : m.text}
            {m.itemId && <div className="mt-1.5"><button className="btn outline sm" onClick={() => onOpenItem(m.itemId!)}><ExternalLink size={12} />Mở tài liệu #{m.itemId}</button></div>}</div>
        </div>
      ) : m.role === 'user' ? (
        <div key={m.id} className="msg user"><div className="flex flex-col items-end gap-1.5 min-w-0 max-w-[88%]">
          {m.files && m.files.length > 0 && <div className="flex gap-2 flex-wrap justify-end">{m.files.map((f, i) => <ChatFileChip key={i} msgId={m.id} index={i} f={f} onOpen={setView} />)}</div>}
          {m.text && <div className="bubble u" style={{ maxWidth: '100%' }}>{m.text}</div>}
          {m.text && <UserMsgTools text={m.text} disabled={busy} onAgain={() => onAsk(m.text, m.mode ?? 'documents')} />}
        </div></div>
      ) : (
        <CiteProvider key={m.id} m={m}><BubbleBoundary><div className="msg ai">
          <div className="flex flex-col gap-2 min-w-0 w-full">
            {/* Avatar của Agent nằm riêng một dòng; "Đã xác minh" chỉ khi câu trả lời bám nguồn đã kiểm */}
            <div className="msg-who-s"><span className="av-s"><Bot size={11} /></span>{m.ans?.agentName || 'Trợ lý'}</div>
            {m.lost ? <div className="ans-lost" role="status"><span>{m.lostText || 'Câu trả lời chưa về vì trang đã được tải lại.'}</span><button type="button" className="ans-lost-btn" disabled={busy} onClick={() => void useChat.getState().retryLost(m.id)}><RotateCcw size={15} />{m.lostText ? 'Thử lại' : 'Hỏi lại'}</button></div> : m.err ? <div className="bubble err">{m.err}{mi === msgs.length - 1 && /tạm ngừng|tạm nghỉ/.test(m.err) && <AiDownEscape question={retryQuestion(msgs, mi)} variant="admin" />}{(() => { const q = retryQuestion(msgs, mi); return q && mi === msgs.length - 1 ? <div className="mt-2"><button type="button" className="btn outline sm" disabled={busy} onClick={() => onAsk(q, m.mode ?? 'documents')}><RotateCcw size={12} />Thử lại</button></div> : null })()}</div> : (
              <div className="bubble a">
                {statusPills(m) && <div className="mb-2 flex gap-1.5 flex-wrap">
                  {m.ans?.analysis
                    ? <Pill sm tone="soft"><Eye size={11} />{m.ans.analysis.kind === 'image' ? 'AI đọc ảnh' : 'AI đọc PDF'}: {m.ans.analysis.filename}</Pill>
                    : m.ans?.task ? null : m.ans?.mode && m.ans.mode !== 'documents' && !m.ans.agentName ? <Pill sm tone={m.ans.mode === 'general' ? 'warn' : 'soft'}>{MODE_LABEL[m.ans.mode]}</Pill> : null}
                  {m.ans?.fileChat && m.ans.fileChat.files.length > 0 && <Pill sm tone="soft"><Paperclip size={11} /><span className="truncate max-w-[320px]" title={m.ans.fileChat.files.map((f) => f.filename).join(', ')}>AI đã xem {m.ans.fileChat.files.slice(0, 2).map((f) => f.filename).join(', ')}{m.ans.fileChat.files.length > 2 ? ` +${m.ans.fileChat.files.length - 2} tệp` : ''}</span>{m.ans.fileChat.kb ? ' · đối chiếu tài liệu' : ''}</Pill>}
                  {m.ans?.insufficient_info && !m.ans.level_blocked && !(m.question && canAskExpert(m.ans)) && <Pill tone="warn" sm><AlertTriangle size={11} />Không đủ thông tin trong kho tri thức</Pill>}
                </div>}
                {m.ans?.fileChat?.skipped.slice(0, 3).map((s) => <div key={s.filename} className="mb-2 text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-1.5 break-words"><b>{s.filename}</b>: {s.reason}</div>)}
                {(m.ans?.fileChat?.skipped.length || 0) > 3 && <div className="mb-2 text-xs text-amber-900">… và {m.ans!.fileChat!.skipped.length - 3} tệp khác bị bỏ qua</div>}
                {m.ans?.mode === 'hybrid' && !m.ans.task && <div className="text-[10.5px] font-bold text-muted mb-1 tracking-wide">Từ tài liệu của nhóm</div>}
                {m.ans?.level_blocked ? <LevelBlockedCard blocked={m.ans.level_blocked} onRetry={m.question ? () => onAsk(m.question!, m.mode ?? 'documents') : undefined} /> : m.ans?.web ? <WebText text={m.text} w={m.ans.web} /> : <Md chips citeIds={[...(m.ans?.sources || []).map((s) => s.id), ...(m.ans?.sourceIds || [])]} citeTitles={Object.fromEntries((m.ans?.sources || []).map((s) => [s.id, s.title]))} citeSeed={citeOrder(m)}>{m.text}</Md>}
                {m.ans?.fill && <FillCard msgId={m.id} f={m.ans.fill} />}
                {m.ans?.clarify && <ClarifyCard c={m.ans.clarify} onAnswer={(sel, text) => useChat.getState().answerClarify(m.id, sel, text)} onDismiss={() => void useChat.getState().dismissClarify(m.id)} busy={busy} />}
                {m.ans?.blocks && !m.ans.level_blocked && <AnswerBlocks blocks={m.ans.blocks} question={m.question} citeIds={(m.ans.sources || []).map((s) => s.id)} citeTitles={Object.fromEntries((m.ans.sources || []).map((s) => [s.id, s.title]))} citeSeed={citeOrder(m)} />}
                {m.ans?.caveats && <div className="ans-caveat"><b className="shrink-0">Lưu ý:</b><div className="min-w-0 flex-1"><Md chips citeIds={(m.ans.sources || []).map((s) => s.id)} citeTitles={Object.fromEntries((m.ans.sources || []).map((s) => [s.id, s.title]))}>{cleanCites(m.ans.caveats, (m.ans.sources || []).map((s) => s.id))}</Md></div></div>}
                {m.ans?.fileAsk && <FileAskBlock info={m.ans.fileAsk} onOpen={onOpenItem} />}
                {m.ans?.conflicts && m.ans.conflicts.length > 0 && <div className="mt-3"><ConflictList conflicts={m.ans.conflicts} titles={m.ans.conflict_titles} onOpen={onOpenItem} /></div>}
                <MemoryUsed m={m.ans?.memory} />
                {m.ans?.retrieval?.excluded_by_policy ? <div className="mt-2 text-[11px] text-muted">{m.ans.retrieval.excluded_by_policy} tài liệu khớp nhưng bị loại do chính sách nguồn.</div> : null}
                {m.ans?.tools_used && m.ans.tools_used.length > 0 && (
                  <details className="mt-3 text-xs rounded-md border border-line-soft bg-brand-50 px-2.5 py-2">
                    <summary className="cursor-pointer font-bold text-brand-fg-strong flex items-center gap-1.5"><Wrench size={12} />{m.ans.data_tools ? `Đã dùng ${m.ans.data_tools.calls} công cụ tra nhanh${m.ans.data_tools.saved_tokens_est >= 50 ? `, tiết kiệm ~${fmtTokens(m.ans.data_tools.saved_tokens_est)} token` : ''}` : `Trợ lý đã làm gì (${m.ans.tools_used.length} thao tác)`}</summary>
                    <ol className="m-0 mt-2 pl-4 flex flex-col gap-1"><LimitedList items={m.ans.tools_used} first={5} noun="thao tác" className="contents" render={(t, i) => (
                      <li key={i}>{toolText(t)} {t.ok ? '✓' : <span className="text-red-600">✗ lỗi</span>}</li>)} /></ol>
                    {m.ans.data_tools && <div className="mt-2 text-muted">Công cụ tra nhanh không tốn phí AI: đọc về {m.ans.data_tools.chars_out.toLocaleString('vi-VN')} ký tự thay vì {m.ans.data_tools.source_chars.toLocaleString('vi-VN')} ký tự tài liệu gốc.</div>}
                    {m.ans.consulted && m.ans.consulted.length > 0 && <div className="mt-2 text-muted">Đã đọc {m.ans.consulted.length} tài liệu.</div>}
                  </details>)}
                {m.ans?.warnings?.map((w, i) => <div key={i} className="mt-2 text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-2 flex gap-1.5"><AlertTriangle size={13} className="shrink-0 mt-0.5" /><div className="min-w-0 flex-1"><Md>{w}</Md></div></div>)}
                {m.ans?.analysis?.note && <div className="mt-2 text-[11px] text-muted flex items-start gap-1.5"><Info size={12} className="shrink-0 mt-0.5" />{m.ans.analysis.note}</div>}
                {m.ans?.analysis && <button className="btn outline sm mt-2" onClick={() => onOpenItem(m.ans!.analysis!.item_id)}><ExternalLink size={12} />Mở tài liệu #{m.ans.analysis.item_id}</button>}
                {m.ans?.general_knowledge && <div className="gk-block"><div className="gk-label">Kiến thức chung · chưa có trong tài liệu công ty</div><Md>{bulletize(m.ans.general_knowledge)}</Md></div>}
                {!m.ans?.general_knowledge && m.ans?.warning && <div className="gk-label">Kiến thức chung · chưa có trong tài liệu công ty</div>}
                {m.ans?.suggests_documents && m.question && (
                  <button className="btn outline sm mt-2" onClick={() => onAsk(m.question!, 'documents')}>Câu hỏi này cần thông tin nội bộ — hỏi lại trong tài liệu</button>)}
                {m.ans?.insufficient_info && !m.ans.level_blocked && m.ans.mode !== 'web' && m.question && <InsufficientActions variant="admin" webOffer={m.ans.web_offer} question={m.question} expert={canAskExpert(m.ans) ? m.ans.expert : undefined} onWeb={!feats || feats.includes('web_search') ? () => onAsk(m.question!, 'web') : undefined} />}
                {m.ans?.web && <WebBlock w={m.ans.web} latest={mi === lastAi} onAsk={(q) => onAsk(q, 'web')} onRate={(h) => void useChat.getState().rateWeb(m.id, h)} onOpenLearned={(id) => void useChat.getState().openLearned(id)} onRefresh={m.question ? () => onAsk(m.question!, 'web') : undefined} />}
              </div>)}
            {m.ans?.level_blocked && <DocSuggestions items={m.ans?.suggestions} onOpen={onOpenItem} />}
            {m.ans && m.ans.sources.length === 0 && m.ans.sourceIds && m.ans.sourceIds.length > 0 && (
              <div className="flex gap-1.5 flex-wrap items-center text-xs text-muted"><ShieldCheck size={12} />Nguồn đã trích: <LimitedList items={m.ans.sourceIds} first={10} noun="tài liệu" className="contents" render={(id) => <button key={id} className="cat-chip !py-0.5 !px-2 !text-[11px]" onClick={() => onOpenItem(id)}>tài liệu #{id}</button>} /></div>)}
            {m.ans?.actions && m.ans.actions.length > 0 && <ChatActionCards actions={m.ans.actions} />}
            {!m.err && m.ans?.document && <DocCard doc={m.ans.document} msgId={m.id} />}
            {!m.err && <FileCards files={filesOf(m.ans)} />}
            {!m.err && <WebDocCards docs={webDocsOf(m.ans)} />}
            {!m.err && m.ans?.procedures?.slice(0, 2).map((p) => <ProcedureCard key={p.id} p={p} />)}
            {!m.err && m.ans && !m.ans.clarify && <AnswerBar m={m} feedback={Boolean(!m.ans.web && !m.ans.localFile && !m.ans.level_blocked && m.question)} />}
            {mi === lastAi && !m.err && !m.ans?.level_blocked && <FollowChips qs={m.ans?.follow_ups || []} onPick={onPick} />}
          </div></div></BubbleBoundary></CiteProvider>) })}
      {busy && <div className="msg ai"><Thinking /></div>}
      <div ref={end} />
      {view && <PreviewModal src={view} onClose={() => setView(null)} />}
    </>)
}

/** Đang có hội thoại để bắt đầu lại không (nút "Hội thoại mới" nằm ở menu ⋯ của trang /ai và ở đầu khung chat nhỏ). */
export function useHasConv() { return useChat((st) => Boolean(st.agentId ? st.convId : st.exec ? st.execConvId : st.askConvId)) }

/** Không còn thanh riêng: chỉ giữ việc bỏ chọn Agent cá nhân (chỉ trợ lý chuyên trách của công ty dùng được trong khung chat). */
export function AgentBar() {
  const { agentId, selectAgent, agents } = useChat()
  const keep = agents.some((a) => a.id === agentId && a.visibility === 'company')
  useEffect(() => { if (agentId && agents.length && !keep) selectAgent(null) }, [agentId, agents, keep]) // eslint-disable-line
  return null
}

/** Chế độ trả lời: một nút nhỏ nằm cùng hàng với ô nhập; các lựa chọn mở thành khung phía trên ô nhập. */
function useModeUi() {
  const { mode, setMode, status, policy, setPolicy, deep, setDeep, webScope, setWebScope } = useChat()
  const feats = status?.features
  const agent = useChat((s) => s.agents.find((a) => a.id === s.agentId))
  // Mọi lựa chọn (trợ lý, chế độ, nguồn dùng, tìm sâu, Internet) gom sau MỘT nút gọn; mặc định đóng để khung nhập không chiếm nửa màn hình điện thoại
  const [open, setOpen] = useState(false)
  const changed = policy !== 'auto' || deep || (mode === 'web' && webScope !== 'balanced')
  // Giám đốc: Trợ lý điều hành đọc được cả số liệu điều hành; tắt để quay lại các chế độ hỏi đáp thường
  const command = can(useAuth((s) => s.user?.role), 'command')
  const { exec, setExec } = useChat()
  const execSwitch = command && !agent ? (
    <div className="exec-seg" role="radiogroup" aria-label="Trợ lý trả lời từ">
      <button type="button" role="radio" aria-checked={!!exec} className={clsx(exec && 'on')} onClick={() => setExec(true)}>Số liệu công ty + tài liệu</button>
      <button type="button" role="radio" aria-checked={!exec} className={clsx(!exec && 'on')} onClick={() => setExec(false)}>Chỉ tài liệu</button>
    </div>) : null
  const execOn = Boolean(command && exec && !agent)
  let body: React.ReactNode
  if (execOn) {
    body = <>{execSwitch}<div className="text-[11px] text-muted mt-1.5 leading-snug">Trả lời từ số liệu điều hành và tài liệu anh/chị được xem.</div></>
  } else if (agent) {
    const company = agent.visibility === 'company'
    body = (
      <div className="text-[11px] text-muted leading-snug">
        <AssistantPicker />
        {company
          ? <>{agent.spaces && agent.spaces.length ? <>Chỉ đọc: {agent.spaces.map((s) => s.name).join(', ')}</> : 'Đọc mọi lĩnh vực'} — vẫn theo quyền xem tài liệu của anh/chị.</>
          : <>{KNOWLEDGE_LABEL[agent.knowledge_mode]} · {agent.skills.length} kỹ năng — tự tra cứu tài liệu, đọc tệp và xem ảnh/PDF theo quyền của anh/chị.</>}
      </div>)
  } else {
    body = (
      <>
        <AssistantPicker />
        {execSwitch && <div className="mb-2">{execSwitch}</div>}
        <div className="seg sm w-full !flex" role="tablist" aria-label="Chế độ hỏi đáp">
          {(['documents', 'hybrid', 'web', ...(mode === 'general' ? ['general'] : [])] as AskMode[]).map((m) => {
            const off = !!feats && !feats.includes(MODE_FEATURE[m])
            return <button key={m} role="tab" title={off ? 'Quản trị viên đã tắt chế độ này' : MODE_HINT[m]} disabled={off} style={off ? { opacity: .4, cursor: 'not-allowed' } : undefined}
              className={clsx('flex-1 !px-2', mode === m && 'on')} onClick={() => setMode(m)}>{MODE_LABEL[m]}</button>
          })}
        </div>
        <div className="text-[11px] text-muted mt-1.5 leading-snug">{MODE_HINT[mode]}</div>
        {(!feats || feats.includes(MODE_FEATURE.general)) && <label className="check text-[11px] mt-2 flex" title={MODE_HINT.general}><input type="checkbox" checked={mode === 'general'} onChange={(e) => setMode(e.target.checked ? 'general' : 'documents')} />Chỉ dùng kiến thức chung, không đọc tài liệu</label>}
        {mode === 'web' && <div className="flex items-center gap-2 mt-2"><span className="text-[11px] font-bold text-muted shrink-0">Phạm vi tìm</span>
          <select className="select !py-1 !text-xs" value={webScope} onChange={(e) => setWebScope(e.target.value as WebScope)}>{(Object.keys(WEB_SCOPE_LABEL) as WebScope[]).map((s) => <option key={s} value={s}>{WEB_SCOPE_LABEL[s]}</option>)}</select></div>}
        {mode !== 'general' && mode !== 'web' && <div className="flex items-center gap-2 mt-2"><span className="text-[11px] font-bold text-muted shrink-0">Nguồn dùng</span><PolicySelect value={policy} onChange={setPolicy} />
          <label className="check text-[11px] shrink-0" title="Xét thêm các tài liệu liên quan; chậm hơn một chút"><input type="checkbox" checked={deep} onChange={(e) => setDeep(e.target.checked)} />Tìm sâu</label></div>}
      </>)
  }
  return {
    open, setOpen, body, changed: changed && !execOn && !agent,
    panel: agent ? <div className="mode-bar"><AssistantStarters /></div> : null,
  }
}

/** Hook gắn vào khung chat để nhận tệp kéo-thả / dán. */
export function useChatDrop() {
  const addDraft = useChat((s) => s.addDraft)
  const [over, setOver] = useState(false)
  const addSmart = (list: Awaited<ReturnType<typeof fromBrowserFile>>[]) => {
    addDraft(list)
  }
  const take = async (files: File[]) => { if (files.length) addSmart(await Promise.all(files.map(fromBrowserFile))) }
  return {
    over, take, addDraftSmart: addSmart,
    props: {
      onDragOver: (e: DragEvent) => { if (Array.from(e.dataTransfer.types).includes('Files')) { e.preventDefault(); setOver(true) } },
      onDragLeave: (e: DragEvent) => { if (e.currentTarget === e.target) setOver(false) },
      onDrop: (e: DragEvent) => { e.preventDefault(); setOver(false); void take(Array.from(e.dataTransfer.files)) },
    },
  }
}

export const DropOverlay = ({ show }: { show: boolean }) => !show ? null : (
  <div className="absolute inset-0 z-20 bg-brand-600/90 text-white grid place-items-center text-center pointer-events-none border-4 border-dashed border-white/70 rounded-lg">
    <div><UploadCloud size={44} className="mx-auto" strokeWidth={1.5} /><div className="font-extrabold text-lg mt-2">Thả tệp hoặc ảnh để hỏi, tệp không được lưu</div>
      <div className="text-sm opacity-90 mt-1">pdf, docx, xlsx, pptx, ảnh (png, jpg, jfif, webp, heic…), txt, md, csv · tối đa {UPLOAD_MB} MB</div></div></div>)

function DraftTray() {
  const { draft, removeDraft } = useChat()
  const [view, setView] = useState<FileSource | null>(null)
  if (!draft.length) return null
  return (
    <div className="px-3 pt-2.5 pb-2 bg-brand-50 border-t border-line flex flex-col gap-2">
      <div className="flex gap-2 flex-wrap">
        {draft.map((f, i) => (
          <div key={i} className="relative border border-line rounded-lg bg-card flex items-center gap-2 pr-2 overflow-hidden">
            <button className="border-0 bg-transparent p-0 cursor-pointer" title="Xem trước" onClick={() => f.bytes && setView({ type: 'local', name: f.name, bytes: f.bytes })}><LocalThumb file={f} className="w-11 h-11 !rounded-none !border-0" /></button>
            <div className="min-w-0 max-w-[120px]"><div className="text-xs font-bold truncate">{f.name}</div><div className="text-[10.5px] text-muted">{fmtBytes(f.size)}</div></div>
            <button className="border-0 bg-transparent cursor-pointer text-muted hover:text-red-600 p-0.5" aria-label="Bỏ tệp" onClick={() => removeDraft(i)}><X size={14} /></button>
          </div>))}
      </div>
      <div className="text-[11px] text-muted leading-snug">Chỉ hỏi, không lưu. Tối đa 5 tệp. AI đọc tệp, đối chiếu kho tài liệu rồi trả lời kèm nguồn. Tệp được gửi cho nhà cung cấp AI để đọc. Muốn lưu vào kho, hãy tải lên ở trang chủ.</div>
      {view && <PreviewModal src={view} onClose={() => setView(null)} />}
    </div>)
}

export function Composer({ disabled, placeholder, drop }: { disabled?: boolean; placeholder?: string; drop: ReturnType<typeof useChatDrop> }) {
  const { send, busy, draft, fileCtx, removeFileCtx, clearFileCtx } = useChat()
  const agentId = useChat((s) => s.agentId)
  // Đang hỏi về tệp: câu nối tiếp ngắn vẫn được (AI vẫn thấy các tệp)
  const min = 1; const max = agentId || fileCtx.length ? 2000 : 500
  const role = useAuth((s) => s.user?.role)
  const writer = can(role, 'write')
  const mode = useModeUi()
  const [q, setQ] = useState('')
  const [plus, setPlus] = useState(false)
  const [mic, setMic] = useState<'off' | 'on' | 'busy'>('off')
  const wave = useVoiceWave(22)
  const rec = useRef<Recorder | null>(null)
  const ta = useRef<HTMLTextAreaElement>(null)
  useEffect(() => () => rec.current?.cancel(), [])
  const t = q.trim()
  const tooShort = t.length > 0 && t.length < min && draft.length === 0
  const canSend = !busy && !disabled && mic === 'off' && (draft.length > 0 || t.length >= min)
  const doSend = () => { if (!canSend) return; setQ(''); void send(t); if (ta.current) ta.current.style.height = 'auto' }
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); doSend() } }
  const onPaste = async (e: ClipboardEvent) => {
    const files = Array.from(e.clipboardData.files)
    if (!files.length) return
    e.preventDefault()
    const named = files.map((f, i) => new File([f], f.name && f.name !== 'image.png' ? f.name : `anh-dan-${Date.now()}-${i + 1}.${f.type.includes('jpeg') ? 'jpg' : 'png'}`, { type: f.type }))
    await drop.take(named)
  }
  async function pick() { try { drop.addDraftSmart(await pickLocalFiles(false)) } catch (e) { toast.error(e) } }
  async function startMic() {
    if (mic !== 'off') return
    try { rec.current = await startRecorder({ maxSeconds: 300, onLevel: wave.onLevel, onLimit: () => void stopMic() }); setMic('on') } catch (e) { toast.error((e as Error).message) }
  }
  async function stopMic() {
    const r = rec.current; if (!r) return
    rec.current = null; setMic('busy')
    try { const f = await r.stop(); if (f) { const said = (await transcribeFile(f)).text.replace(/\s+/g, ' ').trim(); if (said) setQ((c) => (c ? `${c} ${said}` : said)); else toast.warn('Không nghe rõ lời nói. Hãy thử lại.') } } catch (e) { toast.error(sttError(e)) } finally { setMic('off'); ta.current?.focus() }
  }
  return (
    <>
      {mode.panel}
      {fileCtx.length > 0 && (
        <div className="px-3 pt-2 flex items-center gap-1.5 flex-wrap text-[11.5px]"><span className="font-bold text-muted">AI đang xem:</span>
          {fileCtx.map((f, i) => <span key={`${f.name}|${f.size}`} className="pill sm soft !pr-1"><Paperclip size={10} />{f.name}<button className="ml-0.5 border-0 bg-transparent cursor-pointer p-0 leading-none" onClick={() => removeFileCtx(i)} aria-label={`Bỏ ${f.name}`}>×</button></span>)}
          <button className="border-0 bg-transparent text-brand-fg-strong font-bold cursor-pointer underline p-0" onClick={clearFileCtx}>Xong với tệp</button></div>)}
      <DraftTray />
      <div className="chat-foot">
        <button type="button" className={clsx('btn outline icon foot-btn plus-btn', mode.changed && 'chg')} disabled={disabled || busy} onClick={() => setPlus(true)} aria-haspopup="dialog" aria-label="Đính kèm tệp, chọn cách trả lời" title="Đính kèm tệp, chọn cách trả lời"><Plus size={18} /></button>
        {mic === 'on' ? <VoiceWave wave={wave} label="Đang nghe, bấm ✓ khi nói xong" /> : (
          <textarea ref={ta} rows={1} value={q} disabled={disabled} readOnly={mic !== 'off'} maxLength={TASK_MAX} placeholder={mic === 'busy' ? 'AI đang chép lời…' : placeholder ?? (draft.length ? 'Thêm ghi chú hoặc câu hỏi (không bắt buộc)…' : 'Nhập câu hỏi…')}
            onChange={(e) => { setQ(e.target.value); e.target.style.height = 'auto'; e.target.style.height = Math.min(110, e.target.scrollHeight) + 'px' }} onKeyDown={onKey} onPaste={onPaste} />)}
        {mic === 'off'
          ? <button type="button" className="btn outline icon foot-btn" disabled={disabled || busy} onClick={() => void startMic()} aria-label="Nói để nhập câu hỏi" title="Nói để nhập câu hỏi (AI chép lời)"><Mic size={17} /></button>
          : <button type="button" className="btn icon foot-btn" disabled={mic === 'busy'} onClick={() => void stopMic()} aria-label="Xong">{mic === 'busy' ? <Loader2 size={16} className="animate-spin" /> : <Check size={17} />}</button>}
        <button className="btn icon foot-btn" disabled={!canSend} onClick={doSend} aria-label="Gửi">{draft.length ? <FileUp size={16} /> : <Send size={16} />}</button>
      </div>
      {tooShort && <div className="px-3 pb-2 text-[11px] text-amber-700 font-semibold bg-card">Câu hỏi cần ít nhất {min} ký tự (tối đa {max}).</div>}
      {plus && (
        <Sheet title="Thêm" onClose={() => setPlus(false)}>
          <div className="sh-acts">
            <button type="button" className="sh-act" disabled={disabled || busy} onClick={() => { setPlus(false); void pick() }} title={writer ? undefined : 'Cần quyền Người đóng góp để tải tệp'}><Paperclip size={17} />Đính kèm tệp hoặc ảnh</button>
          </div>
          <div className="sh-mode"><div className="sh-cap">Cách trả lời</div>{mode.body}</div>
        </Sheet>)}
    </>)
}

export default function ChatWidget() {
  useEffect(() => { void useChat.getState().recoverPending() }, [])
  const user = useAuth((s) => s.user)
  const c = useChat()
  const nav = useNavigate()
  const { pathname } = useLocation()
  const drop = useChatDrop()
  const allowed = can(user?.role, 'ask')
  const hasConv = useHasConv()

  useEffect(() => { if (allowed) void c.loadStatus() }, [allowed]) // eslint-disable-line
  useEffect(() => {
    const h = (e: globalThis.KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'j') { e.preventDefault(); c.toggle() }
      if (e.key === 'Escape' && c.open && !document.querySelector('.modal-backdrop')) c.setOpen(false)
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [c.open]) // eslint-disable-line

  // Trang chủ đã có sẵn ô hỏi (reader/HomeChat), dùng chung hội thoại với cửa sổ này
  if (!allowed || pathname === '/ai' || pathname === '/') return null
  const ready = c.status?.ready !== false

  return (
    <>
      {c.open && (
        <div className={`chat-panel ${c.wide ? 'wide' : ''}`} role="dialog" aria-label="Trợ lý AI" {...drop.props}>
          <DropOverlay show={drop.over} />
          <div className="chat-head">
            <span className={`dot ${ready ? '' : 'off'}`} title={ready ? 'Sẵn sàng' : 'AI chưa sẵn sàng'} />
            <div className="ttl">Trợ lý AI</div>
            <span className="spacer" />
            {(hasConv || c.msgs.length > 0) && <NewChatButton label={false} size={16} />}
            <HistoryButton label={false} size={16} />
            <button title="Xóa đoạn chat này" aria-label="Xóa đoạn chat này" onClick={() => void discardChat()}><Trash2 size={15} /></button>
            <button title="Mở trang đầy đủ" aria-label="Mở trang đầy đủ" onClick={() => { c.setOpen(false); nav('/ai') }}><ExternalLink size={15} /></button>
            <button className="hd-wide" title={c.wide ? 'Thu nhỏ' : 'Mở rộng'} aria-label={c.wide ? 'Thu nhỏ' : 'Mở rộng'} onClick={() => c.setWide(!c.wide)}>{c.wide ? <Minimize2 size={15} /> : <Maximize2 size={15} />}</button>
            <button title="Đóng (Esc)" aria-label="Đóng" onClick={() => c.setOpen(false)}><X size={17} /></button>
          </div>
          {!ready && <div className="px-3 py-2 text-xs bg-amber-50 text-amber-900 border-b border-amber-200 font-semibold">Quản trị viên cần bật AI, khóa API, chính sách dữ liệu và ngân sách.</div>}
          <AgentBar />
          <div className="chat-body">
            <Messages msgs={c.msgs} busy={c.busy} compact={!c.wide} onPick={(q) => void c.ask(q)} onAsk={(q, m) => void c.ask(q, m)} onOpenItem={(id) => nav(`/items/${id}`)} />
          </div>
          <Composer drop={drop} />
        </div>)}
      <button className="chat-fab" onClick={c.toggle} aria-label="Trợ lý AI (Ctrl+J)">
        <span className="tip">Trợ lý AI · Ctrl+J</span>
        {c.open ? <X size={24} /> : <Sparkles size={25} />}
        {!c.open && c.unseen > 0 && <span className="badge">{c.unseen}</span>}
      </button>
    </>)
}
