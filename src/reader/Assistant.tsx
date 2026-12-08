import { useBackClose } from '../lib/useBackClose'
import { BubbleBoundary } from '../components/chat/BubbleBoundary'
import { useAnchorScroll } from '../components/chat/useAnchorScroll'
import { useChatViewing } from '../components/chat/useChatViewing'
import { AiDownEscape } from '../components/chat/AiDownEscape'
import { KeyboardEvent, ReactNode, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import clsx from 'clsx'
import { Maximize2, Minimize2, AlertTriangle, ArrowRight, BookOpen, Bot, CheckCircle2, ChevronDown, FileText, Globe2, History, Lightbulb, ListChecks, Loader2, Lock, MessageCircleQuestion, Paperclip, RotateCcw, Search, Send, ShieldAlert, ShieldCheck, Sparkles, Trash2, User, X } from 'lucide-react'
import { Md, plainWords } from '../components/shared'
import { AttachStrip } from '../components/Attachments'
import { AskMode, LearnedRef, Msg, WEB_SCOPE_LABEL, WebScope, getChatBytes, useChat } from '../store/chat'
import { AttachTray, FileThumb, SentFiles, useAttachments } from '../components/FileKit'
import { PreviewModal } from '../components/FileViewer'
import { LocalFile, get } from '../lib/api'
import type { ItemType } from '../lib/types'
import { TYPE_ICON, TYPE_SHORT } from './common'
import { ConflictList, FileAskBlock, MemoryUsed } from '../components/Knowledge'
import { WebBlock, WebText } from '../components/WebAnswer'
import { TIER_PLAIN } from '../lib/format'
import { DOC_ACTIONS, runDocAction } from './aiAgent'
import { useReaderCtx } from './workspace'
import { LimitedList } from '../components/ShowMore'
import { DocSuggestions, LevelBlockedCard } from '../components/chat/LevelBlocked'
import { InsufficientActions, canAskExpert } from '../components/chat/AskExpert'
import { UserMsgTools } from '../components/chat/UserMsgTools'
import { emphasize } from '../lib/emphasize'
import { AnswerBar, CiteProvider, FollowChips, bulletize, citeOrder, isVerified, cleanCites } from '../components/chat/AnswerParts'
import { ProcedureCard } from '../components/chat/ProcedureCard'
import { FileCards, filesOf } from '../components/chat/FileCard'
import { DocCard } from '../components/chat/DocCard'
import { WebDocCards, webDocsOf } from '../components/chat/WebDocCards'
import { AnswerBlocks } from '../components/chat/AnswerBlocks'
import { ClarifyCard } from '../components/chat/ClarifyCard'
import { FillCard } from '../components/chat/FillCard'
import Thinking from '../components/chat/Thinking'
import { ChatActionCards } from '../components/AiActionCard'
import { HistoryButton, NewChatButton, ThreadNote, discardChat } from '../components/chat/ChatThreads'

const STARTERS: Record<'documents' | 'web', string[]> = {
  documents: ['Máy sấy báo lỗi thì xử lý thế nào?', 'Quy trình sấy gồm những bước nào?', 'Tiêu chuẩn đóng gói sản phẩm là gì?'],
  web: ['Mức lương cơ sở hiện nay là bao nhiêu?', 'Thời hạn nộp tờ khai thuế GTGT theo quý?', 'Cách ký số một file PDF bằng chữ ký số USB token?'],
}
const ACTION_ICON: Record<string, ReactNode> = { sum: <FileText size={18} />, easy: <Lightbulb size={18} />, todo: <ListChecks size={18} />, warn: <ShieldAlert size={18} /> }

// Ba cách trợ lý tìm câu trả lời, nói bằng lời thường
const MODES: { k: 'documents' | 'hybrid' | 'web'; icon: ReactNode; t: string; short: string; d: string; feature: string }[] = [
  { k: 'documents', icon: <BookOpen size={16} />, t: 'Tài liệu công ty', short: 'Tài liệu', d: 'Chỉ trả lời từ tài liệu công ty đã duyệt', feature: 'ask' },
  { k: 'hybrid', icon: <Lightbulb size={16} />, t: 'Kèm kiến thức chung', short: 'Kiến thức', d: 'Tài liệu công ty trước; thiếu thì thêm hiểu biết chung, có ghi rõ', feature: 'ask_hybrid' },
  { k: 'web', icon: <Globe2 size={16} />, t: 'Tìm trên Internet', short: 'Internet', d: 'Tìm trên Internet, luôn ghi nguồn', feature: 'web_search' },
]

/** Câu trả lời "Làm theo lời dặn": giữ từng lần xuống dòng (markdown thường gộp dòng đơn thành một đoạn). */
const hardBreaks = (t: string) => t.replace(/([^\n])\n(?!\n)/g, '$1  \n')

export function Bubble(p: Parameters<typeof BubbleInner>[0]) { return <BubbleBoundary><BubbleInner {...p} /></BubbleBoundary> }
function BubbleInner({ m: raw, onOpen, onSearch, onAsk, latest, onPick }: { latest?: boolean; onPick?: (q: string) => void; m: Msg; onOpen: (id: number) => void; onSearch: (q: string) => void; onAsk?: (q: string, mode: AskMode) => void }) {
  // Tin nhắn có nội dung rỗng (null) từ máy chủ hoặc từ đoạn chat cũ khôi phục: coi như chuỗi rỗng, không làm vỡ cả khung chat (21/11/2026)
  const m: Msg = raw.text == null ? { ...raw, text: '' } : raw
  const status = useChat((s) => s.status)
  const has = (f: string) => !status || status.features.includes(f)
  if (m.role === 'sys') return <div className="rd-callout info !py-3 text-[0.92em]"><CheckCircle2 size={18} className="shrink-0 mt-0.5" />{m.note === 'newthread' ? <ThreadNote text={m.text} /> : <div>{m.text}</div>}</div>
  if (m.role === 'user') return (
    <div className="um-wrap flex flex-col items-end gap-1.5">
      {m.files && m.files.length > 0 && <SentFiles files={m.files.map((f, i) => ({ name: f.name, size: f.size, bytes: getChatBytes(m.id, i), error: f.status === 'error' ? f.error || 'Lỗi' : undefined }))} />}
      {m.text && <div className="rd-bubble me">{m.mode === 'web' && <Globe2 size={14} className="inline mr-1.5 -mt-0.5 opacity-80" />}{m.text}</div>}
      {m.text && <UserMsgTools text={m.text} onAgain={onPick ? () => onPick(m.text) : undefined} />}
    </div>)
  if (m.lost) return (
    <div className="ans-lost" role="status">
      <span>{m.lostText || 'Câu trả lời chưa về vì trang đã được tải lại.'}</span>
      <button type="button" className="ans-lost-btn" disabled={useChat.getState().busy} onClick={() => void useChat.getState().retryLost(m.id)}><RotateCcw size={15} />{m.lostText ? 'Thử lại' : 'Hỏi lại'}</button>
    </div>)
  if (m.err) return <div className="rd-bubble bot err"><b className="block mb-1">Chưa thể trả lời lúc này</b>{m.err}{/tạm ngừng|tạm nghỉ/.test(m.err) && <AiDownEscape question={m.question || ''} variant="reader" />}</div>
  const a = m.ans
  const web = a?.web
  const srcs = a?.sources || []
  const cited = a?.sourceIds || []
  const st = useChat.getState()
  const citeTitles = Object.fromEntries(srcs.map((s) => [s.id, s.title]))
  const citeIds = [...srcs.map((s) => s.id), ...cited]
  return (
    <CiteProvider m={m}><div className="flex flex-col gap-2 items-start w-full">
      <div className="msg-who-s"><span className="av-s"><Bot size={11} /></span>{a?.agentName || 'Trợ lý'}</div>
      <div className="rd-bubble bot ans-flat">
        {a?.fileChat && a.fileChat.files.length > 0 && <div className="rd-chip mb-2"><Paperclip size={14} />Đã xem {a.fileChat.files.length} tệp{a.fileChat.kb ? ' · có đối chiếu tài liệu công ty' : ''}</div>}
        {a?.fileChat && a.fileChat.skipped.length > 0 && <div className="rd-callout warn !p-3 mb-2 text-[0.9em]"><AlertTriangle size={17} className="shrink-0 mt-0.5" /><div>{a.fileChat.skipped.map((s) => <div key={s.filename}><b>{s.filename}</b>: {s.reason}</div>)}</div></div>}
        {web && <div className="gk-label !mt-0">Từ Internet · {web.learned ? 'đã kiểm chứng · ' : ''}độ tin cậy {({ high: 'cao', medium: 'khá', low: 'thấp' } as Record<string, string>)[web.verification?.level ?? 'low'] || 'thấp'}</div>}
        {a?.insufficient_info && !web && !a.level_blocked && !(m.text || "").trim() && <p className="ans-none">Kho tài liệu công ty chưa có hướng dẫn về việc này.</p>}
        {a?.insufficient_info && web && <div className="rd-callout warn !p-3 mb-3 text-[0.92em]"><AlertTriangle size={18} className="shrink-0 mt-0.5" /><div>{m.text}
          {m.question && onAsk && <div className="mt-2"><button className="rd-btn sm" onClick={() => { st.setWebScope('balanced'); onAsk(m.question!, 'web') }}><Globe2 size={16} />Tìm rộng hơn trên Internet</button></div>}</div></div>}
        {a?.analysis && <div className="rd-chip mb-2">Trợ lý đã xem “{a.analysis.filename}”</div>}
        {a?.localFile && <div className="rd-chip mb-2">Từ tệp của anh/chị: {a.localFile.name}</div>}
        {a?.level_blocked ? <LevelBlockedCard blocked={a.level_blocked} variant="reader" onRetry={m.question && onAsk ? () => onAsk(m.question!, m.mode ?? 'documents') : undefined} />
          : web ? (!a?.insufficient_info && <WebText text={m.text} w={web} />)
          : <Md chips citeIds={citeIds} citeTitles={citeTitles} citeSeed={citeOrder(m)}>{a?.task ? hardBreaks(m.text) : emphasize(m.text, Object.values(citeTitles))}</Md>}
        {a?.fill && <FillCard msgId={m.id} f={a.fill} />}
        {a?.clarify && <ClarifyCard c={a.clarify} onAnswer={(sel, text) => useChat.getState().answerClarify(m.id, sel, text)} onDismiss={() => void useChat.getState().dismissClarify(m.id)} busy={useChat.getState().busy} />}
        {a?.blocks && !a.level_blocked && <AnswerBlocks blocks={a.blocks} question={m.question} citeIds={citeIds} citeTitles={citeTitles} citeSeed={citeOrder(m)} />}
        {a?.insufficient_info && !web && !a.level_blocked && m.question && <InsufficientActions webOffer={a.web_offer} question={m.question} expert={canAskExpert(a) ? a.expert : undefined} onWeb={onAsk && has('web_search') ? () => onAsk(m.question!, 'web') : undefined} onSearch={() => onSearch(m.question!)} />}
        {a?.caveats && <div className="text-[0.88em] text-muted mt-2 flex gap-1.5 rd-caveat"><AlertTriangle size={14} className="shrink-0 mt-1 text-amber-600" /><div className="min-w-0 flex-1"><Md chips citeIds={[...(a.sources || []).map((s) => s.id)]} citeTitles={Object.fromEntries((a.sources || []).map((s) => [s.id, s.title]))}>{cleanCites(plainWords(a.caveats), (a.sources || []).map((s) => s.id))}</Md></div></div>}
        {a?.general_knowledge && <div className="gk-block"><div className="gk-label">Kiến thức chung · chưa có trong tài liệu công ty</div><Md>{bulletize(a.general_knowledge)}</Md></div>}
        {!a?.general_knowledge && (a?.warning || (a?.mode === 'general' && !a.fileChat)) && <div className="gk-label">Kiến thức chung · chưa có trong tài liệu công ty</div>}
        {a?.fileAsk && <FileAskBlock info={a.fileAsk} plain onOpen={onOpen} />}
        {a?.conflicts && a.conflicts.length > 0 && <div className="mt-3"><ConflictList conflicts={a.conflicts} titles={a.conflict_titles} plain onOpen={onOpen} /></div>}
        <MemoryUsed m={a?.memory} plain />
        {a?.warnings?.map((w, i) => <div key={i} className="rd-callout warn !p-3 mt-3 text-[0.92em]"><AlertTriangle size={18} className="shrink-0 mt-0.5" /><div className="min-w-0 flex-1 rd-inline-md"><Md citeIds={(a.sources || []).map((s) => s.id)} citeTitles={Object.fromEntries((a.sources || []).map((s) => [s.id, s.title]))}>{plainWords(w)}</Md></div></div>)}
      </div>
      {web && !a?.insufficient_info && (
        <WebBlock w={web} plain latest={latest} onAsk={onAsk ? (q) => onAsk(q, 'web') : undefined} onRate={(h) => void st.rateWeb(m.id, h)}
          onOpenLearned={(id) => void st.openLearned(id)} onRefresh={m.question && onAsk ? () => onAsk(m.question!, 'web') : undefined} />)}
      {a?.level_blocked && <DocSuggestions items={a?.suggestions} onOpen={onOpen} variant="reader" />}
      {a?.actions && a.actions.length > 0 && <ChatActionCards actions={a.actions} />}
      {!m.err && a?.document && <DocCard doc={a.document} msgId={m.id} />}
      {!m.err && <FileCards files={filesOf(a)} />}
      {!m.err && <WebDocCards docs={webDocsOf(a)} />}
      {!m.err && a?.procedures?.slice(0, 2).map((p) => <ProcedureCard key={p.id} p={p} />)}
      {a && !m.err && !a.clarify && <AnswerBar m={m} feedback={Boolean(m.question && !web && !a.localFile && !a.level_blocked)} />}
      {latest && onPick && !a?.level_blocked && <FollowChips qs={a?.follow_ups || []} onPick={onPick} />}
    </div></CiteProvider>)
}

/** Gợi ý câu hỏi tương tự đã có câu trả lời Internet kiểm chứng, khi đang gõ (không tốn AI) */
export function useLearnedSuggestions(q: string, enabled: boolean) {
  const [list, setList] = useState<LearnedRef[]>([])
  useEffect(() => {
    const t = q.trim()
    if (!enabled || t.length < 4) { setList([]); return }
    let on = true
    const timer = setTimeout(() => { get<LearnedRef[]>('/ai/web/suggestions', { q: t.slice(0, 300) }).then((r) => { if (on) setList((r || []).slice(0, 3)) }).catch(() => { if (on) setList([]) }) }, 350)
    return () => { on = false; clearTimeout(timer) }
  }, [q, enabled])
  return [list, () => setList([])] as const
}

/** Khung trợ lý: dùng làm cột bên phải (dock) ở mọi trang, hoặc trang riêng. Luôn biết bạn đang đọc bài nào. */
export function AssistantPanel({ variant = 'dock', onClose }: { variant?: 'dock' | 'page'; onClose?: () => void }) {
  useChatViewing(variant === 'page' ? '/ai' : undefined)
  const { msgs, busy, ask, clear, mode, setMode, status, loadStatus, agentId, agents, webScope, setWebScope, openLearned, fileCtx, removeFileCtx, clearFileCtx } = useChat()
  const att = useAttachments()
  const [view, setView] = useState<LocalFile | null>(null)
  const ctx = useReaderCtx((s) => s.item)
  const nav = useNavigate()
  useBackClose(() => onClose?.(), !!onClose)
  const [q, setQ] = useState('')
  const [aboutDoc, setAboutDoc] = useState(true)
  const end = useRef<HTMLDivElement>(null)
  const ta = useRef<HTMLTextAreaElement>(null)
  const agent = agents.find((a) => a.id === agentId)
  const { policy, setPolicy, deep, setDeep, wide, setWide } = useChat()
  useEffect(() => { if (variant !== 'dock') return; document.body.classList.toggle('rd-dock-wide', wide); return () => document.body.classList.remove('rd-dock-wide') }, [wide, variant])
  const visible = msgs.filter((m) => m.role !== 'sys' || !/hội thoại mới/.test(m.text))
  const has = (f: string) => !status || status.features.includes(f)
  const modes = MODES.filter((x) => has(x.feature))
  const cur: 'documents' | 'hybrid' | 'web' = mode === 'hybrid' || mode === 'web' ? mode : 'documents'
  const isWeb = cur === 'web'
  const [sugg, clearSugg] = useLearnedSuggestions(q, !busy && has('web_search'))
  // Thao tác nhanh với bài đang đọc: mở sẵn khi chưa có tin nhắn, tự gập khi đang trò chuyện để nhường chỗ
  const [ctxOpen, setCtxOpen] = useState(true)

  useEffect(() => { void loadStatus() }, []) // eslint-disable-line
  useAnchorScroll(end, msgs.length, busy)
  useEffect(() => { if (variant === 'page') ta.current?.focus() }, [variant])
  useEffect(() => { if (mode === 'general') setMode('documents') }, [mode, setMode])
  useEffect(() => { if (status && !modes.some((x) => x.k === cur)) setMode('documents') }, [status]) // eslint-disable-line
  useEffect(() => { setAboutDoc(true); setCtxOpen(true) }, [ctx?.id])
  useEffect(() => { if (visible.length > 0) setCtxOpen(false) }, [visible.length > 0]) // eslint-disable-line

  async function send(text = q, withDoc = aboutDoc, as: AskMode = cur) {
    const t = text.trim()
    const files = att.files
    const withFiles = files.length > 0 || (useChat.getState().fileCtx.length > 0 && as !== 'web')
    if (busy || (!withFiles && t.length < 1) || (withFiles && !files.length && !t)) return
    setQ(''); clearSugg(); if (ta.current) ta.current.style.height = 'auto'
    if (useChat.getState().agentId) useChat.getState().selectAgent(null)
    if (as !== cur && (as === 'web' || as === 'hybrid' || as === 'documents')) setMode(as)
    // Có tệp: AI nhìn ảnh/PDF, đọc tài liệu, chép lời ghi âm rồi trả lời (chế độ tài liệu thì đối chiếu thêm tài liệu công ty)
    if (withFiles) { att.clear(); await useChat.getState().askFile(files, t); return }
    if (as === 'web') await ask(t, 'web')
    else if (ctx && withDoc) await ask(t, as === 'hybrid' ? 'hybrid' : 'documents', t, { item_ids: [ctx.id] })
    else await ask(t, as === 'hybrid' ? 'hybrid' : 'documents')
  }
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send() } }
  const pickLearned = (id: number) => { setQ(''); clearSugg(); void openLearned(id) }
  const curMode = MODES.find((x) => x.k === cur)!

  return (
    <div className={clsx(variant === 'page' ? 'rd-chat page' : 'rd-dock-in', 'relative')} aria-label="Trợ lý" {...att.dropProps}>
      {att.over && <div className="fc-drop-over !rounded-none"><Paperclip size={30} />Thả tệp vào đây để hỏi trợ lý</div>}
      {view?.bytes && <PreviewModal src={{ type: 'local', name: view.name, bytes: view.bytes }} onClose={() => setView(null)} />}
      <div className="rd-chat-head ask-head">
        <span className="ico">{isWeb ? <Globe2 size={19} /> : <Bot size={19} />}</span>
        <div className="flex-1 min-w-0"><div className="t">Trợ lý của anh/chị</div><div className="s truncate" title={curMode.d}>{agent ? 'Tự tra cứu và đọc tài liệu giúp bạn' : curMode.d}</div></div>
        {msgs.length > 0 && <NewChatButton className="hb" label={false} size={18} />}
        <HistoryButton className="hb" label={false} size={18} />
        {msgs.length > 0 && <button className="hb" onClick={() => void discardChat()} title="Xóa đoạn chat này" aria-label="Xóa đoạn chat này"><Trash2 size={16} /></button>}
        {variant === 'dock' && <button className="hb only-wide" onClick={() => setWide(!wide)} title={wide ? 'Thu nhỏ khung trợ lý' : 'Mở rộng khung trợ lý'} aria-label={wide ? 'Thu nhỏ khung trợ lý' : 'Mở rộng khung trợ lý'}>{wide ? <Minimize2 size={17} /> : <Maximize2 size={17} />}</button>}
        {onClose && <button className="hb" onClick={onClose} aria-label="Đóng trợ lý"><X size={18} /></button>}
      </div>

      {ctx && !isWeb && (
        <div className="ask-ctx">
          <button className="bar" onClick={() => setCtxOpen(!ctxOpen)} aria-expanded={ctxOpen}>
            <FileText size={15} className="shrink-0 text-brand-fg" />
            <span className="min-w-0 flex-1 truncate"><span className="text-muted">Đang đọc: </span><b>{ctx.title}</b></span>
            <span className="tg">{ctxOpen ? 'Ẩn' : 'Thao tác nhanh'}<ChevronDown size={14} className={clsx('transition', ctxOpen && 'rotate-180')} /></span>
          </button>
          {ctxOpen && (
            <div className="acts">
              {DOC_ACTIONS.map((a) => <button key={a.key} disabled={busy} onClick={() => void runDocAction(ctx, a)} title={a.hint}>{ACTION_ICON[a.key]}{a.label}</button>)}
            </div>)}
        </div>)}

      <div className="rd-chat-body">
        {visible.length === 0 ? (
          <div className="mx-auto mt-6 w-full max-w-[520px] text-center flex flex-col gap-3 py-2">
            <span className="rd-ico md g mx-auto">{isWeb ? <Globe2 size={24} /> : <MessageCircleQuestion size={24} />}</span>
            <div className="text-[1.1em] font-black">{isWeb ? 'Bạn muốn tra cứu gì trên Internet?' : ctx && aboutDoc ? 'Hỏi gì về bài này?' : 'Bạn cần giúp gì?'}</div>
            {(!ctx || isWeb) && <div className="flex flex-col gap-2">{STARTERS[isWeb ? 'web' : 'documents'].map((s) => <button key={s} className="rd-card click px-3.5 py-2.5 font-bold text-left flex items-center gap-3 text-[0.93em]" onClick={() => void send(s, false)}><span className="flex-1">{s}</span><ArrowRight size={16} className="text-brand-fg" /></button>)}</div>}
          </div>
        ) : visible.map((m) => <Bubble key={m.id} m={m} latest={m.id === [...visible].reverse().find((x) => x.role === 'ai')?.id} onPick={(t) => void send(t, false, cur)} onOpen={(id) => nav(`/items/${id}`)} onSearch={(t) => nav(`/search?q=${encodeURIComponent(t)}`)} onAsk={(t, md) => void send(t, false, md)} />)}
        {busy && <Thinking kind={fileCtx.length && !isWeb ? 'file' : isWeb ? 'web' : 'docs'} />}
        <div ref={end} />
      </div>

      <div className="rd-chat-foot ask-foot">
        {modes.length > 1 && (
          <div className="ask-seg" role="radiogroup" aria-label="Trợ lý tìm câu trả lời ở đâu">
            {modes.map((x) => (
              <button key={x.k} role="radio" aria-checked={cur === x.k} className={clsx(cur === x.k && 'on')} onClick={() => setMode(x.k)} title={`${x.t}: ${x.d}`}>{x.icon}<span>{x.short}</span></button>))}
          </div>)}
        <div className="ask-opts">
          {isWeb ? (<>
            <label className="opt sel" title="Trang nào được dùng làm nguồn"><Globe2 size={14} /><select value={webScope} onChange={(e) => setWebScope(e.target.value as WebScope)} aria-label="Phạm vi tìm trên Internet">{(Object.keys(WEB_SCOPE_LABEL) as WebScope[]).map((s) => <option key={s} value={s}>{WEB_SCOPE_LABEL[s]}</option>)}</select></label>
            <span className="opt note" title="Chỉ câu hỏi được gửi đi để tìm kiếm, không gửi tài liệu của công ty"><Lock size={13} />Không gửi tài liệu công ty</span>
          </>) : (<>
            {ctx && <button className={clsx('opt', aboutDoc && 'on')} aria-pressed={aboutDoc} onClick={() => setAboutDoc(!aboutDoc)} title="Chỉ hỏi về bài đang đọc">{aboutDoc ? <CheckCircle2 size={14} /> : <FileText size={14} />}Về bài này</button>}
            <label className="opt sel" title="Trợ lý được dùng tài liệu nào: tất cả, chỉ bài đã duyệt, hoặc chỉ bản chính thức"><ShieldCheck size={14} />Nguồn:<select value={policy} onChange={(e) => setPolicy(e.target.value as never)} aria-label="Nguồn dùng"><option value="auto">Tất cả</option><option value="reviewed">Chỉ bài đã duyệt</option><option value="official">Chỉ bản chính thức</option></select></label>
            <button className={clsx('opt', deep && 'on')} aria-pressed={deep} onClick={() => setDeep(!deep)} title="Xem thêm các bài cùng chủ đề trước khi trả lời — kỹ hơn nhưng chậm hơn">{deep ? <CheckCircle2 size={14} /> : <Search size={14} />}Tìm kỹ</button>
          </>)}
        </div>
        {sugg.length > 0 && (
          <div className="ask-sugg" aria-live="polite">
            <div className="cap"><Sparkles size={14} />Đã có câu trả lời kiểm chứng cho câu hỏi tương tự:</div>
            {sugg.map((s) => <button key={s.id} onClick={() => pickLearned(s.id)}><History size={15} /><span className="flex-1 min-w-0"><b>{s.question}</b><small>{s.topic} · kiểm chứng {new Date(s.learned_at).toLocaleDateString('vi-VN')}</small></span><ArrowRight size={15} /></button>)}
          </div>)}
        {fileCtx.length > 0 && !isWeb && (
          <div className="fc-ctx !mb-0">
            <span className="cap">AI đang xem:</span>
            {fileCtx.map((f, i) => <span key={`${f.name}|${f.size}`} className="fc-ctx-chip" title={f.name}><FileThumb name={f.name} bytes={f.bytes} className="fc-ctx-th" /><span className="truncate">{f.name}</span><button onClick={() => removeFileCtx(i)} aria-label={`Bỏ ${f.name}`}><X size={12} /></button></span>)}
            <button className="fc-ctx-done" onClick={clearFileCtx} title="Hỏi tiếp mà không kèm tệp">Xong với tệp</button>
          </div>)}
        {att.files.length > 0 && <AttachTray files={att.files} onRemove={att.remove} onOpen={setView} />}
        <div className="ask-input">
          <button className="clip" onClick={() => void att.pick()} title="Đính kèm ảnh, PDF, Word, Excel, ghi âm (hoặc kéo thả, dán ảnh Ctrl+V)" aria-label="Đính kèm tệp"><Paperclip size={18} /></button>
          <textarea onPaste={(e) => att.onPaste(e)} ref={ta} rows={1} value={q} maxLength={agent ? 1500 : isWeb ? 1000 : 400} placeholder={att.files.length || (fileCtx.length && !isWeb) ? 'Hỏi về tệp…' : isWeb ? 'Hỏi điều cần tra cứu trên Internet…' : ctx && aboutDoc ? 'Hỏi về bài này…' : 'Gõ câu hỏi hoặc đính kèm ảnh, tệp…'}
            onChange={(e) => { setQ(e.target.value); e.target.style.height = 'auto'; e.target.style.height = Math.min(130, e.target.scrollHeight) + 'px' }} onKeyDown={onKey} aria-label="Câu hỏi" />
          <button className="go" disabled={busy || (q.trim().length < 1 && !att.files.length)} onClick={() => void send()} aria-label={isWeb ? 'Tìm' : 'Gửi'} title={isWeb ? 'Tìm (Enter)' : 'Gửi (Enter)'}>{busy ? <Loader2 size={18} className="animate-spin" /> : isWeb ? <Search size={18} /> : <Send size={18} />}</button>
        </div>
      </div>
    </div>)
}

