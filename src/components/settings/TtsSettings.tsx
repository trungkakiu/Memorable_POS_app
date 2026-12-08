import { useEffect, useState } from 'react'
import clsx from 'clsx'
import { KeyRound, Loader2, Volume2 } from 'lucide-react'
import { ApiError, del, put, useGet } from '../../lib/api'
import { ErrorBox, Loading } from '../shared'
import { toast } from '../../store/ui'
import { previewServerVoice } from '../../field/speak'

// Cài đặt → Trợ lý AI → Đọc to bằng giọng AI (chỉ quản trị). Mỗi nhà cung cấp có khóa, mô hình, giọng và tốc độ riêng.
// Khóa chỉ đi vào máy chủ, giao diện chỉ nhận lại dạng che.
type PId = 'fptcloud' | 'fpt'
interface Prov {
  id: PId; label: string; models: { id: string; label: string }[] | null; voices: { id: string; label: string }[]; voice_free: boolean
  speed_min: number; speed_max: number; speed_step: number; voice: string; model: string | null; speed: number
  has_key: boolean; key_hint: string | null; key_source: 'db' | 'env' | null
}
interface Tts { enabled: boolean; provider: PId; providers: Prov[] }

const SAMPLE = 'Trước khi vào xưởng, bạn nhớ rửa tay sạch và mang đủ đồ bảo hộ nhé.'
const GETKEY: Record<PId, string> = { fptcloud: 'marketplace.fptcloud.com (mục API Keys)', fpt: 'console.fpt.ai (mục Text-to-Speech)' }
const speedWord = (id: PId, v: number) => {
  if (id === 'fptcloud') return v < 0.85 ? 'chậm' : v <= 0.95 ? 'hơi chậm (đề xuất)' : v <= 1.05 ? 'chuẩn' : 'nhanh'
  return v < 0 ? 'chậm' : v === 0 ? 'chuẩn' : 'nhanh'
}
const ERR: Record<string, string> = {
  tts_no_key: 'Chưa có khóa.', tts_bad_key: 'Nhà cung cấp không nhận khóa này.', tts_quota: 'Khóa đã hết hạn mức.',
  tts_timeout: 'Nhà cung cấp chưa trả âm thanh kịp, thử lại sau.', tts_unreachable: 'Không kết nối được nhà cung cấp.', tts_disabled: 'Đọc to đang tắt. Hãy bật rồi thử lại.',
  tts_rate_limited: 'Bạn nghe thử quá nhanh, chờ ít giây nhé.', tts_failed: 'Nhà cung cấp báo lỗi. Kiểm tra mô hình và giọng.', tts_bad_voice: 'Mã giọng không đúng (chỉ chữ, số, dấu chấm, gạch).',
}
const errText = (e: unknown) => {
  const code = (e as { code?: string })?.code
  if (code && ERR[code]) return ERR[code]
  if (e instanceof ApiError) return e.status === 403 ? 'Chỉ quản trị viên được đổi mục này.' : e.status === 422 ? 'Giá trị không đúng dạng.' : 'Chưa lưu được, bạn thử lại nhé.'
  return 'Chưa nghe thử được, bạn thử lại nhé.'
}

