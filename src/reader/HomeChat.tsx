// Khung trò chuyện lớn ở trang chủ: gộp trợ lý (tài liệu công ty / + kiến thức chung / tìm trên Internet) và hỏi về tệp
// (ảnh, PDF, Word, Excel, ghi âm: AI nhìn và đọc trực tiếp) vào MỘT khung kiểu ChatGPT. Dùng chung hội thoại với thanh trợ lý
// ở các trang khác (store useChat). Trên trang chủ không còn cửa sổ trợ lý nhỏ.
import { useAnchorScroll } from '../components/chat/useAnchorScroll'
import { KeyboardEvent, ReactNode, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import clsx from 'clsx'
import {
  ArrowRight, ArrowUp, AudioLines, BookOpen, Check, CheckCircle2, FileText, GitCompare, Globe2, History, ImagePlus, Lightbulb, ListChecks, Loader2, Lock,
  MessageCircleQuestion, Mic, Paperclip, Plus, RotateCcw, ScanText, Search, ShieldCheck, SlidersHorizontal, Sparkles, Trash2, UploadCloud, Wand2, Wrench, X,
} from 'lucide-react'
import { LocalFile, get } from '../lib/api'
import { Recorder, startRecorder, sttError, transcribeFile } from '../lib/stt'
import { VoiceWave, useVoiceWave } from '../components/ui/VoiceWave'
import Thinking from '../components/chat/Thinking'
import { HistoryButton, NewChatButton, discardChat } from '../components/chat/ChatThreads'
import { AskMode, WEB_SCOPE_LABEL, WebScope, useChat } from '../store/chat'
import { toast } from '../store/ui'
import { AttachTray, FileThumb, useAttachments } from '../components/FileKit'
import { PreviewModal } from '../components/FileViewer'
import { Bubble, useLearnedSuggestions } from './Assistant'
import { TYPE_ICON } from './common'
import { queueTemplate, takeQueued } from './fileQueue'
import { isTemplateName } from '../components/Autofill'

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
    { icon: <Globe2 size={17} />, t: 'Cách ký số một file PDF bằng USB token?' },
  ],
  file: [
    { icon: <FileText size={17} />, t: 'Tệp này nói về gì? Tóm tắt giúp tôi' },
    { icon: <ScanText size={17} />, t: 'Đọc lại toàn bộ chữ trong ảnh/tệp' },
    { icon: <ListChecks size={17} />, t: 'Liệt kê các con số, ngày tháng, tên quan trọng' },
    { icon: <Wrench size={17} />, t: 'Ảnh chụp lỗi này nghĩa là gì, xử lý thế nào?' },
  ],
}

