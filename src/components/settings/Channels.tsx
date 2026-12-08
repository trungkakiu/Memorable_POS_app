import { useState } from 'react'
import { KeyRound, Loader2, Send } from 'lucide-react'
import { ApiError, del, post, put, useGet } from '../../lib/api'
import { dt } from '../../lib/format'
import { Pill } from '../ui'
import { ErrorBox, Loading } from '../shared'
import { confirmDialog, toast } from '../../store/ui'
import { HelpTip } from './HelpTip'

// Cài đặt → Thông báo → "Kênh thông báo" (chỉ quản trị): gửi email/Zalo ra ngoài hệ thống. Mọi kênh mặc định tắt.
// Máy chủ, cổng, tài khoản, địa chỉ gửi, quy tắc và giờ yên lặng nằm ở các dòng cài đặt phía trên. Ở đây chỉ có phần bí mật (mật khẩu, token),
// nút "Gửi thử tới tôi" (chỉ chạy khi bấm) và nhật ký gửi. Bí mật chỉ đi vào máy chủ, giao diện chỉ nhận lại dạng che.
type Secret = 'email_pass' | 'zalo_token'
interface Recent { id: number; channel: 'email' | 'zalo'; kind: string; status: string; attempts: number; error_code: string | null; at: string }
interface Overview {
  email: { enabled: boolean; host: string; from: string; has_password: boolean; password_hint: string | null; ready: boolean }
  zalo: { enabled: boolean; url: string; has_token: boolean; token_hint: string | null; ready: boolean }
  rules: { weekly: boolean; urgent: boolean; personal: boolean }
  recent: Recent[]
}

const STATUS: Record<string, string> = { sent: 'Đã gửi', failed: 'Lỗi', quiet: 'Chờ hết giờ yên lặng', rate_limited: 'Quá tốc độ', sending: 'Đang gửi' }
const KIND: Record<string, string> = { weekly: 'Bản tin tuần', urgent: 'Cảnh báo khẩn', personal: 'Thông báo cá nhân', test: 'Gửi thử' }
const ERR: Record<string, string> = { auth_failed: 'sai tài khoản hoặc mật khẩu', unreachable: 'không kết nối được máy chủ', timeout: 'quá thời gian chờ', not_configured: 'chưa nhập đủ thông tin', no_recipient: 'thiếu người nhận', rate_limited: 'bị giới hạn tốc độ', send_failed: 'máy chủ từ chối' }
const CH: Record<string, string> = { email: 'Email', zalo: 'Zalo' }

const errText = (e: unknown) => (e instanceof ApiError ? (e.status === 422 ? 'Giá trị chưa hợp lệ (tối thiểu 4 ký tự).' : e.status === 403 ? 'Chỉ quản trị viên được đổi mục này.' : e.status === 0 ? 'Không kết nối được máy chủ.' : `Máy chủ báo lỗi (mã ${e.status}).`) : 'Có lỗi, chưa lưu.')

