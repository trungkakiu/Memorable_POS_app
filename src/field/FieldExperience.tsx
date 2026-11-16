// Ghi lại kinh nghiệm tại xưởng: công nhân GIỮ nút và kể cách xử lý một ca khó (hoặc gõ chữ). Hệ thống chép lời, AI soạn thành
// hướng dẫn xử lý nháp; người kể xem lại, sửa rồi gửi cho quản lý duyệt (hàng chờ "Việc AI đề xuất"). Không có gì được công bố khi chưa ai duyệt.
// Mạng yếu: bản ghi và bản nháp giữ nguyên trên màn hình, báo rõ khi mất mạng và có nút gửi lại.
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CheckCircle2, CloudOff, Keyboard, Loader2, Mic, RotateCcw, Send, Square } from 'lucide-react'
import { ApiError, post, postFiles } from '../lib/api'
import { useOffline } from '../lib/offline'
import { sttError } from '../lib/stt'
import { toast } from '../store/ui'
import { VoiceWave } from '../components/ui/VoiceWave'
import { useVoice } from './voice'

interface Draft { title: string; summary: string; markdown: string; source: 'ai' | 'manual'; note: string | null; transcript: string }

function errText(e: unknown): string {
  if (e instanceof ApiError && e.status === 422) return 'Chưa nghe rõ hoặc nội dung quá ngắn. Hãy kể lại, nói gần và rõ hơn.'
  if (e instanceof ApiError && e.status === 403) return 'Tài khoản này chưa được gửi kinh nghiệm.'
  return sttError(e)
}