/** manager: đặt trong giao diện Quản lý, nơi không có trang /browse và /my-file của giao diện Văn phòng */
export default function HomeChat({ manager = false }: { manager?: boolean }) {
  const nav = useNavigate()
  const chat = useChat()
  const { msgs, busy, mode, setMode, status, policy, setPolicy, deep, setDeep, webScope, setWebScope, fileCtx, removeFileCtx, clearFileCtx, openLearned } = chat
  const has = (f: string) => !status || status.features.includes(f)
  const modes = MODES.filter((x) => has(x.feature))
  const cur: Where = mode === 'hybrid' || mode === 'web' ? mode : 'documents'
  const isWeb = cur === 'web'
  const att = useAttachments()
  const [q, setQ] = useState('')
  // Câu hỏi mẫu lấy từ các bài mới cập nhật trong kho (không gợi ý chuyện kho không có)
  const [recent, setRecent] = useState<{ title: string; type: string }[]>([])
  useEffect(() => { get<{ items: { title: string; type: string }[] }>('/items', { limit: 3, sort: 'updated' }).then((r) => setRecent(r.items)).catch(() => undefined) }, [])
  const [docs, setDocs] = useState<{ id: number; title: string; type: ItemType }[]>([])
  const [menu, setMenu] = useState(false)
  const [showOpts, setShowOpts] = useState(false)
  const [view, setView] = useState<LocalFile | null>(null)
  const [mic, setMic] = useState<'off' | 'on' | 'busy'>('off')
  const wave = useVoiceWave()
  const rec = useRef<Recorder | null>(null)
  const ta = useRef<HTMLTextAreaElement>(null)
  const end = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const [sugg, clearSugg] = useLearnedSuggestions(q, !busy && has('web_search') && !att.files.length)
  const visible = msgs.filter((m) => m.role !== 'sys' || !/hội thoại mới/.test(m.text))
  const empty = visible.length === 0
  const lastAiId = [...visible].reverse().find((m) => m.role === 'ai')?.id
  const withFiles = att.files.length > 0 || (fileCtx.length > 0 && !isWeb)

  useEffect(() => { void chat.loadStatus(); if (chat.agentId) chat.selectAgent(null); if (chat.open) chat.setOpen(false) }, []) // eslint-disable-line
  // Mặc định tự chọn nguồn: tài liệu công ty trước, thiếu thì thêm hiểu biết chung có ghi rõ. Đổi nguồn nằm trong Tùy chọn.
  useEffect(() => { if (mode === 'documents' || mode === 'general') setMode('hybrid') }, []) // eslint-disable-line
  useEffect(() => { if (mode === 'general') setMode('documents') }, [mode, setMode])
  useEffect(() => { if (status && !modes.some((x) => x.k === cur)) setMode('documents') }, [status]) // eslint-disable-line
  useAnchorScroll(end, msgs.length, busy, !empty)
  useEffect(() => { const el = ta.current; if (!el) return; el.style.height = 'auto'; el.style.height = Math.min(200, el.scrollHeight) + 'px' }, [q])
  useEffect(() => { const h = (e: MouseEvent) => { if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenu(false) }; document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h) }, [])
  useEffect(() => () => rec.current?.cancel(), [])
  // Nút "Hỏi trợ lý" ở thanh trên (trang chủ): đưa con trỏ về khung này
  useEffect(() => { const h = () => { ta.current?.focus(); ta.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }) }; window.addEventListener('rd:focus-chat', h); return () => window.removeEventListener('rd:focus-chat', h) }, [])
  // Dán ảnh ở bất kỳ đâu trên trang chủ
  useEffect(() => { const h = (e: globalThis.ClipboardEvent) => { const t = e.target as HTMLElement; if (t?.tagName === 'INPUT') return; att.onPaste(e) }; document.addEventListener('paste', h); return () => document.removeEventListener('paste', h) }, [att.onPaste])
  // Tệp và câu hỏi chuyển từ nơi khác (Chép lời ghi âm, kéo thả...): gửi luôn
  const pending = useRef<string | null>(null)
  useEffect(() => { const q0 = takeQueued(); if (q0?.files.length) { att.add(q0.files); pending.current = q0.question || '' } }, []) // eslint-disable-line
  useEffect(() => { if (pending.current !== null && att.files.length) { const t = pending.current; pending.current = null; void send(t) } }, [att.files.length]) // eslint-disable-line

  // Gõ tên tài liệu là thấy bài để mở thẳng, không cần hỏi AI
  useEffect(() => {
    const s = q.trim()
    if (s.length < 2 || att.files.length || isWeb) { setDocs([]); return }
    const h = setTimeout(() => { get<{ results: { id: number; title: string; type: ItemType }[] }>('/search', { q: s, limit: 4 }).then((r) => setDocs(r.results || [])).catch(() => setDocs([])) }, 300)
    return () => clearTimeout(h)
  }, [q, att.files.length, isWeb])
  const aiDown = !!status && !status.ready
  const findDocs = (s: string) => nav(`/search?q=${encodeURIComponent(s)}`)

  async function send(textArg?: string, as: AskMode = cur) {
    if (busy || mic !== 'off') return
    // AI không dùng được: chuyển sang tìm trong tài liệu thay vì để người dùng gặp lỗi
    if (aiDown && !att.files.length && (textArg ?? q).trim().length >= 2) { findDocs((textArg ?? q).trim()); return }
    const t = (textArg ?? q).trim()
    const files = att.files
    const useFiles = files.length > 0 || (fileCtx.length > 0 && as !== 'web')
    if ((!useFiles && t.length < 3) || (useFiles && !files.length && !t)) return
    setQ(''); clearSugg(); setMenu(false)
    if (as !== cur) setMode(as)
    if (useFiles) { att.clear(); await chat.askFile(files, t); return }
    await chat.ask(t, as)
  }
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send() } }
  async function starter(t: string) {
    if (t.startsWith('Gửi ảnh')) { await att.pick(); return }
    if (STARTERS.file.some((s) => s.t === t) && !att.files.length && !fileCtx.length) { setQ(t); await att.pick(); return }
    void send(t)
  }

  async function startMic() {
    if (mic !== 'off') return
    if (!has('transcribe')) return toast.warn('Tính năng nói thành chữ bằng AI đang tắt. Hãy báo quản trị viên.')
    try { rec.current = await startRecorder({ maxSeconds: 300, onLevel: wave.onLevel, onLimit: () => void stopMic() }); setMic('on') } catch (e) { toast.error((e as Error).message) }
  }
  async function stopMic() {
    const r = rec.current; if (!r) return
    rec.current = null; setMic('busy')
    try { const f = await r.stop(); if (f) { const said = (await transcribeFile(f)).text.replace(/\s+/g, ' ').trim(); if (said) setQ((c) => (c ? `${c} ${said}` : said)); else toast.warn('Không nghe rõ lời nói. Hãy thử lại.') } } catch (e) { toast.error(sttError(e)) } finally { setMic('off'); ta.current?.focus() }
  }

  const lastAsked = [...visible].reverse().find((m) => m.role === 'user')?.text?.trim() || ''
  const clip = (t: string) => (t.length > 58 ? `${t.slice(0, 57)}…` : t)
  const textStarters = recent.length
    ? [...recent.map((i) => (i.type === 'runbook' ? { icon: <Wrench size={17} />, t: `Làm thế nào khi gặp: ${clip(i.title)}?` } : { icon: <FileText size={17} />, t: `Tóm tắt nội dung bài: ${clip(i.title)}` })), STARTERS.text[3]]
    : STARTERS.text
  const starters = att.files.length || (fileCtx.length && !isWeb) ? STARTERS.file : isWeb ? STARTERS.web : textStarters
  const placeholder = mic === 'on' ? 'Đang nghe… bấm ✓ khi nói xong' : mic === 'busy' ? 'AI đang chép lời…' : withFiles ? 'Hỏi về tệp…' : isWeb ? 'Hỏi điều cần tra cứu trên Internet…' : 'Nhập câu hỏi hoặc tên tài liệu'
  const tuned = policy !== 'auto' || deep || webScope !== 'balanced'

  return (
    <section className={clsx('hc', !empty && 'active', att.over && 'over')} {...att.dropProps} aria-label="Trợ lý AI">
      {!empty ? <div className="hc-top">
        <div className="min-w-0 flex-1"><b>Trợ lý</b>{withFiles && <small>Đang hỏi về tệp của bạn</small>}</div>
        <NewChatButton className="hc-hb" />
        <HistoryButton className="hc-hb" />
        <button className="hc-hb icon" onClick={() => void discardChat()} title="Xóa đoạn chat này" aria-label="Xóa đoạn chat này"><Trash2 size={16} /></button>
      </div> : <div className="hc-top hc-top-empty"><span className="flex-1" /><HistoryButton className="hc-hb" /></div>}

      {!empty && (
        <div className="hc-msgs">
          {visible.map((m) => <Bubble key={m.id} m={m} latest={m.id === lastAiId} onPick={(t) => void send(t)} onOpen={(id) => nav(`/items/${id}`)} onSearch={(t) => nav(`/search?q=${encodeURIComponent(t)}`)} onAsk={(t, md) => void send(t, md)} />)}
          {busy && <Thinking kind={withFiles ? 'file' : isWeb ? 'web' : 'docs'} />}
          {!busy && visible[visible.length - 1]?.err && lastAsked && <button className="rd-btn secondary sm self-start" onClick={() => findDocs(lastAsked)}><Search size={16} />Tìm câu này trong tài liệu</button>}
          <div ref={end} />
        </div>)}

      <div className="hc-foot">
        {fileCtx.length > 0 && !isWeb && (
          <div className="fc-ctx !mb-0">
            <span className="cap">AI đang xem:</span>
            {fileCtx.map((f, i) => <span key={`${f.name}|${f.size}`} className="fc-ctx-chip" title={f.name}><FileThumb name={f.name} bytes={f.bytes} className="fc-ctx-th" /><span className="truncate">{f.name}</span><button onClick={() => removeFileCtx(i)} aria-label={`Bỏ ${f.name}`}><X size={12} /></button></span>)}
            <button className="fc-ctx-done" onClick={clearFileCtx} title="Hỏi tiếp mà không kèm tệp">Xong với tệp</button>
          </div>)}
        {sugg.length > 0 && (
          <div className="ask-sugg">
            <div className="cap"><Sparkles size={14} />Đã có câu trả lời kiểm chứng cho câu hỏi tương tự — bấm để xem ngay:</div>
            {sugg.map((s) => <button key={s.id} onClick={() => { setQ(''); clearSugg(); void openLearned(s.id) }}><History size={15} /><span className="flex-1 min-w-0"><b>{s.question}</b><small>{s.topic} · kiểm chứng {new Date(s.learned_at).toLocaleDateString('vi-VN')}</small></span><ArrowRight size={15} /></button>)}
          </div>)}

        {(() => { const tf = att.files.find((f) => isTemplateName(f.name)); return tf && has('fill_template') ? (
          <div className="hc-fill-hint">
            <Wand2 size={17} className="shrink-0" />
            <span className="flex-1 min-w-0"><b>{tf.name}</b> là biểu mẫu cần điền? Lưu làm mẫu để AI điền giúp từ thông tin bạn gửi, giữ nguyên định dạng.</span>
            <button onClick={() => { queueTemplate(tf); att.remove(att.files.indexOf(tf)); nav('/autofill') }}>Điền giấy tờ<ArrowRight size={15} /></button>
          </div>) : null })()}
        <div className="fc-box">
          <AttachTray files={att.files} onRemove={att.remove} onOpen={setView} />
          <textarea ref={ta} rows={1} value={q} maxLength={2000} placeholder={placeholder} readOnly={mic !== 'off'} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey} aria-label="Câu hỏi cho trợ lý" />
          <div className="fc-bar">
            <div className="relative" ref={menuRef}>
              <button className="fc-ico" onClick={() => setMenu(!menu)} aria-label="Thêm tệp và công cụ" title="Thêm tệp, ảnh và công cụ"><Plus size={20} /></button>
              {menu && (
                <div className="fc-menu" role="menu">
                  <button role="menuitem" onClick={() => { setMenu(false); void att.pick() }}><Paperclip size={18} /><span><b>Tải tệp lên để hỏi</b><small>PDF, Word, Excel, PowerPoint, văn bản</small></span></button>
                  <button role="menuitem" onClick={() => { setMenu(false); void att.pick('image') }}><ImagePlus size={18} /><span><b>Thêm ảnh</b><small>Ảnh chụp, ảnh màn hình (hoặc dán Ctrl+V)</small></span></button>
                  <button role="menuitem" onClick={() => { setMenu(false); void att.pick('audio') }}><AudioLines size={18} /><span><b>Thêm file ghi âm</b><small>AI chép lời rồi trả lời</small></span></button>
                  <button role="menuitem" onClick={() => { setMenu(false); setShowOpts(!showOpts) }}><SlidersHorizontal size={18} /><span><b>Cách trả lời{tuned ? ' (đã đổi)' : ''}</b><small>Nguồn tài liệu, Internet, đọc kỹ hơn</small></span></button>
                  <div className="sep" />
                  <button role="menuitem" onClick={() => { setMenu(false); nav('/autofill') }}><Wand2 size={18} /><span><b>Điền giấy tờ</b><small>Đơn, hợp đồng, bảng kê: trợ lý điền giúp từ thông tin bạn đưa</small></span></button>
                  <button role="menuitem" onClick={() => { setMenu(false); nav('/transcribe') }}><AudioLines size={18} /><span><b>Ghi âm thành chữ</b><small>Biến ghi âm cuộc họp, cuộc gọi thành văn bản</small></span></button>
                  <button role="menuitem" onClick={() => { setMenu(false); nav('/compare') }}><GitCompare size={18} /><span><b>So sánh các bài</b><small>Bài nào đúng hơn?</small></span></button>
                  <button role="menuitem" onClick={() => { setMenu(false); nav(manager ? '/kho-tri-thuc?kho=all&xem=ds&type=prompt' : '/browse/type/prompt') }}><TYPE_ICON.prompt size={18} /><span><b>Câu lệnh AI mẫu</b><small>Điền thông tin rồi sao chép</small></span></button>
                  {!manager && <button role="menuitem" onClick={() => { setMenu(false); nav('/my-file/private') }}><Lock size={18} /><span><b>Đọc tệp riêng tư trên máy</b><small>Giấy tờ nhạy cảm: tệp không gửi đi nguyên vẹn</small></span></button>}
                </div>)}
            </div>
            {mic === 'on' && <VoiceWave wave={wave} label="Đang nghe, bấm ✓ khi nói xong" />}
            <div className="ml-auto flex items-center gap-2">
              {mic === 'off' ? <button className="fc-ico" onClick={() => void startMic()} title="Nói để nhập câu hỏi (AI chép lời)" aria-label="Nói thành chữ"><Mic size={19} /></button>
                : <>{mic === 'on' && <button className="fc-ico" onClick={() => { rec.current?.cancel(); rec.current = null; setMic('off') }} aria-label="Hủy ghi âm"><X size={18} /></button>}
                  <button className="fc-ico on" onClick={() => void stopMic()} disabled={mic === 'busy'} aria-label="Xong">{mic === 'busy' ? <Loader2 size={18} className="animate-spin" /> : <Check size={19} />}</button></>}
              <button className="fc-send" onClick={() => void send()} disabled={busy || mic !== 'off' || (!att.files.length && q.trim().length < 3)} aria-label="Gửi" title="Gửi (Enter)">{busy ? <Loader2 size={18} className="animate-spin" /> : isWeb && !withFiles ? <Search size={18} /> : <ArrowUp size={20} />}</button>
            </div>
          </div>
        </div>

        {q.trim().length >= 2 && !withFiles && (
          <div className="hc-docs">
            {docs.map((d) => { const Ico = TYPE_ICON[d.type]; return <button key={d.id} onClick={() => nav(`/items/${d.id}`)}><Ico size={17} /><span>{d.title}</span></button> })}
            <div className="hc-docs-foot">
              <span>{aiDown ? 'Nhấn Enter để tìm trong tài liệu' : 'Nhấn Enter để hỏi trợ lý'}</span>
              {!aiDown && <button onClick={() => findDocs(q.trim())}>Xem tất cả tài liệu phù hợp</button>}
            </div>
          </div>)}
        {(showOpts || withFiles) && <div className="ask-opts hc-opts">
          {showOpts && modes.length > 1 && <label className="opt sel" title="Trợ lý tìm câu trả lời ở đâu"><BookOpen size={14} />Nguồn:<select value={cur} onChange={(e) => setMode(e.target.value as Where)} aria-label="Nguồn trả lời">{modes.map((x) => <option key={x.k} value={x.k}>{x.t}</option>)}</select></label>}
          {showOpts && (isWeb && !withFiles ? (<>
            <label className="opt sel" title="Trang nào được dùng làm nguồn"><Globe2 size={14} />Tìm ở:<select value={webScope} onChange={(e) => setWebScope(e.target.value as WebScope)}>{(Object.keys(WEB_SCOPE_LABEL) as WebScope[]).map((s) => <option key={s} value={s}>{WEB_SCOPE_LABEL[s]}</option>)}</select></label>
          </>) : (<>
            <label className="opt sel" title="Trợ lý được dùng tài liệu nào của công ty"><ShieldCheck size={14} />Dùng:<select value={policy} onChange={(e) => setPolicy(e.target.value as never)}><option value="auto">Tất cả tài liệu</option><option value="reviewed">Chỉ bài đã duyệt</option><option value="official">Chỉ bản chính thức</option></select></label>
            {!withFiles && <button className={clsx('opt', deep && 'on')} aria-pressed={deep} onClick={() => setDeep(!deep)} title="Đọc thêm các bài cùng chủ đề trước khi trả lời: kỹ hơn nhưng chậm hơn">{deep ? <CheckCircle2 size={14} /> : <Search size={14} />}Đọc kỹ hơn</button>}
          </>))}
          {showOpts && isWeb && !withFiles && <span className="opt note"><Lock size={13} />Chỉ gửi câu hỏi, không gửi tài liệu công ty</span>}
          {withFiles && <span className="opt note" title="Ở chế độ Tìm trên Internet thì chỉ trả lời theo tệp">{cur === 'web' ? 'Chỉ trả lời theo tệp' : 'Trợ lý xem tệp và đối chiếu tài liệu công ty'}</span>}
        </div>}

        {empty && withFiles && (
          <div className="hc-starters">
            {starters.map((s) => <button key={s.t} onClick={() => void starter(s.t)}>{s.icon}<span>{s.t}</span></button>)}
          </div>)}
      </div>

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
        <div><h1 className="rd-h2 !text-[1.6em] !mb-0"><Lock size={26} className="text-brand-600" />Đọc tệp riêng tư trên máy</h1>
          <p className="rd-sub !mb-0 !mt-1">Dành cho giấy tờ nhạy cảm: tệp được đọc ngay trên máy này, chỉ vài đoạn chữ liên quan được gửi cho trợ lý.</p></div>
        <button className="rd-btn secondary sm" onClick={() => nav('/')}><MessageCircleQuestion size={17} />Về khung trợ lý</button>
      </div>
      {children}
    </div>)
}
