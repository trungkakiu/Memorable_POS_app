// Hỏi trợ lý cho khối Sản xuất: nói hoặc chụp ảnh là hỏi được, câu trả lời ngắn, chữ to, có nút "Nghe đọc".
// Trợ lý dùng tài liệu công ty trước, thiếu thì thêm hiểu biết chung (ghi rõ là không phải tài liệu công ty).
import { procedureLink } from '../components/chat/ProcedureCard'
import { DocCard } from '../components/chat/DocCard'
import { AiDownEscape } from '../components/chat/AiDownEscape'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import clsx from 'clsx'
import { Camera, CloudOff, Keyboard, Loader2, MessageCircleQuestion, Mic, RotateCcw, Send, Square, UserRound, Volume2, VolumeX, X, Phone, BookOpenCheck, Play } from 'lucide-react'
import { LocalFile, pickLocalFiles } from '../lib/api'
import { useChat } from '../store/chat'
import { toast } from '../store/ui'
import { VoiceWave } from '../components/ui/VoiceWave'
import { Md } from '../components/shared'
import { speak, stopSpeak, useCanSpeak } from './speak'
import { useVoice } from './voice'
import { DocSuggestions, LevelBlockedCard } from '../components/chat/LevelBlocked'
import { AskExpertCard, AskExpertDialog, canAskExpert } from '../components/chat/AskExpert'
import { useOffline } from '../lib/offline'
import StepsAnswer from './StepsAnswer'
import { HistoryButton, NewChatButton } from '../components/chat/ChatThreads'

// Câu hỏi mẫu cho người chưa biết nên hỏi gì: chạm là hỏi luôn
const EXAMPLES = ['Máy sấy báo lỗi nhiệt độ thì làm gì?', 'Độ ẩm trà sau sấy bao nhiêu là đạt?', 'Cách vệ sinh máy sao trà?']