export default function FieldExperience() {
  const nav = useNavigate()
  const offline = useOffline((s) => s.offline)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [typing, setTyping] = useState(false)
  const [story, setStory] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [err, setErr] = useState('')

  const take = (d: Draft) => { setDraft(d); setTitle(d.title); setBody(d.markdown); setErr('') }
  // Bản ghi đi thẳng lên máy chủ (chép lời + soạn nháp trong một lượt); lỗi mạng thì bản ghi được giữ lại để gửi lại
  const voice = useVoice(() => undefined, {
    maxSeconds: 180,
    onFile: async (file) => { take(await postFiles<Draft>('/field-experience/draft', [file], {}, 1)) },
  })

  async function fromText() {
    setBusy(true); setErr('')
    try { take(await post<Draft>('/field-experience/draft/text', { text: story.trim() })) } catch (e) { setErr(errText(e)) } finally { setBusy(false) }
  }
  async function submit() {
    if (!draft) return
    setBusy(true); setErr('')
    try {
      await post('/field-experience/submit', { title: title.trim(), content: body.trim(), summary: draft.summary, drafted_by: draft.source })
      setSent(true)
    } catch (e) { setErr(errText(e)); toast.error(errText(e)) } finally { setBusy(false) }
  }
  const reset = () => { setDraft(null); setSent(false); setStory(''); setTyping(false); setErr('') }

  if (sent) {
    return (
      <div className="fd-done">
        <CheckCircle2 size={64} aria-hidden />
        <h1 className="fd-title">Đã gửi cho quản lý xem</h1>
        <p>Cảm ơn bạn. Khi quản lý duyệt, cách làm của bạn sẽ thành hướng dẫn cho mọi người.</p>
        <button className="fd-btn primary lg" onClick={reset}><Mic size={24} />Ghi thêm một kinh nghiệm</button>
        <button className="fd-btn soft lg" onClick={() => nav('/')}>Về trang chủ</button>
      </div>)
  }

  if (draft) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="fd-title">Xem lại hướng dẫn</h1>
        <p className="fd-sub">{draft.source === 'ai' ? 'Hệ thống đã ghi lời bạn kể thành các bước. Sửa lại cho đúng rồi gửi.' : 'Chưa soạn được thành các bước nên giữ nguyên lời bạn kể. Quản lý sẽ sắp xếp lại.'}</p>
        {draft.note && <div className="fd-note">{draft.note}</div>}
        <label className="fd-lab" htmlFor="fx-title">Tên việc</label>
        <input id="fx-title" className="fd-input" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
        <label className="fd-lab" htmlFor="fx-body">Cách xử lý</label>
        <textarea id="fx-body" className="fd-area" rows={12} value={body} onChange={(e) => setBody(e.target.value)} />
        {offline && <div className="fd-net"><CloudOff size={22} />Đang mất mạng. Bản này vẫn còn trên màn hình, có mạng thì bấm Gửi.</div>}
        {err && <div className="fd-note">{err}</div>}
        <button className="fd-btn primary lg" disabled={busy || offline || title.trim().length < 3 || body.trim().length < 20} onClick={() => void submit()}>{busy ? <Loader2 size={24} className="animate-spin" /> : <Send size={24} />}Gửi cho quản lý duyệt</button>
        <button className="fd-btn soft" onClick={reset}><RotateCcw size={22} />Làm lại từ đầu</button>
      </div>)
  }

  const working = voice.state === 'busy' || busy
  return (
    <div className="flex flex-col gap-5">
      <h1 className="fd-title">Ghi lại kinh nghiệm</h1>
      <p className="fd-sub">Kể cách bạn đã xử lý một ca khó (máy hỏng, sản phẩm lỗi, cây bệnh…). Hệ thống ghi thành hướng dẫn cho người sau. Quản lý xem lại rồi mới đưa vào kho.</p>
      <div className="fd-ask">
        <button className={`fd-mic${voice.state === 'on' ? ' on' : ''}`} disabled={working || offline} {...voice.hold}
          onClick={(e) => { if (e.detail === 0) voice.toggle() }}
          aria-label={voice.state === 'on' ? 'Thả tay hoặc chạm để xong' : 'Giữ để kể'}>
          {voice.state === 'busy' ? <Loader2 size={54} className="animate-spin" /> : voice.state === 'on' ? <Square size={48} /> : <Mic size={58} />}
        </button>
        {voice.state === 'on' && <VoiceWave wave={voice.wave} className="fd-wave" />}
        <div className="fd-mic-label">{offline ? 'Đang mất mạng nên chưa gửi được' : voice.state === 'on' ? `Đang nghe… ${voice.secs} giây. Thả tay khi kể xong` : voice.state === 'busy' ? 'Đang ghi lại lời bạn kể…' : 'Giữ nút và kể, thả tay khi xong'}</div>
        {offline && <div className="fd-net"><CloudOff size={22} />Mất kết nối mạng. Bạn vẫn có thể gõ sẵn; khi có mạng bấm Gửi.</div>}
        {voice.err && <div className="fd-note">{voice.err}</div>}
        {voice.kept && !offline && <button className="fd-btn primary" onClick={voice.retry}><RotateCcw size={22} />Gửi lại, không phải kể lại</button>}
        <button className="fd-btn soft" onClick={() => setTyping(!typing)}><Keyboard size={24} />{typing ? 'Ẩn ô gõ' : 'Gõ chữ thay vì nói'}</button>
        {typing && (
          <div className="fd-type">
            <textarea value={story} onChange={(e) => setStory(e.target.value)} maxLength={6000} rows={6} placeholder="Gõ cách bạn xử lý: làm gì trước, làm gì sau, dấu hiệu nào, khi nào gọi người…" />
            {err && <div className="fd-note">{err}</div>}
            <button className="fd-btn primary" disabled={busy || offline || story.trim().length < 15} onClick={() => void fromText()}>{busy ? <Loader2 size={24} className="animate-spin" /> : <Send size={24} />}Soạn thành hướng dẫn</button>
          </div>)}
      </div>
      <p className="fd-cap">Mẹo: nói rõ việc gì đang xảy ra, bạn làm gì từng bước, và lưu ý để không nguy hiểm.</p>
    </div>)
}