function ChannelCard({ ch, title, help, on, ready, secretName, hasSecret, hint, secretLabel, noRecipient, onChanged }: {
  ch: 'email' | 'zalo'; title: string; help: string; on: boolean; ready: boolean; secretName: Secret; hasSecret: boolean; hint: string | null; secretLabel: string; noRecipient: string; onChanged: () => void
}) {
  const [editing, setEditing] = useState(false)
  const [val, setVal] = useState('')
  const [busy, setBusy] = useState<'' | 'save' | 'del' | 'test'>('')
  const [err, setErr] = useState('')
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null)
  const showInput = !hasSecret || editing

  async function save() {
    setBusy('save'); setErr('')
    try { await put(`/channels/secrets/${secretName}`, { value: val.trim() }); setVal(''); setEditing(false); toast.ok('Đã lưu'); onChanged() } catch (e) { setErr(errText(e)) } finally { setBusy('') }
  }
  async function clear() {
    if (!(await confirmDialog('Xóa thông tin đã lưu?', `${secretLabel} sẽ bị xóa khỏi máy chủ. Kênh sẽ không gửi được cho tới khi nhập lại.`, { okText: 'Xóa', danger: true }))) return
    setBusy('del'); setErr('')
    try { await del(`/channels/secrets/${secretName}`); toast.ok('Đã xóa'); onChanged() } catch (e) { setErr(errText(e)) } finally { setBusy('') }
  }
  async function test() {
    if (!(await confirmDialog('Gửi thử tới bạn?', `Hệ thống sẽ gửi một tin thử tới chính bạn qua ${CH[ch]}. Chỉ gửi một lần, không gửi cho ai khác.`, { okText: 'Gửi thử' }))) return
    setBusy('test'); setResult(null)
    try {
      const r = await post<{ status: string; error: string | null; no_recipient: boolean }>('/channels/test', { channel: ch })
      if (r.no_recipient) setResult({ ok: false, text: noRecipient })
      else if (r.status === 'sent') setResult({ ok: true, text: 'Đã gửi. Hãy kiểm tra hộp thư của bạn.' })
      else if (r.status === 'off') setResult({ ok: false, text: 'Chưa nhập đủ máy chủ và địa chỉ gửi ở phần cài đặt phía trên.' })
      else setResult({ ok: false, text: `Chưa gửi được${r.error ? `: ${ERR[r.error] ?? 'lỗi khác'}` : ''}.` })
      onChanged()
    } catch (e) { setResult({ ok: false, text: errText(e) }) } finally { setBusy('') }
  }

  return (
    <article className="aip-card" aria-label={title}>
      <header className="aip-card-head">
        <h4>{title}<HelpTip label={title}>{help}</HelpTip></h4>
        <Pill tone={on ? 'ok' : 'gray'}>{on ? 'Đang bật' : 'Đang tắt'}</Pill>
      </header>
      {!ready && <p className="aip-muted">Chưa nhập đủ thông tin kết nối ở phần cài đặt phía trên.</p>}
      {hasSecret && !editing && <p className="aip-hint"><KeyRound size={13} aria-hidden /> {secretLabel}: <code>{hint}</code></p>}
      {showInput && (
        <div className="aip-key">
          <input type="password" className="input" name={`chan-${secretName}`} autoComplete="new-password" data-lpignore="true" data-1p-ignore="true" spellCheck={false} placeholder={`Dán ${secretLabel.toLowerCase()} vào đây`} aria-label={secretLabel} value={val} disabled={busy !== ''} onChange={(e) => setVal(e.target.value)} />
        </div>)}
      {err && <p className="st-row-err" role="alert">{err}</p>}
      {result && <div className={`st-result ${result.ok ? 'ok' : 'bad'}`} role="status">{result.text}</div>}
      <div className="aip-actions">
        {showInput ? (
          <>
            <button type="button" className="btn sm" disabled={busy !== '' || val.trim().length < 4} onClick={() => void save()}>{busy === 'save' ? 'Đang lưu...' : 'Lưu'}</button>
            {editing && <button type="button" className="btn outline sm" disabled={busy !== ''} onClick={() => { setEditing(false); setVal(''); setErr('') }}>Hủy</button>}
          </>
        ) : (
          <>
            <button type="button" className="btn outline sm" disabled={busy !== ''} onClick={() => setEditing(true)}>Đổi</button>
            <button type="button" className="btn outline sm st-btn-danger" disabled={busy !== ''} onClick={() => void clear()}>Xóa</button>
          </>)}
        <button type="button" className="btn outline sm" disabled={busy !== '' || !ready} onClick={() => void test()}>{busy === 'test' ? <><Loader2 size={13} className="spin" /> Đang gửi</> : <><Send size={13} />Gửi thử tới tôi</>}</button>
      </div>
    </article>)
}

export function Channels() {
  const { data, loading, error, reload } = useGet<Overview>('/channels/overview')
  if (loading && !data) return <Loading />
  if (error || !data) return <ErrorBox error={error} onRetry={reload} />
  return (
    <section className="st-group" id="st-kenh-thong-bao">
      <h3>Kênh thông báo<HelpTip label="Kênh thông báo">Gửi bản tin tuần, cảnh báo khẩn và thông báo cá nhân qua email hoặc Zalo. Mọi kênh và quy tắc đang tắt cho tới khi bạn bật ở các dòng phía trên. Nhật ký chỉ ghi kết quả, không ghi nội dung tin.</HelpTip></h3>
      <p className="st-group-sub">Bật kênh và quy tắc ở các dòng phía trên, nhập mật khẩu ở đây.</p>
      <div className="aip-cards">
        <ChannelCard ch="email" title="Email (SMTP)" help="Máy chủ thư điện tử dùng để gửi. Mật khẩu được mã hóa trên máy chủ và không hiện lại." on={data.email.enabled} ready={data.email.ready} secretName="email_pass" hasSecret={data.email.has_password} hint={data.email.password_hint} secretLabel="Mật khẩu SMTP" noRecipient="Tài khoản của bạn chưa có địa chỉ email." onChanged={reload} />
        <ChannelCard ch="zalo" title="Zalo" help="Gửi qua Zalo OA hoặc một cổng trung gian nhận yêu cầu HTTPS. Token được mã hóa trên máy chủ và không hiện lại. Người nhận cần điền Mã Zalo trong hồ sơ của mình." on={data.zalo.enabled} ready={data.zalo.ready} secretName="zalo_token" hasSecret={data.zalo.has_token} hint={data.zalo.token_hint} secretLabel="Token Zalo" noRecipient="Bạn chưa điền Mã Zalo trong hồ sơ của mình." onChanged={reload} />
      </div>
      <h4 className="st-sub">Lần gửi gần đây</h4>
      {data.recent.length === 0 ? <p className="st-group-sub">Chưa có lần gửi nào.</p> : (
        <ul className="st-info">
          {data.recent.map((r) => (
            <li key={r.id}><b>{CH[r.channel]}, {KIND[r.kind] ?? r.kind}:</b> {STATUS[r.status] ?? r.status}{r.error_code ? ` (${ERR[r.error_code] ?? 'lỗi khác'})` : ''}{r.attempts > 1 ? `, thử ${r.attempts} lần` : ''} · {dt(r.at)}</li>))}
        </ul>)}
    </section>)
}
