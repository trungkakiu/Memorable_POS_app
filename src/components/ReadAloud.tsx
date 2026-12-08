// Chuyển chữ thành giọng nói: dán hoặc gõ chữ (hoặc chọn tệp .txt), bấm "Đọc", nghe và tải mp3.
// Dùng POST /tts (nhận giọng và tốc độ theo từng yêu cầu) rồi GET /tts/audio/:id; tối đa 5000 ký tự.
import { ChangeEvent, useEffect, useRef, useState } from 'react'
import clsx from 'clsx'
import { Download, FileText, Loader2, RotateCcw, Volume2 } from 'lucide-react'
import { fetchAudio } from '../field/speak'
import { PageHeader } from './ui'
import { toast } from '../store/ui'

const MAX = 5000
const VOICES = [
  { id: 'std_banmai', t: 'Nữ miền Bắc (Ban Mai)' },
  { id: 'fci_phuongan', t: 'Nữ (Phương An)' },
  { id: 'fci_vietkhoa', t: 'Nam (Việt Khoa)' },
  { id: 'fci_xuantoan', t: 'Nam (Xuân Toàn)' },
  { id: 'std_quanganh', t: 'Nam (Quang Anh)' },
]
const SPEEDS = [{ v: 0.8, t: 'Chậm' }, { v: 1, t: 'Vừa' }, { v: 1.2, t: 'Nhanh' }]

const errText = (e: unknown) => {
  const code = (e as { code?: string })?.code
  if (code === 'tts_disabled' || code === 'tts_no_key') return 'Tính năng đọc thành tiếng chưa được bật. Bạn nhờ Quản trị viên bật nhé.'
  if (code === 'tts_too_long') return `Chữ dài quá ${MAX} ký tự. Bạn rút ngắn hoặc chia thành nhiều lần.`
  if (code === 'tts_empty') return 'Chưa có chữ để đọc.'
  if (code === 'tts_rate_limited') return 'Bạn bấm hơi nhanh, đợi ít giây rồi thử lại.'
  return (e as { message?: string })?.message || 'Chưa đọc được. Bạn thử lại sau nhé.'
}

export default function ReadAloud({ variant = 'reader' }: { variant?: 'reader' | 'admin' }) {
  const admin = variant === 'admin'
  const [text, setText] = useState('')
  const [voice, setVoice] = useState('std_banmai')
  const [speed, setSpeed] = useState(1)
  const [busy, setBusy] = useState(false)
  const [url, setUrl] = useState<string | null>(null)
  const [err, setErr] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const player = useRef<HTMLAudioElement>(null)
  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])

  const n = text.trim().length
  const tooLong = n > MAX
  async function read() {
    if (busy || n < 3 || tooLong) return
    setBusy(true); setErr('')
    try {
      const blob = await fetchAudio(text.trim(), { voice, speed })
      setUrl(URL.createObjectURL(blob))
      setTimeout(() => { void player.current?.play().catch(() => {}) }, 50)
    } catch (e) { setErr(errText(e)) } finally { setBusy(false) }
  }
  async function pick(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; e.target.value = ''
    if (!f) return
    if (!/\.txt$/i.test(f.name)) { toast.warn('Hiện chỉ nhận tệp .txt. Với Word hoặc PDF, bạn sao chép chữ rồi dán vào ô.'); return }
    if (f.size > 200_000) { toast.warn('Tệp quá lớn.'); return }
    setText(await f.text()); setUrl(null); setErr('')
  }
  const btn = admin ? 'btn' : 'rd-btn'
  const btn2 = admin ? 'btn outline' : 'rd-btn secondary'
  const box = 'w-full rounded-xl border border-line bg-card p-3 text-[1em] leading-relaxed min-h-[200px] resize-y'
  const sel = 'min-h-[44px] rounded-lg border border-line bg-card px-3 text-[1em] w-full'

  return (
    <div className="flex flex-col gap-4 max-w-[760px] mx-auto w-full">
      {admin ? <PageHeader title="Đọc thành tiếng" /> : <h1 className="rd-h2 !mb-0">Đọc thành tiếng</h1>}
      <textarea className={box} value={text} onChange={(e) => { setText(e.target.value); setUrl(null) }} placeholder="Dán hoặc gõ chữ cần đọc" aria-label="Chữ cần đọc" />
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <button type="button" className={btn2} style={{ minHeight: 44 }} onClick={() => file.current?.click()}><FileText size={18} />Chọn tệp</button>
        <input ref={file} type="file" accept=".txt,text/plain" hidden onChange={pick} />
        <span className={clsx('text-[.9em] font-semibold', tooLong ? 'text-red-700' : 'text-[#667085]')}>{n.toLocaleString('vi-VN')} / {MAX.toLocaleString('vi-VN')} ký tự</span>
      </div>
      {tooLong && <div className={admin ? 'rounded-lg bg-red-50 border border-red-200 text-red-800 px-3 py-2.5 text-sm' : 'rd-callout bad'} role="alert">Chữ dài hơn {MAX.toLocaleString('vi-VN')} ký tự. Bạn cắt bớt hoặc chia thành nhiều lần đọc.</div>}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="flex flex-col gap-1 font-semibold text-[.92em]">Giọng đọc
          <select className={sel} value={voice} onChange={(e) => { setVoice(e.target.value); setUrl(null) }}>{VOICES.map((v) => <option key={v.id} value={v.id}>{v.t}</option>)}</select>
        </label>
        <div className="flex flex-col gap-1 font-semibold text-[.92em]">Tốc độ
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Tốc độ">
            {SPEEDS.map((s) => <button key={s.v} type="button" role="radio" aria-checked={speed === s.v} onClick={() => { setSpeed(s.v); setUrl(null) }}
              className={clsx('min-h-[44px] rounded-lg border-2 font-bold', speed === s.v ? 'border-[#275b37] bg-[#e8f3ea] text-[#275b37]' : 'border-line bg-card')}>{s.t}</button>)}
          </div>
        </div>
      </div>
      {err && <div className={admin ? 'rounded-lg bg-red-50 border border-red-200 text-red-800 px-3 py-2.5 text-sm' : 'rd-callout bad'} role="alert">{err}</div>}
      <button type="button" className={btn} style={{ minHeight: 52, width: '100%' }} onClick={() => void read()} disabled={busy || n < 3 || tooLong}>
        {busy ? <><Loader2 size={20} className="animate-spin" />Đang tạo giọng đọc…</> : <><Volume2 size={20} />Đọc</>}
      </button>
      {url && (
        <div className={clsx('flex flex-col gap-3', admin ? 'card !p-4' : 'rd-card p-4')}>
          <audio ref={player} src={url} controls className="w-full" />
          <div className="grid grid-cols-2 gap-2">
            <a className={btn} style={{ minHeight: 44 }} href={url} download="doc-thanh-tieng.mp3"><Download size={18} />Tải mp3</a>
            <button type="button" className={btn2} style={{ minHeight: 44 }} onClick={() => { if (player.current) { player.current.currentTime = 0; void player.current.play().catch(() => {}) } }}><RotateCcw size={18} />Đọc lại</button>
          </div>
        </div>)}
    </div>)
}