export function AskPage() {
  return (
    <div className="flex flex-col gap-5">
      <div><h1 className="rd-h2 !text-[1.8em]"><MessageCircleQuestion size={30} className="text-brand-fg" />Hỏi trợ lý</h1>
        <p className="rd-sub !mb-0">Gõ câu hỏi bằng lời của anh/chị — trợ lý tìm trong tài liệu của công ty, hoặc tra cứu trên Internet có ghi nguồn.</p></div>
      <div className="grid xl:grid-cols-[1fr_320px] gap-5 items-start">
        <AssistantPanel variant="page" />
        <div className="rd-card p-5 flex flex-col gap-4 text-[0.95em]">
          <div className="font-black flex items-center gap-2"><Sparkles size={20} className="text-amber-500" />Mẹo hỏi hiệu quả</div>
          <ul className="m-0 pl-5 flex flex-col gap-2 leading-relaxed">
            <li>Mô tả vấn đề bằng lời bình thường, không cần từ chuyên môn.</li>
            <li>Nói rõ anh/chị đang làm gì và thấy gì (ví dụ: “báo lỗi ERR_504”).</li>
            <li>Việc của công ty: chọn <b>“Tài liệu công ty”</b> rồi bấm <b>“Mở bài”</b> để xem bài gốc.</li>
            <li>Quy định nhà nước, thủ tục, số liệu bên ngoài: chọn <b>“Tìm trên Internet”</b>. Nguồn có nhãn <b>Chính thống</b> là đáng tin nhất.</li>
          </ul>
          <div className="rd-callout info !p-3 text-[0.9em]"><User size={18} className="shrink-0 mt-0.5" />Câu trả lời có thể chưa đúng 100%. Việc quan trọng hãy mở trang gốc hoặc hỏi người phụ trách.</div>
        </div>
      </div>
    </div>)
}