export function TtsSettings() {
  const { data, loading, error, reload } = useGet<Tts>('/tts/admin')
  const [key, setKey] = useState('')
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState<'' | 'key' | 'cfg' | 'test'>('')
  const [err, setErr] = useState('')
  const [pid, setPid] = useState<PId>('fptcloud')
  const [model, setModel] = useState('')
  const [voice, setVoice] = useState('')
  const [speed, setSpeed] = useState(1)
  const cur = data?.providers.find((p) => p.id === pid)
  // Nạp lại ô nhập từ máy chủ khi dữ liệu mới về hoặc đổi nhà cung cấp
  useEffect(() => { if (data && !data.providers.some((p) => p.id === pid)) setPid(data.provider) }, [data, pid])
  useEffect(() => { if (data) setPid(data.provider) }, [data?.provider]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (cur) { setModel(cur.model || ''); setVoice(cur.voice); setSpeed(cur.speed); setEditing(false); setKey('') } }, [cur?.id, cur?.model, cur?.voice, cur?.speed]) // eslint-disable-line react-hooks/exhaustive-deps

  if (loading && !data) return <Loading />
  if (error || !data || !cur) return <ErrorBox error={error} onRetry={reload} />

  async function run<T>(kind: 'key' | 'cfg' | 'test', fn: () => Promise<T>, ok?: string) {
    setBusy(kind); setErr('')
    try { await fn(); if (ok) toast.ok(ok) } catch (e) { setErr(errText(e)) } finally { setBusy('') }
  }
  const saveKey = () => run('key', async () => { await put('/tts/admin/key', { key: key.trim(), provider: pid }); setKey(''); setEditing(false); reload() }, 'Đã lưu khóa')
  const removeKey = () => run('key', async () => { await del(`/tts/admin/key?provider=${pid}`); reload() }, 'Đã xóa khóa')
  const toggle = () => run('cfg', async () => { await put('/tts/admin', { enabled: !data.enabled }); reload() }, 'Đã lưu')
  const cfgBody = () => ({ provider: pid, voice: voice.trim(), speed, ...(cur.models ? { model } : {}) })
  const saveCfg = () => run('cfg', async () => { await put('/tts/admin', cfgBody()); reload() }, 'Đã lưu')
  // Nghe thử dùng đúng cài đặt trên màn hình: lưu phần đang sửa trước (máy chủ đọc theo cài đặt đã lưu), rồi đọc câu mẫu
  const test = () => run('test', async () => { if (dirty) { await put('/tts/admin', cfgBody()); reload() } await previewServerVoice(SAMPLE, voice.trim(), speed) })
  const dirty = pid !== data.provider || voice.trim() !== cur.voice || speed !== cur.speed || (cur.models ? model !== cur.model : false)
  const showKey = !cur.has_key || editing
  const canTest = cur.has_key && voice.trim() !== ''

  return (
    <section className="st-group" aria-label="Đọc to bằng giọng AI">
      <h3>Đọc to bằng giọng AI</h3>
      <div className="st-rows">
        <div className="st-row">
          <div className="st-row-text">
            <div className="st-row-title"><span>Dùng giọng AI</span></div>
            <p className="st-row-help">Đọc tự nhiên hơn giọng máy; lỗi thì tự dùng giọng máy.</p>
            {data.enabled && !data.providers.find((p) => p.id === data.provider)?.has_key && <p className="aip-warn">Chưa có khóa nên người dùng vẫn nghe giọng máy.</p>}
          </div>
          <div className="st-row-ctl">
            <span className="st-toggle"><button type="button" role="switch" aria-checked={data.enabled} aria-label="Đọc to bằng giọng AI" disabled={busy !== ''} className={clsx('st-switch', data.enabled && 'on')} onClick={() => void toggle()}><span /></button></span>
            <span className="st-reset-gap" aria-hidden />
          </div>
        </div>

        <div className="st-row">
          <div className="st-row-text">
            <div className="st-row-title"><span>Nhà cung cấp</span></div>
            <p className="st-row-help">FPT AI Marketplace là mặc định.</p>
          </div>
          <div className="st-row-ctl">
            <select className="input" aria-label="Nhà cung cấp đọc to" value={pid} disabled={busy !== ''} onChange={(e) => { setPid(e.target.value as PId); setErr('') }}>
              {data.providers.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
          </div>
        </div>

        <div className="st-row">
          <div className="st-row-text">
            <div className="st-row-title"><span>Khóa {cur.label}</span></div>
            {cur.has_key && !editing
              ? <p className="aip-hint"><KeyRound size={13} aria-hidden /> <code>{cur.key_hint}</code>{cur.key_source === 'env' && <span className="aip-muted"> · từ cấu hình máy chủ</span>}</p>
              : <p className="st-row-help">Lấy khóa tại {GETKEY[pid]}.</p>}
          </div>
          <div className="st-row-ctl">
            {showKey ? (
              <div className="aip-key">
                <input type="password" className="input" name={`tts-key-${pid}`} autoComplete="new-password" data-lpignore="true" data-1p-ignore="true" spellCheck={false} placeholder="Dán khóa vào đây" aria-label={`Khóa ${cur.label}`} value={key} disabled={busy !== ''} onChange={(e) => { setKey(e.target.value); setErr('') }} />
                <div className="aip-actions">
                  <button type="button" className="btn sm" disabled={busy !== '' || key.trim().length < 12} onClick={() => void saveKey()}>{busy === 'key' ? 'Đang lưu...' : 'Lưu khóa'}</button>
                  {editing && <button type="button" className="btn outline sm" onClick={() => { setEditing(false); setKey('') }}>Hủy</button>}
                </div>
              </div>
            ) : (
              <div className="aip-actions">
                <button type="button" className="btn outline sm" disabled={busy !== ''} onClick={() => setEditing(true)}>Đổi khóa</button>
                {cur.key_source === 'db' && <button type="button" className="btn outline sm st-btn-danger" disabled={busy !== ''} onClick={() => void removeKey()}>Xóa</button>}
              </div>)}
          </div>
        </div>

        {cur.models && (
          <div className="st-row">
            <div className="st-row-text">
              <div className="st-row-title"><span>Mô hình</span></div>
              <p className="st-row-help">Bản "pro" rẻ hơn khoảng 6 lần, bản "ultra" tự nhiên hơn.</p>
            </div>
            <div className="st-row-ctl">
              <select className="input" aria-label="Mô hình đọc to" value={model} disabled={busy !== ''} onChange={(e) => setModel(e.target.value)}>
                {cur.models.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
              </select>
            </div>
          </div>)}

        <div className="st-row">
          <div className="st-row-text">
            <div className="st-row-title"><span>Giọng đọc</span></div>
            <p className="st-row-help">{cur.voice_free ? 'Chọn giọng có sẵn hoặc gõ mã giọng khác.' : 'Đề xuất Ban Mai (nữ, miền Bắc).'}</p>
          </div>
          <div className="st-row-ctl">
            {cur.voice_free ? (
              <>
                <input className="input" list="tts-voices" aria-label="Mã giọng đọc" value={voice} disabled={busy !== ''} spellCheck={false} maxLength={40} onChange={(e) => { setVoice(e.target.value); setErr('') }} />
                <datalist id="tts-voices">{cur.voices.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}</datalist>
              </>
            ) : (
              <select className="input" aria-label="Giọng đọc" value={voice} disabled={busy !== ''} onChange={(e) => setVoice(e.target.value)}>
                {cur.voices.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
              </select>)}
          </div>
        </div>

        <div className="st-row">
          <div className="st-row-text">
            <div className="st-row-title"><span>Tốc độ đọc</span></div>
            <p className="st-row-help">Người lớn tuổi nghe rõ hơn khi đọc hơi chậm.</p>
          </div>
          <div className="st-row-ctl">
            <input type="number" className="input" aria-label="Tốc độ đọc" min={cur.speed_min} max={cur.speed_max} step={cur.speed_step} value={speed} disabled={busy !== ''} onChange={(e) => { const n = Number(e.target.value); if (Number.isFinite(n)) setSpeed(Math.min(cur.speed_max, Math.max(cur.speed_min, n))) }} />
            <span className="aip-muted">{speedWord(pid, speed)}</span>
          </div>
        </div>
      </div>
      {err && <p className="st-row-err" role="alert">{err}</p>}
      <div className="aip-actions">
        {dirty && <button type="button" className="btn sm" disabled={busy !== '' || voice.trim() === ''} onClick={() => void saveCfg()}>Lưu cài đặt</button>}
        <button type="button" className="btn outline sm" disabled={busy !== '' || !canTest} onClick={() => void test()} title={!cur.has_key ? 'Dán khóa trước khi nghe thử' : undefined}>
          {busy === 'test' ? <><Loader2 size={13} className="spin" /> Đang tải âm thanh</> : <><Volume2 size={13} aria-hidden /> Nghe thử</>}
        </button>
      </div>
    </section>)
}