// Bỏ ký hiệu trích nguồn kiểu [1], [#12] cho dễ đọc (nguồn đã ghi riêng ở dưới)
const clean = (t: string) => t.replace(/\s*\[(?:doc:)?(#?\d+(,\s*#?\d+)*)\]/g, '').trim()

const FOLLOW_UP_WORDS = 4 // câu hỏi tối đa từng này từ, hỏi trong vòng 10 phút sau câu trả lời trước, được coi là hỏi tiếp
const FOLLOW_UP_WINDOW_MS = 10 * 60 * 1000

export default function FieldAsk() {
  const nav = useNavigate()
  const [sp] = useSearchParams()
  const chat = useChat()
  const canSpeak = useCanSpeak()
  const [text, setText] = useState('')
  const [typing, setTyping] = useState(false)
  const [photo, setPhoto] = useState<LocalFile | null>(null)
  const [reading, setReading] = useState(false)
  const [slow, setSlow] = useState(false)
  const offline = useOffline((s) => s.offline)
  const [askBoss, setAskBoss] = useState(false)
  const lastAnswerAt = useRef(0) // lúc nhận câu trả lời gần nhất (không tính tin lưu từ phiên cũ)
  const byVoice = useRef(false) // hỏi bằng giọng nói thì tự đọc to câu trả lời
  const voice = useVoice((t) => { if (photo) setText(t); else { byVoice.current = true; void send(t) } })
  // Bấm "Nói để hỏi" / "Chụp ảnh để hỏi" ở trang chủ: bật micro / mở máy ảnh luôn, đỡ một lần bấm
  const auto = useRef(false)
  useEffect(() => {
    if (auto.current) return
    auto.current = true
    const how = sp.get('cach')
    if (how === 'noi') { chat.newConversation(); voice.start() }
    else if (how === 'anh') { chat.newConversation(); void takePhoto() }
  }, []) // eslint-disable-line

  // Khối Sản xuất: tài liệu công ty trước, thiếu thì thêm hiểu biết chung (có ghi rõ)
  useEffect(() => { if (chat.agentId) chat.selectAgent(null); if (chat.mode !== 'hybrid') chat.setMode('hybrid') }, []) // eslint-disable-line
  useEffect(() => () => stopSpeak(), [])
  useEffect(() => {
    if (!chat.busy) { setSlow(false); return }
    const t = setTimeout(() => setSlow(true), 8000)
    return () => clearTimeout(t)
  }, [chat.busy])
  // Micro lỗi thì mở sẵn ô gõ để vẫn hỏi được
  useEffect(() => { if (voice.err) setTyping(true) }, [voice.err])

  const last = useMemo(() => {
    // Sau "Hỏi cái khác" chỉ xét các tin nhắn đến sau dòng thông báo bắt đầu hội thoại mới
    const all = chat.msgs
    const cut = all.map((m) => m.role === 'sys' && /hội thoại mới/.test(m.text)).lastIndexOf(true)
    const ms = cut >= 0 ? all.slice(cut + 1) : all
    const ai = [...ms].reverse().find((m) => m.role === 'ai' || m.role === 'sys')
    const q = [...ms].reverse().find((m) => m.role === 'user')
    return { q, ai }
  }, [chat.msgs])

  async function send(t = text) {
    const q = t.trim()
    if (chat.busy) return
    // Mỗi câu hỏi là một lượt riêng: người dùng khối này không có khái niệm hội thoại, câu sau không được lẫn nội dung câu trước
    // Câu nối tiếp ngắn ("Bước 2?", "Nhiệt độ bao nhiêu?") ngay sau câu trả lời: giữ cuộc trò chuyện để trợ lý hiểu đang nói về quy trình nào. Câu dài hoặc lâu sau mới hỏi: lượt riêng như cũ.
    const quick = !photo && !!chat.askConvId && q.split(/\s+/).filter(Boolean).length <= FOLLOW_UP_WORDS && Date.now() - lastAnswerAt.current < FOLLOW_UP_WINDOW_MS
    if (chat.msgs.length && !quick) chat.newConversation()
    if (photo) {
      setText(''); setTyping(false)
      const f = photo; setPhoto(null)
      await chat.askFile([f], q || 'Ảnh này là gì? Cần làm gì?')
      lastAnswerAt.current = Date.now()
      return
    }
    if (q.length < 3) { toast.warn('Câu hỏi quá ngắn. Vui lòng nói hoặc gõ đầy đủ hơn.'); return }
    setText(''); setTyping(false)
    await chat.ask(q, 'hybrid')
    lastAnswerAt.current = Date.now()
  }
  async function takePhoto() {
    try { const [f] = await pickLocalFiles('camera'); if (f?.bytes) setPhoto(f) } catch (e) { toast.error(e) }
  }
  function again() { stopSpeak(); setReading(false); chat.newConversation(); setPhoto(null); setText('') }
  function read(t: string) {
    if (reading) { stopSpeak(); setReading(false); return }
    if (speak(t, () => setReading(false))) setReading(true)
  }

  const ans = last.ai?.ans
  const answer = last.ai ? clean(last.ai.err || last.ai.text || '') : ''
  const general = ans?.general_knowledge ? clean(ans.general_knowledge) : ''
  const allSources = ans?.sources || []
  const sources = allSources.slice(0, 1)
  const proc = ans?.procedures?.[0] // có quy trình chuẩn: nút lớn đi thẳng tới chế độ Làm theo (đúng bước), thay dòng "Theo: …"
  // Câu trả lời về: nếu vừa hỏi bằng giọng nói thì đọc to luôn
  const lastId = last.ai ? `${chat.msgs.length}:${answer.length}` : ''
  useEffect(() => {
    if (!byVoice.current || chat.busy || !last.ai || last.ai.err || !answer || !canSpeak) return
    byVoice.current = false
    if (speak([answer, general].filter(Boolean).join('. '), () => setReading(false))) setReading(true)
  }, [lastId, chat.busy, canSpeak]) // eslint-disable-line
  // Có câu hỏi mới hoặc câu trả lời về: đưa đầu khung hỏi-đáp (câu hỏi rồi tới đầu câu trả lời) lên gần đỉnh, không kéo xuống đáy
  const qa = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!last.q && !chat.busy) return
    const raf = requestAnimationFrame(() => qa.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
    return () => cancelAnimationFrame(raf)
  }, [last.q?.id, last.ai?.id, chat.busy]) // eslint-disable-line
  const photoUrl = useMemo(() => (photo?.bytes ? URL.createObjectURL(new Blob([photo.bytes as BlobPart])) : null), [photo])
  useEffect(() => () => { if (photoUrl) URL.revokeObjectURL(photoUrl) }, [photoUrl])

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-2 flex-wrap">
        <h1 className="fd-title mr-auto">Hỏi trợ lý</h1>
        {chat.msgs.length > 0 && <NewChatButton className="fd-link" text="Đoạn chat mới" />}
        <HistoryButton className="fd-link" />
      </div>

      {(last.q || chat.busy) && (
        <section className="fd-qa" ref={qa}>
          {last.q && <div className="fd-you">{last.q.text || 'Gửi một tấm ảnh'}</div>}
          {chat.busy ? <div className="fd-wait"><Loader2 size={30} className="animate-spin" />{slow ? 'Câu trả lời cần thêm thời gian. Vui lòng chờ.' : 'Đang tìm câu trả lời…'}</div> : last.ai && (
            <div className={clsx('fd-ans', last.ai.err && 'err')}>
              {ans?.level_blocked ? <LevelBlockedCard blocked={ans.level_blocked} variant="field" /> : <StepsAnswer text={answer} />}
              {last.q?.text && canAskExpert(ans) && <AskExpertCard question={last.q.text} expert={ans!.expert!} variant="field" />}
              {ans?.document && last.ai && <DocCard doc={ans.document} msgId={last.ai.id} />}
              {general && <div className="fd-general"><Md>{general}</Md><small>Thông tin tham khảo thêm, không có trong tài liệu công ty.</small></div>}
              {/\b115\b/.test(`${answer} ${general}`) && <a className="fd-btn danger lg" href="tel:115"><Phone size={26} />Gọi cấp cứu 115</a>}
              {!!last.ai.err && /tạm ngừng|tạm nghỉ/.test(last.ai.err) ? <AiDownEscape question={last.q?.text || ''} variant="field" /> : !!last.ai.err && <button className="fd-btn soft" onClick={() => nav('/huong-dan')}><BookOpenCheck size={24} />Xem cách làm việc</button>}
              {proc ? <button className="fd-btn primary lg fd-run-btn" onClick={() => nav(procedureLink(proc, 'run'))}><Play size={26} />Làm theo quy trình này</button>
                : sources.length > 0 && <button className="fd-src" onClick={() => nav(`/items/${sources[0].id}`)}><span>Theo:</span><b>{sources[0].title}</b>{allSources.length > 1 && <i>+{allSources.length - 1}</i>}</button>}
              <DocSuggestions items={ans?.suggestions} variant="field" onOpen={(id) => nav(`/items/${id}`)} />
              <div className="fd-ans-act">
                {canSpeak && !last.ai.err && <button className="fd-act" onClick={() => read([answer, general].filter(Boolean).join('. '))}>{reading ? <VolumeX size={26} /> : <Volume2 size={26} />}{reading ? 'Dừng' : 'Nghe'}</button>}
                <button className="fd-act" onClick={again}><RotateCcw size={26} />Hỏi lại</button>
                {last.q?.text && !canAskExpert(ans) && !ans?.level_blocked && <button className="fd-act" onClick={() => setAskBoss(true)}><UserRound size={26} />Hỏi người</button>}
              </div>
            </div>)}
        </section>)}

      {photo && (
        <div className="fd-photo">
          {photoUrl && <img src={photoUrl} alt="Ảnh vừa chụp" />}
          <div className="min-w-0 flex-1"><b>Đã có ảnh</b><span>Nói câu hỏi về ảnh, hoặc gửi luôn.</span></div>
          <button className="fd-x" onClick={() => setPhoto(null)} aria-label="Bỏ ảnh"><X size={26} /></button>
        </div>)}

      <div className="fd-ask">
        <button className={clsx('fd-mic', voice.state === 'on' && 'on')} disabled={voice.state === 'busy' || chat.busy || offline} {...voice.hold}
          onClick={(e) => { if (e.detail === 0) voice.toggle() /* bàn phím / trình đọc màn hình */ }}
          aria-label={voice.state === 'on' ? 'Thả tay hoặc chạm để gửi câu hỏi' : 'Giữ để nói'}>
          {voice.state === 'busy' ? <Loader2 size={50} className="animate-spin" /> : voice.state === 'on' ? <Square size={40} fill="currentColor" /> : <Mic size={54} />}
        </button>
        {voice.state === 'on' && <VoiceWave wave={voice.wave} className="fd-wave" />}
        <div className="fd-mic-label">{offline ? 'Đang mất mạng nên chưa hỏi được' : voice.state === 'on' ? `Đang nghe · 0:${String(voice.secs).padStart(2, '0')}` : voice.state === 'busy' ? 'Đang chép lời…' : 'Giữ để nói'}</div>
        {offline && <div className="fd-net"><CloudOff size={22} />Mất kết nối mạng. Bạn vẫn gõ được câu hỏi; khi có mạng bấm Gửi.</div>}
        {voice.err && <div className="fd-note">{voice.err}</div>}
        {voice.kept && !offline && <button className="fd-btn primary" onClick={voice.retry}><RotateCcw size={22} />Gửi lại, không phải nói lại</button>}
        {voice.state !== 'on' && <div className="fd-ask-row">
          {photo && <button className="fd-btn primary" disabled={chat.busy} onClick={() => void send()}><Send size={24} />Gửi ảnh</button>}
          <button className="fd-link" onClick={() => setTyping(!typing)}><Keyboard size={18} />{typing ? 'Ẩn ô gõ' : 'Gõ câu hỏi'}</button>
          {!photo && voice.state === 'off' && <button className="fd-link" onClick={() => void takePhoto()} disabled={chat.busy}><Camera size={18} />Chụp ảnh</button>}
        </div>}
        {typing && (
          <div className="fd-type">
            <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} rows={3} placeholder="Gõ câu hỏi ở đây…" />
            <button className="fd-btn primary" disabled={chat.busy || (!photo && text.trim().length < 3)} onClick={() => void send()}><Send size={24} />Gửi</button>
          </div>)}
      </div>
      {askBoss && last.q?.text && <AskExpertDialog question={last.q.text} expert={{ can_ask: true, suggested: null }} onClose={() => setAskBoss(false)} onSent={() => { setAskBoss(false); toast.ok('Đã gửi câu hỏi cho người phụ trách. Bạn sẽ nhận thông báo khi có trả lời.') }} />}
      {!last.q && !chat.busy && !photo && voice.state === 'off' && (
        <div className="fd-eg">
          <p className="fd-cap">Bạn có thể hỏi như:</p>
          {EXAMPLES.map((t) => <button key={t} className="fd-eg-btn" onClick={() => void send(t)}><MessageCircleQuestion size={22} /><span>{t}</span></button>)}
        </div>)}
    </div>)
}
