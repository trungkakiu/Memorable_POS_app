// Khung trò chuyện lớn ở trang chủ: gộp trợ lý (tài liệu công ty / + kiến thức chung / tìm trên Internet) và hỏi về tệp
// (ảnh, PDF, Word, Excel, ghi âm: AI nhìn và đọc trực tiếp) vào MỘT khung kiểu ChatGPT. Dùng chung hội thoại với thanh trợ lý
// ở các trang khác (store useChat). Trên trang chủ không còn cửa sổ trợ lý nhỏ.
import { useAnchorScroll } from '../components/chat/useAnchorScroll'
import { KeyboardEvent, ReactNode, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import clsx from 'clsx'
import {
  ArrowLeft, ArrowRight, ArrowUp, AudioLines, BookOpen, Check, CheckCircle2, FileText, GitCompare, Globe2, LayoutGrid, History, Lightbulb, ListChecks, Loader2, Lock,
  MessageCircleQuestion, Mic, MoreHorizontal, Paperclip, Plus, RotateCcw, ScanText, Search, ShieldCheck, SlidersHorizontal, Sparkles, Trash2, UploadCloud, Volume2, Wand2, Wrench, X,
} from 'lucide-react'
import { LocalFile, get, pickLocalFiles } from '../lib/api'
import { Recorder, startRecorder, sttError, transcribeFile } from '../lib/stt'
import { VoiceWave, useVoiceWave } from '../components/ui/VoiceWave'
import Thinking from '../components/chat/Thinking'
import { HistoryButton, HistoryPanel, NewChatButton, discardChat } from '../components/chat/ChatThreads'
import { Sheet } from '../components/chat/Sheet'
import { useChatViewing } from '../components/chat/useChatViewing'
import { AskMode, WEB_SCOPE_LABEL, WebScope, useChat } from '../store/chat'
import { toast } from '../store/ui'
import { AttachTray, FileThumb, useAttachments } from '../components/FileKit'
import { PreviewModal } from '../components/FileViewer'
import { Bubble, useLearnedSuggestions } from './Assistant'
import { TYPE_ICON } from './common'
import { takeQueued } from './fileQueue'
import { isTemplateName } from '../components/Autofill'
import { backOpenCount, isOwnBackPop, useBackClose } from '../lib/useBackClose'
import { useAuth } from '../store/auth'
import UploadButtons from '../components/drive/UploadButtons'
import UploadHub, { type HubStart } from '../components/upload/UploadHub'
import { can } from '../lib/permissions'
import { isPathReleased, useReleaseStage } from '../lib/releaseStage'
import PromptSheet from './PromptSheet'
import { trackHome, useHomeStarters } from '../lib/home'
import { TASK_MAX } from '../lib/instruction'

type ItemType = keyof typeof TYPE_ICON
type Where = 'documents' | 'hybrid' | 'web'
const MODES: { k: Where; icon: ReactNode; t: string; d: string; feature: string }[] = [
  { k: 'documents', icon: <BookOpen size={16} />, t: 'Tài liệu công ty', d: 'Chỉ trả lời từ tài liệu công ty đã duyệt, luôn kèm bài gốc', feature: 'ask' },
  { k: 'hybrid', icon: <Lightbulb size={16} />, t: 'Kèm kiến thức chung', d: 'Tài liệu công ty trước; thiếu thì thêm hiểu biết chung, có ghi rõ phần nào là hiểu biết chung', feature: 'ask_hybrid' },
  { k: 'web', icon: <Globe2 size={16} />, t: 'Tìm trên Internet', d: 'Tìm trên Internet, ưu tiên trang của cơ quan nhà nước, luôn ghi nguồn', feature: 'web_search' },
]
const STARTERS: Record<'text' | 'web' | 'file', { icon: ReactNode; t: string }[]> = {
  text: [
    { icon: <Wrench size={17} />, t: 'Máy sấy báo lỗi thì xử lý thế nào?' },
    { icon: <ListChecks size={17} />, t: 'Quy trình sấy gồm những bước nào?' },
    { icon: <FileText size={17} />, t: 'Tiêu chuẩn đóng gói sản phẩm là gì?' },
    { icon: <ScanText size={17} />, t: 'Gửi ảnh chụp lỗi hoặc giấy tờ để hỏi' },
  ],
  web: [
    { icon: <Globe2 size={17} />, t: 'Mức lương cơ sở hiện nay là bao nhiêu?' },
    { icon: <Globe2 size={17} />, t: 'Thời hạn nộp tờ khai thuế GTGT theo quý?' },
    { icon: <Globe2 size={17} />, t: 'Cách ký số một tệp PDF bằng USB token?' },
  ],
  file: [
    { icon: <FileText size={17} />, t: 'Tệp này nói về gì? Tóm tắt giúp tôi' },
    { icon: <ScanText size={17} />, t: 'Đọc lại toàn bộ chữ trong ảnh/tệp' },
    { icon: <ListChecks size={17} />, t: 'Liệt kê các con số, ngày tháng, tên quan trọng' },
    { icon: <Wrench size={17} />, t: 'Ảnh chụp lỗi này nghĩa là gì, xử lý thế nào?' },
  ],
}

/** manager: đặt trong giao diện Quản lý, nơi không có trang /browse và /my-file của giao diện Văn phòng */
/** Mẫu công ty gợi ý theo tên (GET /fill/forms) */
interface FormHit { item_id: number; attachment_id: number; title: string; name: string; ext: string }
const FORM_PREFIX = /^\s*(cho (tôi|mình|em) )?xin mẫu\s*/i

export default function HomeChat({ manager = false }: { manager?: boolean }) {
  const nav = useNavigate()
  useChatViewing('/')
  const chat = useChat()
  const { msgs, busy, mode, setMode, status, policy, setPolicy, deep, setDeep, webScope, setWebScope, fileCtx, removeFileCtx, clearFileCtx, openLearned } = chat
  const has = (f: string) => !status || status.features.includes(f)
  const modes = MODES.filter((x) => has(x.feature))
  const cur: Where = mode === 'hybrid' || mode === 'web' ? mode : 'documents'
  const isWeb = cur === 'web'
  const att = useAttachments()
  const [q, setQ] = useState('')
  const [taskFlag, setTaskFlag] = useState(false) // văn bản đến từ Mẫu câu hỏi: gửi kèm cờ task, giữ cả khi người dùng sửa, bỏ khi xóa hết
  // Câu hỏi mẫu lấy từ các bài mới cập nhật trong kho (không gợi ý chuyện kho không có)
  const [recent, setRecent] = useState<{ title: string; type: string }[]>([])
  useEffect(() => { get<{ items: { title: string; type: string }[] }>('/items', { limit: 3, sort: 'updated' }).then((r) => setRecent(r.items)).catch(() => undefined) }, [])
  const [docs, setDocs] = useState<{ id: number; title: string; type: ItemType }[]>([])
  const [hub, setHub] = useState<HubStart | null>(null) // cửa sổ đăng tài liệu mở từ tấm Mở rộng
  const [menu, setMenu] = useState(false) // tấm trượt "+": đính kèm, tiện ích, nguồn trả lời
  const [more, setMore] = useState(false) // tấm "⋯" của thanh trên
  const [tools, setTools] = useState(false) // tấm "Tiện ích" riêng cạnh nút + (chủ sản phẩm 21/11/2026: trả lại nút Tiện ích)
  const [hist, setHist] = useState(false)
  const [tplOpen, setTplOpen] = useState(false)
  const [fillSheet, setFillSheet] = useState(false) // Tiện ích "Hoàn thành tài liệu": chọn mẫu của công ty hoặc tệp từ máy
  const role = useAuth((s) => s.user)?.role
  const canUpload = can(role, 'upload')
  const stage = useReleaseStage((s) => s.stage)
  const adminPreview = useReleaseStage((s) => s.adminPreview)
  const menuOpen = useRef(false)
  const [view, setView] = useState<LocalFile | null>(null)
  const [mic, setMic] = useState<'off' | 'on' | 'busy'>('off')
  const wave = useVoiceWave()
  const rec = useRef<Recorder | null>(null)
  const ta = useRef<HTMLTextAreaElement>(null)
  const end = useRef<HTMLDivElement>(null)
  const sec = useRef<HTMLElement>(null)
  const foot = useRef<HTMLDivElement>(null)
  const [sugg, clearSugg] = useLearnedSuggestions(q, !busy && has('web_search') && !att.files.length)
  const visible = msgs.filter((m) => m.role !== 'sys' || !/hội thoại mới/.test(m.text))
  const empty = visible.length === 0
  // Điện thoại: đang trò chuyện thì khung chiếm cả màn hình -> cần đường quay lại. "Quay lại" đưa về màn hỏi ban đầu
  // (đoạn chat vẫn nằm ở Lịch sử); nút Back cứng của Android cũng làm đúng việc đó thay vì thoát trang.
  const leaveChat = () => { if (!useChat.getState().busy) useChat.getState().newConversation() }
  useEffect(() => {
    if (empty || !window.matchMedia('(max-width: 640px)').matches) return
    let mine = true
    document.body.classList.add('hc-full')
    window.history.pushState({ hcChat: 1 }, '')
    const t0 = Date.now()
    const onPop = () => {
      if (menuOpen.current || backOpenCount() > 0 || isOwnBackPop()) return // Back đóng tấm/hộp đang mở trước; chỉ khi không còn tấm nào mới rời đoạn chat
      if (Date.now() - t0 < 1500) return // popstate do trang vừa dựng / chuyển đường dẫn (không phải người dùng bấm Back): không xóa đoạn chat
      mine = false
      if (!/^#?\/?(\?.*)?$/.test(window.location.hash)) return // đang rời sang trang khác (Quay lại của trình duyệt): giữ nguyên đoạn chat, không xóa
      if (useChat.getState().busy) { mine = true; window.history.pushState({ hcChat: 1 }, ''); toast.info('Trợ lý đang trả lời. Bạn chờ xong hoặc bấm Dừng nhé.'); return }
      useChat.getState().newConversation()
    }
    window.addEventListener('popstate', onPop)
    return () => { document.body.classList.remove('hc-full'); window.removeEventListener('popstate', onPop); if (mine && window.history.state?.hcChat) window.history.back() }
  }, [empty])
  const lastAiId = [...visible].reverse().find((m) => m.role === 'ai')?.id
  const withFiles = att.files.length > 0 || (fileCtx.length > 0 && !isWeb)

  useEffect(() => { void chat.loadStatus(); if (chat.agentId) chat.selectAgent(null); if (chat.open) chat.setOpen(false) }, []) // eslint-disable-line
  // Mặc định tự chọn nguồn: tài liệu công ty trước, thiếu thì thêm hiểu biết chung có ghi rõ. Đổi nguồn nằm trong Tùy chọn.
  useEffect(() => { if (mode === 'documents' || mode === 'general') setMode('hybrid') }, []) // eslint-disable-line
  useEffect(() => { if (mode === 'general') setMode('documents') }, [mode, setMode])
  useEffect(() => { if (status && !modes.some((x) => x.k === cur)) setMode('documents') }, [status]) // eslint-disable-line
  useAnchorScroll(end, msgs.length, busy, !empty)
  // Ô nhập gọn 1 dòng, tự giãn khi gõ nhiều dòng, tối đa 6 dòng rồi cuộn trong ô
  useEffect(() => { const el = ta.current; if (!el) return; el.style.height = 'auto'; const lh = parseFloat(getComputedStyle(el).lineHeight) || 26; el.style.height = Math.min(lh * 6 + 12, el.scrollHeight) + 'px' }, [q])
  // Ô nhập nổi ở đáy: danh sách tin nhắn chạy phía sau, nên cần biết chiều cao ô nhập để chừa chỗ cuối danh sách (--hc-foot-h)
  useEffect(() => {
    const s = sec.current, f = foot.current
    if (!s || !f) return
    const root = document.documentElement
    const set = () => root.style.setProperty('--hc-foot-h', f.offsetHeight + 'px')
    set()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(set) : null
    ro?.observe(f)
    return () => { ro?.disconnect(); root.style.removeProperty('--hc-foot-h') }
  }, [empty, !!sec.current])
  // Điện thoại: bàn phím mở thì khung chat co theo vùng nhìn thấy thật (visualViewport), ô nhập bám trên bàn phím
  useEffect(() => {
    const s = sec.current, vv = window.visualViewport
    if (empty || !s || !vv || !window.matchMedia('(max-width: 640px)').matches) return
    const fit = () => { s.style.setProperty('--hc-vh', vv.height + 'px'); s.style.setProperty('--hc-top', vv.offsetTop + 'px') }
    fit()
    vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit)
    return () => { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); s.style.removeProperty('--hc-vh'); s.style.removeProperty('--hc-top') }
  }, [empty])
  useEffect(() => () => rec.current?.cancel(), [])
  // Nút "Hỏi trợ lý" ở thanh trên (trang chủ): đưa con trỏ về khung này
  useEffect(() => { const h = () => { ta.current?.focus(); ta.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }) }; window.addEventListener('rd:focus-chat', h); return () => window.removeEventListener('rd:focus-chat', h) }, [])
  // Dán ảnh ở bất kỳ đâu trên trang chủ
  useEffect(() => { const h = (e: globalThis.ClipboardEvent) => { const t = e.target as HTMLElement; if (t?.tagName === 'INPUT') return; att.onPaste(e) }; document.addEventListener('paste', h); return () => document.removeEventListener('paste', h) }, [att.onPaste])
  // Tệp và câu hỏi chuyển từ nơi khác (Chuyển âm thanh, kéo thả...): gửi luôn
  const pending = useRef<string | null>(null)
  useEffect(() => { const q0 = takeQueued(); if (q0?.files.length) { att.add(q0.files); pending.current = q0.question || '' } }, []) // eslint-disable-line
  useEffect(() => { if (pending.current !== null && att.files.length) { const t = pending.current; pending.current = null; void send(t) } }, [att.files.length]) // eslint-disable-line

  // Gõ tên tài liệu là thấy bài để mở thẳng, không cần hỏi AI
  useEffect(() => {
    const s = q.trim()
    if (s.length < 2 || s.length > 200 || taskFlag || att.files.length || isWeb) { setDocs([]); return }
    const h = setTimeout(() => { get<{ results: { id: number; title: string; type: ItemType }[] }>('/search', { q: s, limit: 4 }).then((r) => setDocs(r.results || [])).catch(() => setDocs([])) }, 300)
    return () => clearTimeout(h)
  }, [q, taskFlag, att.files.length, isWeb])
  // TT-02: gõ "Cho tôi xin mẫu …" (hoặc "xin mẫu …") là hiện mẫu công ty khớp theo tên, có dấu/không dấu, gõ dở cũng được
  const formQ = FORM_PREFIX.test(q) && !att.files.length && !taskFlag ? q.replace(FORM_PREFIX, '').trim() : null
  const [forms, setForms] = useState<FormHit[] | null>(null)
  useEffect(() => {
    if (formQ === null) { setForms(null); return }
    let live = true
    const h = setTimeout(() => { get<{ forms: FormHit[] }>('/fill/forms', { q: formQ }).then((r) => { if (live) setForms(r.forms || []) }).catch(() => { if (live) setForms([]) }) }, 250)
    return () => { live = false; clearTimeout(h) }
  }, [formQ])
  const aiDown = !!status && !status.ready
  // Điền giấy tờ ngay trong chat: tệp Word/Excel/CSV kèm lời nhắn kiểu "điền giúp" hoặc bấm nút "Điền giúp tôi"
  const FILL_WORDS = /(^|[^\p{L}])điền([^\p{L}]|$)/iu
  // Điền giấy tờ trong chat mở từ Cấp độ 1 (chủ sản phẩm duyệt 20/11/2026); trang riêng /autofill vẫn Cấp độ 2
  const fillOn = has('fill_template')
  const tplFile = fillOn ? att.files.find((f) => isTemplateName(f.name)) : undefined
  async function startFill(tf: LocalFile, text: string) {
    if (busy) return
    const extras = att.files.filter((f) => f !== tf)
    setQ(''); clearSugg(); setMenu(false); att.clear()
    await chat.fillStart(tf, text, extras)
  }
  async function pickTemplateToFill() {
    setMenu(false)
    try {
      const list = await pickLocalFiles(false)
      if (!list.length) return
      const tf = list.find((f) => isTemplateName(f.name))
      if (!tf) { toast.warn('Mẫu cần điền phải là tệp Word (.docx), Excel (.xlsx) hoặc .csv'); att.add(list); return }
      setQ(''); att.clear()
      await chat.fillStart(tf, q.trim(), list.filter((f) => f !== tf))
    } catch (e) { toast.error(e) }
  }
  const findDocs = (s: string) => nav(`/search?q=${encodeURIComponent(s.slice(0, 200))}`)

  async function send(textArg?: string, as: AskMode = cur) {
    if (busy || mic !== 'off') return
    // AI không dùng được: chuyển sang tìm trong tài liệu thay vì để người dùng gặp lỗi
    if (aiDown && !att.files.length && (textArg ?? q).trim().length >= 2) { findDocs((textArg ?? q).trim()); return }
    const t = (textArg ?? q).trim()
    const files = att.files
    const useFiles = files.length > 0 || (fileCtx.length > 0 && as !== 'web')
    if ((!useFiles && t.length < 1) || (useFiles && !files.length && !t)) return
    setQ(''); clearSugg(); setMenu(false)
    if (as !== cur) setMode(as)
    const tf = fillOn ? files.find((f) => isTemplateName(f.name)) : undefined
    if (tf && FILL_WORDS.test(t)) { await startFill(tf, t); return }
    if (useFiles) { att.clear(); await chat.askFile(files, t); return }
    await chat.ask(t, as, undefined, taskFlag ? { task: true } : undefined)
    setTaskFlag(false)
  }
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send() } }
  async function starter(t: string) {
    if (personal.some((p) => p.t === t)) trackHome('suggest_click', personal.find((p) => p.t === t)?.id)
    if (t.startsWith('Gửi ảnh')) { await att.pick(); return }
    if (STARTERS.file.some((s) => s.t === t) && !att.files.length && !fileCtx.length) { setQ(t); await att.pick(); return }
    void send(t)
  }

  async function startMic() {
    if (mic !== 'off') return
    if (!has('transcribe')) return toast.warn('Tính năng nói thành chữ đang tắt. Hãy báo quản trị viên.')
    try { rec.current = await startRecorder({ maxSeconds: 300, onLevel: wave.onLevel, onLimit: () => void stopMic() }); setMic('on') } catch (e) { toast.error((e as Error).message) }
  }
  async function stopMic() {
    const r = rec.current; if (!r) return
    rec.current = null; setMic('busy')
    try { const f = await r.stop(); if (f) { const said = (await transcribeFile(f)).text.replace(/\s+/g, ' ').trim(); if (said) setQ((c) => (c ? `${c} ${said}` : said)); else toast.warn('Không nghe rõ lời nói. Hãy thử lại.') } } catch (e) { toast.error(sttError(e)) } finally { setMic('off'); ta.current?.focus() }
  }

  const lastAsked = [...visible].reverse().find((m) => m.role === 'user')?.text?.trim() || ''
  const clip = (t: string) => (t.length > 30 ? `${t.slice(0, 29)}…` : t)
  const textStarters = recent.length
    ? [...recent.map((i) => (i.type === 'runbook' ? { icon: <Wrench size={17} />, t: `Khi gặp: ${clip(i.title)}` } : { icon: <FileText size={17} />, t: `Tóm tắt: ${clip(i.title)}` })), STARTERS.text[3]]
    : STARTERS.text
  // Gợi ý theo người: câu hỏi lấy từ tài liệu thật hợp phòng ban / thói quen của người này (GET /home/starters, không AI)
  const mine = useHomeStarters()
  const personal = (mine?.prompts || []).map((p) => ({ icon: <FileText size={17} />, t: p.text, id: p.item_id }))
  const dedupe = <T extends { t: string }>(l: T[]) => l.filter((x, i) => l.findIndex((y) => y.t === x.t) === i)
  const starters = dedupe(att.files.length || (fileCtx.length && !isWeb) ? STARTERS.file : isWeb ? STARTERS.web : personal.length >= 2 ? [...personal, STARTERS.text[3]] : textStarters)
  const placeholder = mic === 'on' ? 'Đang nghe… bấm ✓ khi nói xong' : mic === 'busy' ? 'Đang chuyển lời nói thành chữ…' : withFiles ? 'Hỏi về tệp…' : isWeb ? 'Hỏi điều cần tra cứu trên Internet…' : 'Nhập câu hỏi hoặc tên tài liệu'
  const tuned = policy !== 'auto' || deep || webScope !== 'balanced'
  // Tấm "+" (một tấm trượt từ dưới): Đính kèm · Tiện ích · Nguồn trả lời. Ô nhập chỉ còn +, mic, gửi.
  menuOpen.current = menu || more || hist || tools
  useBackClose(() => setTools(false), tools)
  useBackClose(() => setMenu(false), menu)
  useBackClose(() => setMore(false), more)
  const released = (to: string) => isPathReleased(to, role, stage, adminPreview)
  const utilities: { key: string; icon: ReactNode; t: string; on: () => void }[] = [
    ...(fillOn ? [{ key: 'fill', icon: <Wand2 size={19} />, t: 'Hoàn thành tài liệu', on: () => setFillSheet(true) }] : []),
    ...(released('/transcribe') ? [{ key: 'tr', icon: <AudioLines size={19} />, t: 'Chuyển âm thanh', on: () => nav('/transcribe') }] : []),
    ...(released('/compare') ? [{ key: 'cmp', icon: <GitCompare size={19} />, t: 'So sánh tài liệu', on: () => nav('/compare') }] : []),
    { key: 'tpl', icon: <TYPE_ICON.prompt size={19} />, t: 'Mẫu câu hỏi', on: () => setTplOpen(true) },
    ...(released('/doc-thanh-tieng') ? [{ key: 'tts', icon: <Volume2 size={19} />, t: 'Đọc thành tiếng', on: () => nav('/doc-thanh-tieng') }] : []),
    // "Đọc tệp bảo mật" tạm ẩn theo chủ sản phẩm 20/11/2026 (trang /my-file/private vẫn giữ). Bật lại: thêm mục key 'priv' vào đây.
  ]
  const TOOL_DESC: Record<string, string> = { fill: 'Điền mẫu đơn, hợp đồng', tr: 'Ghi âm thành chữ', cmp: 'Tìm điểm giống, khác', tpl: 'Lời dặn soạn sẵn cho AI', tts: 'Chữ thành giọng nói' }
  const row = (icon: ReactNode, t: string, on: () => void) => <button key={t} type="button" role="menuitem" className="sh-act" onClick={() => { setMenu(false); on() }}>{icon}{t}</button>
  const chatTitle = (() => { const t = (visible.find((m) => m.role === 'user')?.text || '').replace(/\s+/g, ' ').trim(); return t ? (t.length > 28 ? `${t.slice(0, 27)}…` : t) : 'Trợ lý' })()

  return (
    <section ref={sec} className={clsx('hc', !empty && 'active', att.over && 'over')} {...att.dropProps} aria-label="Trợ lý AI">
      {!empty ? <div className="hc-top">
        <button type="button" className="hc-back" aria-label="Quay lại" onClick={() => { if (window.history.state?.hcChat) window.history.back(); else leaveChat() }}><ArrowLeft size={20} /><span>Quay lại</span></button>
        <div className="min-w-0 flex-1"><b className="hc-title">{chatTitle}</b></div>
        <NewChatButton className="hc-hb icon" label={false} size={19} />
        <HistoryButton className="hc-hb icon" label={false} size={19} />
        <button className="hc-hb icon" onClick={() => setMore(true)} aria-label="Thêm" aria-haspopup="dialog"><MoreHorizontal size={19} /></button>
      </div> : null /* Màn trống: chỉ lời chào + ô nhập + vài gợi ý; Lịch sử nằm trong tấm "+" */}

      {!empty && (
        <div className="hc-msgs">
          {visible.map((m) => <Bubble key={m.id} m={m} latest={m.id === lastAiId} onPick={(t) => void send(t)} onOpen={(id) => nav(`/items/${id}`)} onSearch={(t) => nav(`/search?q=${encodeURIComponent(t)}`)} onAsk={(t, md) => void send(t, md)} />)}
          {busy && <Thinking kind={withFiles ? 'file' : isWeb ? 'web' : 'docs'} />}
          {!busy && visible[visible.length - 1]?.err && lastAsked && <button className="rd-btn secondary sm self-start" onClick={() => findDocs(lastAsked)}><Search size={16} />Tìm câu này trong tài liệu</button>}
          <div ref={end} />
        </div>)}

      <div className="hc-foot" ref={foot}>
        {fileCtx.length > 0 && !isWeb && (
          <div className="fc-ctx !mb-0">
            <span className="cap">Trợ lý đang xem:</span>
            {fileCtx.map((f, i) => <span key={`${f.name}|${f.size}`} className="fc-ctx-chip" title={f.name}><FileThumb name={f.name} bytes={f.bytes} className="fc-ctx-th" /><span className="truncate">{f.name}</span><button onClick={() => removeFileCtx(i)} aria-label={`Bỏ ${f.name}`}><X size={12} /></button></span>)}
            <button className="fc-ctx-done" onClick={clearFileCtx} title="Hỏi tiếp mà không kèm tệp">Xong với tệp</button>
          </div>)}
        {forms !== null && !busy && (
          <div className="ask-sugg" role="listbox" aria-label="Mẫu của công ty">
            <div className="cap"><Wand2 size={14} />{forms.length ? 'Mẫu của công ty khớp với tên anh/chị gõ — bấm để chọn:' : 'Chưa thấy mẫu nào khớp tên này. Anh/chị thử gõ ít chữ hơn, ví dụ "nghỉ việc".'}</div>
            {forms.map((f) => <button key={f.attachment_id} role="option" style={{ minHeight: 44 }} onClick={() => { setQ(''); void send(`Cho tôi xin mẫu ${f.title}`) }}><FileText size={15} /><span className="flex-1 min-w-0"><b>{f.title}</b><small>{f.name}</small></span><ArrowRight size={15} /></button>)}
          </div>)}
        {sugg.length > 0 && (
          <div className="ask-sugg">
            <div className="cap"><Sparkles size={14} />Đã có câu trả lời kiểm chứng cho câu hỏi tương tự — bấm để xem ngay:</div>
            {sugg.map((s) => <button key={s.id} onClick={() => { setQ(''); clearSugg(); void openLearned(s.id) }}><History size={15} /><span className="flex-1 min-w-0"><b>{s.question}</b><small>{s.topic} · kiểm chứng {new Date(s.learned_at).toLocaleDateString('vi-VN')}</small></span><ArrowRight size={15} /></button>)}
          </div>)}

        {tplFile && !busy && (
          <div className="hc-fill-hint">
            <Wand2 size={17} className="shrink-0" />
            <span className="flex-1 min-w-0"><b>{tplFile.name}</b> là biểu mẫu cần điền? Trợ lý điền giúp từ thông tin anh/chị nhắn và hồ sơ của anh/chị, giữ nguyên định dạng.</span>
            <button type="button" onClick={() => void startFill(tplFile, q.trim())}>Điền giúp tôi<ArrowRight size={15} /></button>
          </div>)}
        {q.trim().length >= 2 && !withFiles && (empty || docs.length > 0) && (
          <div className="hc-docs">
            {docs.map((d) => { const Ico = TYPE_ICON[d.type]; return <button key={d.id} onClick={() => nav(`/items/${d.id}`)}><Ico size={17} /><span>{d.title}</span></button> })}
            <div className="hc-docs-foot">
              <span>{aiDown ? 'Nhấn Enter để tìm trong tài liệu' : 'Nhấn Enter để hỏi trợ lý'}</span>
              {!aiDown && <button onClick={() => findDocs(q.trim())}>Xem tất cả tài liệu phù hợp</button>}
            </div>
          </div>)}
        <div className="fc-box">
          <AttachTray files={att.files} onRemove={att.remove} onOpen={setView} />
          <textarea ref={ta} rows={1} value={q} maxLength={TASK_MAX} placeholder={placeholder} readOnly={mic !== 'off'} onChange={(e) => { setQ(e.target.value); if (!e.target.value.trim()) setTaskFlag(false) }} onKeyDown={onKey} aria-label="Câu hỏi cho trợ lý" />
          <div className="fc-bar">
            <button className={clsx('fc-ico', tuned && 'chg')} onClick={() => setMenu(true)} aria-label="Thêm: tệp, nguồn trả lời" aria-haspopup="dialog"><Plus size={21} /></button>
            {utilities.length > 0 && <button className="fc-ico" onClick={() => setTools(true)} aria-label="Tiện ích" title="Tiện ích" aria-haspopup="dialog"><LayoutGrid size={19} /></button>}
            {tplOpen && <PromptSheet onClose={() => setTplOpen(false)} onUse={(t) => { setTplOpen(false); setQ(t.slice(0, TASK_MAX)); setTaskFlag(true); if (t.length > TASK_MAX) toast.warn('Lời dặn dài quá 6000 ký tự, đã cắt bớt.'); setTimeout(() => ta.current?.focus(), 50) }} />}
            {mic === 'on' && <VoiceWave wave={wave} label="Đang nghe, bấm ✓ khi nói xong" />}
            <div className="ml-auto flex items-center gap-2">
              {empty && mic === 'off' && <HistoryButton className="fc-ico fc-hist" size={18} />}{/* Lịch sử luôn nhìn thấy ở màn trống, cạnh mic (chủ sản phẩm 23/11/2026: giấu trong + thì không ai xem) */}
              {mic === 'off' ? <button className="fc-ico" onClick={() => void startMic()} title="Nói để nhập câu hỏi" aria-label="Nói thành chữ"><Mic size={19} /></button>
                : <>{mic === 'on' && <button className="fc-ico" onClick={() => { rec.current?.cancel(); rec.current = null; setMic('off') }} aria-label="Hủy ghi âm"><X size={18} /></button>}
                  <button className="fc-ico on" onClick={() => void stopMic()} disabled={mic === 'busy'} aria-label="Xong">{mic === 'busy' ? <Loader2 size={18} className="animate-spin" /> : <Check size={19} />}</button></>}
              <button className="fc-send" onClick={() => void send()} disabled={busy || mic !== 'off' || (!att.files.length && q.trim().length < 1)} aria-label="Gửi" title="Gửi (Enter)">{busy ? <Loader2 size={18} className="animate-spin" /> : isWeb && !withFiles ? <Search size={18} /> : <ArrowUp size={20} />}</button>
            </div>
          </div>
        </div>
        {!empty && <p className="hc-disclaimer">Trợ lý AI có thể mắc sai sót, anh/chị nên kiểm tra lại thông tin quan trọng.</p>}
        {empty && !q.trim() && mic === 'off' && (
          <div className="hc-starters" aria-label="Gợi ý câu hỏi">
            {starters.slice(0, 4).map((s) => <button key={s.t} type="button" onClick={() => void starter(s.t)}>{s.t}</button>)}
          </div>)}
      </div>

      {hub && <UploadHub start={hub} onClose={() => setHub(null)} />}
      {fillSheet && (
        <Sheet title="Hoàn thành tài liệu" onClose={() => setFillSheet(false)}>
          <div className="sh-acts" role="menu">
            <div className="sh-cap">Chọn mẫu cần điền</div>
            <button type="button" role="menuitem" className="sh-act" style={{ minHeight: 44 }} onClick={() => { setFillSheet(false); if (released('/autofill')) nav('/autofill'); else setQ('Cho tôi xin mẫu ') }}><Wand2 size={19} />Chọn mẫu của công ty{released('/autofill') ? '' : ' (gõ tên mẫu)'}</button>
            <button type="button" role="menuitem" className="sh-act" style={{ minHeight: 44 }} onClick={() => { setFillSheet(false); void pickTemplateToFill() }}><Paperclip size={19} />Chọn tệp mẫu từ máy (Word, Excel, CSV)</button>
            <p className="m-0 px-3 pb-2 text-[0.85em] text-muted">Trợ lý điền các ô trống bằng thông tin anh/chị đưa; thông tin cá nhân được che trước khi gửi.</p>
          </div>
        </Sheet>)}
      {menu && (
        <Sheet title="Mở rộng" onClose={() => setMenu(false)}>
          <div className="sh-acts hc-plus" role="menu">
            <div className="sh-cap">Đính kèm</div>
            {row(<Paperclip size={19} />, 'Tải tệp hoặc ảnh', () => void att.pick())}
            {row(<AudioLines size={19} />, 'Thêm tệp âm thanh', () => void att.pick('audio'))}
            {canUpload && <div className="sh-cap">Đóng góp tài liệu</div>}
            {canUpload && <UploadButtons list onPicked={() => setMenu(false)} onOpen={(k) => { setMenu(false); setHub(k) }} />}
            {modes.length > 1 && <div className="sh-cap">Nguồn trả lời</div>}
            {modes.length > 1 && <div className="hc-seg" role="radiogroup" aria-label="Nguồn trả lời">{modes.map((x) => <button key={x.k} type="button" role="radio" aria-checked={cur === x.k} className={clsx(cur === x.k && 'on')} title={x.d} onClick={() => setMode(x.k)}>{x.icon}<span>{x.t}</span></button>)}</div>}
            {isWeb ? (
              <label className="hc-sel"><Globe2 size={16} />Tìm ở<select value={webScope} onChange={(e) => setWebScope(e.target.value as WebScope)}>{(Object.keys(WEB_SCOPE_LABEL) as WebScope[]).map((k) => <option key={k} value={k}>{WEB_SCOPE_LABEL[k]}</option>)}</select></label>
            ) : (<>
              <label className="hc-sel"><ShieldCheck size={16} />Dùng<select value={policy} onChange={(e) => setPolicy(e.target.value as never)}><option value="auto">Tất cả tài liệu</option><option value="reviewed">Chỉ bài đã duyệt</option><option value="official">Chỉ bản chính thức</option></select></label>
              <button type="button" className={clsx('sh-act hc-deep', deep && 'on')} aria-pressed={deep} onClick={() => setDeep(!deep)}>{deep ? <CheckCircle2 size={19} /> : <Search size={19} />}Đọc kỹ hơn</button>
            </>)}
          </div>
        </Sheet>)}
      {tools && (
        <Sheet title="Tiện ích" onClose={() => setTools(false)}>
          <div className="sh-acts hc-tools" role="menu">
            {utilities.map((u) => <button key={u.key} type="button" role="menuitem" className="sh-act hc-tool" onClick={() => { setTools(false); u.on() }}>{u.icon}<span className="hc-tool-t" style={{ display: 'flex', flexDirection: 'column', gap: 2, alignItems: 'flex-start', textAlign: 'left', minWidth: 0 }}><b>{u.t}</b>{TOOL_DESC[u.key] && <small style={{ display: 'block', fontSize: 13, fontWeight: 400, color: '#6b7280' }}>{TOOL_DESC[u.key]}</small>}</span></button>)}
          </div>
        </Sheet>)}
      {more && (
        <Sheet title="Đoạn chat này" onClose={() => setMore(false)}>
          <div className="sh-acts" role="menu">
            <button type="button" role="menuitem" className="sh-act danger" onClick={() => { setMore(false); void discardChat() }}><Trash2 size={19} />Xóa đoạn chat này</button>
          </div>
        </Sheet>)}
      {hist && <HistoryPanel onClose={() => setHist(false)} />}

      {att.over && <div className="fc-drop-over"><UploadCloud size={34} />Thả tệp vào đây để hỏi trợ lý</div>}
      {view?.bytes && <PreviewModal src={{ type: 'local', name: view.name, bytes: view.bytes }} onClose={() => setView(null)} />}
    </section>)
}

/** Trang /my-file/private: đọc tệp ngay trên máy (giấy tờ nhạy cảm), không gửi tệp đi nguyên vẹn */
export function PrivateFilePage({ children }: { children: ReactNode }) {
  const nav = useNavigate()
  return (
    <div className="flex flex-col gap-5 max-w-[980px] mx-auto w-full">
      <div className="flex items-end justify-between gap-3 flex-wrap">
        <div><h1 className="rd-h2 !text-[1.6em] !mb-0"><Lock size={26} className="text-brand-fg" />Đọc tệp bảo mật</h1>
          <p className="rd-sub !mb-0 !mt-1">Dành cho giấy tờ nhạy cảm: tệp được đọc ngay trên máy này, chỉ vài đoạn chữ liên quan được gửi cho trợ lý.</p></div>
        <button className="rd-btn secondary sm" onClick={() => nav('/')}><MessageCircleQuestion size={17} />Về khung trợ lý</button>
      </div>
      {children}
    </div>)
}
