import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, Copy, KeyRound, Plus } from 'lucide-react'
import { agentsError } from '../../lib/agentsCenter'
import { ClientLog, clientLogs } from '../../lib/agentsCenter'
import {
  KEY_SCOPE_TEXT, KEY_STATUS, PaAgent, PaKey, PaKeyInput, PaKeyReveal, createKey, listKeys, revokeKey, rotateKey, updateKey, whenText,
} from '../../lib/phongAgent'
import { confirmDialog, toast } from '../../store/ui'
import { Field, Modal, Pill } from '../ui'
import { ErrorBox, Loading } from '../shared'
import IntegrationHowTo from './IntegrationHowTo'

const lines = (s: string) => s.split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean)
const dateText = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('vi-VN') : 'Không hạn')

// ---------------------------------------------------------------- Hộp hiện khóa một lần
function Reveal({ data, onClose }: { data: PaKeyReveal; onClose: () => void }) {
  const [copied, setCopied] = useState('')
  async function copy(what: string, text: string) { try { await navigator.clipboard.writeText(text); setCopied(what) } catch { toast.warn('Không tự sao chép được, hãy bôi đen và sao chép tay.') } }
  return (
    <Modal title={`Khóa của "${data.name}"`} onClose={onClose} closable={false} footer={<button className="btn" onClick={onClose}>Tôi đã lưu khóa</button>}>
      <div className="ac-key">
        <p className="ac-warn"><AlertTriangle size={16} /><span>Khóa này chỉ hiện <b>một lần duy nhất</b>. <b>Chỉ dán vào máy chủ của hệ thống bạn, không dán vào trang web.</b> Mất khóa thì phải đổi khóa mới.</span></p>
        {data.access_key && <>
          <code className="ac-key-box" data-testid="agent-key">{data.access_key}</code>
          <button className="btn outline" onClick={() => void copy('key', data.access_key || '')}>{copied === 'key' ? <CheckCircle2 size={15} /> : <Copy size={15} />}{copied === 'key' ? 'Đã sao chép khóa' : 'Sao chép khóa'}</button>
        </>}
        {data.webhook_secret && <>
          <p className="ac-hint">Bí mật để kiểm chữ ký của địa chỉ nhận kết quả (cũng chỉ hiện một lần):</p>
          <code className="ac-key-box" data-testid="agent-webhook-secret">{data.webhook_secret}</code>
          <button className="btn outline" onClick={() => void copy('wh', data.webhook_secret || '')}>{copied === 'wh' ? <CheckCircle2 size={15} /> : <Copy size={15} />}{copied === 'wh' ? 'Đã sao chép bí mật' : 'Sao chép bí mật'}</button>
        </>}
      </div>
    </Modal>)
}

// ---------------------------------------------------------------- Tạo, sửa khóa
function KeyForm({ agent, existing, onClose, onDone }: { agent: PaAgent; existing: PaKey | null; onClose: () => void; onDone: (r: PaKeyReveal | null) => void }) {
  const [name, setName] = useState(existing?.name || '')
  const [scopes, setScopes] = useState<string[]>(existing?.scopes || ['agent:run', 'agent:session'])
  const [tasks, setTasks] = useState<string[]>(existing?.task_keys || [])
  const [live, setLive] = useState(existing?.allow_live_run || false)
  const [origins, setOrigins] = useState((existing?.allowed_origins || []).join('\n'))
  const [hook, setHook] = useState(existing?.webhook_url || '')
  const [days, setDays] = useState('90')
  const [rate, setRate] = useState(String(existing?.rate_per_hour ?? 120))
  const [cap, setCap] = useState(String(existing?.ai_monthly_usd ?? 0))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const flip = (list: string[], v: string, set: (x: string[]) => void) => set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v])
  const needTasks = scopes.includes('agent:run')
  const ok = name.trim().length >= 3 && scopes.length > 0 && (!needTasks || tasks.length > 0)

  async function save() {
    setBusy(true); setErr(null)
    const body: PaKeyInput = {
      name: name.trim(), scopes, task_keys: needTasks ? tasks : [], allow_live_run: needTasks && live, allowed_origins: lines(origins),
      webhook_url: hook.trim() || null, rate_per_hour: Math.max(1, Number(rate) || 120), ai_monthly_usd: Math.max(0, Number(cap.replace(',', '.')) || 0),
    }
    try {
      if (existing) { const r = await updateKey(agent.id, existing.id, body); toast.ok('Đã lưu khóa'); onDone(r.webhook_secret ? r : null) } else {
        const r = await createKey(agent.id, { ...body, expires_in_days: Math.min(365, Math.max(1, Number(days) || 90)) }); onDone(r)
      }
    } catch (e) { setErr(agentsError(e)) } finally { setBusy(false) }
  }
  return (
    <Modal title={existing ? 'Sửa khóa' : 'Tạo khóa cho hệ thống ngoài'} onClose={onClose} footer={<><button className="btn outline" onClick={onClose}>Hủy</button><button className="btn" disabled={busy || !ok} onClick={() => void save()}>{busy ? 'Đang lưu…' : existing ? 'Lưu' : 'Tạo khóa'}</button></>}>
      <div className="ac-form">
        <Field label="Tên khóa" hint="Ví dụ: HRM nội bộ. Giúp bạn nhớ khóa này của hệ thống nào."><input className="input" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} /></Field>
        <fieldset className="ac-fs"><legend>Khóa này được làm gì</legend>
          {Object.keys(KEY_SCOPE_TEXT).map((s) => <label key={s} className="ac-check slim"><input type="checkbox" checked={scopes.includes(s)} onChange={() => flip(scopes, s, setScopes)} /><span>{KEY_SCOPE_TEXT[s]}</span></label>)}
        </fieldset>
        {needTasks && (
          <fieldset className="ac-fs"><legend>Việc được gọi</legend>
            {agent.tasks.map((t) => <label key={t.key} className="ac-check slim"><input type="checkbox" checked={tasks.includes(t.key)} onChange={() => flip(tasks, t.key, setTasks)} /><span>{t.name}</span></label>)}
            <label className="ac-check slim pa-live"><input type="checkbox" checked={live} onChange={(e) => setLive(e.target.checked)} /><span>Cho chạy thật<small>Mặc định chỉ chạy thử (không gửi gì cho ai).</small></span></label>
            {live && <p className="ac-warn"><AlertTriangle size={16} /><span>Chạy thật nghĩa là hệ thống kia có thể khiến Agent gửi thông báo thật cho người nhận. Chỉ bật khi đã thử kỹ bằng chạy thử.</span></p>}
          </fieldset>)}
        <Field label="Nguồn được phép nhúng khung chat" hint="Mỗi dòng một địa chỉ trang, ví dụ https://hrm.congty.vn. Chỉ trang trong danh sách mới mở được khung chat."><textarea className="input" rows={3} value={origins} placeholder="https://hrm.congty.vn" onChange={(e) => setOrigins(e.target.value)} /></Field>
        <Field label="Địa chỉ nhận kết quả (không bắt buộc)" hint="Khi một việc chạy xong, Memorable báo về địa chỉ https này kèm chữ ký."><input className="input" value={hook} placeholder="https://hrm.congty.vn/hooks/agent" onChange={(e) => setHook(e.target.value)} /></Field>
        <div className="ac-row2">
          {!existing && <Field label="Hạn dùng (ngày)"><input className="input" type="number" min={1} max={365} value={days} onChange={(e) => setDays(e.target.value)} /></Field>}
          <Field label="Số lượt gọi tối đa mỗi giờ"><input className="input" type="number" min={1} value={rate} onChange={(e) => setRate(e.target.value)} /></Field>
          <Field label="Trần chi phí AI của khóa" hint="USD mỗi tháng. 0 là theo trần của Agent."><div className="pa-unit"><input className="input" inputMode="decimal" value={cap} onChange={(e) => setCap(e.target.value)} /><span>USD</span></div></Field>
        </div>
        {err && <p className="ac-error">{err}</p>}
      </div>
    </Modal>)
}

// ---------------------------------------------------------------- Nhật ký gọi theo khóa
function KeyLogs({ k, onClose }: { k: PaKey; onClose: () => void }) {
  const [rows, setRows] = useState<ClientLog[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => { clientLogs(k.id).then((r) => setRows(r.logs)).catch((e) => setErr(agentsError(e))) }, [k.id])
  return (
    <Modal title={`Nhật ký gọi: ${k.name}`} onClose={onClose} footer={<button className="btn" onClick={onClose}>Đóng</button>}>
      <p className="ac-hint">Chỉ ghi đường gọi, kết quả và thời gian. Không ghi câu hỏi hay nội dung trả lời.</p>
      {err ? <p className="ac-error">{err}</p> : !rows ? <Loading /> : !rows.length ? <p className="ac-note">Chưa có lượt gọi nào.</p> : (
        <div className="ac-table-wrap"><table className="ac-table"><thead><tr><th>Lúc</th><th>Việc</th><th>Kết quả</th><th>Chi phí</th></tr></thead><tbody>
          {rows.map((r, i) => <tr key={i}><td>{whenText(r.at)}</td><td>{r.path.replace('/agent-api/v1', '')}</td><td>{r.status < 400 ? 'Thành công' : `Lỗi ${r.status}`}</td><td>{r.cost_usd ? `${r.cost_usd.toFixed(4)} USD` : '0'}</td></tr>)}
        </tbody></table></div>)}
    </Modal>)
}

// ---------------------------------------------------------------- Thẻ một khóa
function KeyCard({ k, agent, can, onEdit, onRotate, onRevoke, onLogs }: { k: PaKey; agent: PaAgent; can: boolean; onEdit: () => void; onRotate: () => void; onRevoke: () => void; onLogs: () => void }) {
  const st = KEY_STATUS[k.status]
  const taskNames = k.task_keys.map((key) => agent.tasks.find((t) => t.key === key)?.name || key)
  const dead = k.status === 'revoked'
  return (
    <li className="ac-card pa-key">
      <div className="ac-card-top"><h3>{k.name}</h3><Pill tone={st.tone} sm>{st.label}</Pill></div>
      <dl className="ac-meta">
        <div><dt>Được làm</dt><dd>{k.scopes.map((s) => KEY_SCOPE_TEXT[s] || s).join(', ')}</dd></div>
        {k.scopes.includes('agent:run') && <div><dt>Việc được gọi</dt><dd>{taskNames.length ? taskNames.join(', ') : 'Chưa chọn'}</dd></div>}
        {k.scopes.includes('agent:run') && <div><dt>Chạy thật</dt><dd>{k.allow_live_run ? <b className="pa-live-on">Cho phép chạy thật</b> : 'Chỉ chạy thử'}</dd></div>}
        <div><dt>Nguồn được nhúng</dt><dd>{k.allowed_origins.length ? k.allowed_origins.join(', ') : 'Chưa khai báo'}</dd></div>
        <div><dt>Nhận kết quả tại</dt><dd className="pa-url">{k.webhook_url || 'Không dùng'}</dd></div>
        <div><dt>Dùng gần nhất</dt><dd>{k.last_used_at ? whenText(k.last_used_at) : 'Chưa dùng'}</dd></div>
        <div><dt>Hết hạn</dt><dd>{dateText(k.expires_at)}</dd></div>
        <div><dt>Nhận biết khóa</dt><dd>Kết thúc bằng {k.key_hint.replace('…', '')}</dd></div>
      </dl>
      {can && !dead && (
        <div className="ac-card-foot wrap">
          <button className="btn outline" onClick={onEdit}>Sửa</button>
          <button className="btn outline" onClick={onRotate}>Đổi khóa</button>
          <button className="btn outline" onClick={onLogs}>Nhật ký</button>
          <button className="btn ghost pa-danger" onClick={onRevoke}>Thu hồi</button>
        </div>)}
    </li>)
}

// ---------------------------------------------------------------- Tab
export default function IntegrationTab({ agent }: { agent: PaAgent }) {
  const [keys, setKeys] = useState<PaKey[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [form, setForm] = useState<PaKey | 'new' | null>(null)
  const [reveal, setReveal] = useState<PaKeyReveal | null>(null)
  const [logs, setLogs] = useState<PaKey | null>(null)
  const load = useCallback(async () => { try { setKeys((await listKeys(agent.id)).keys); setErr(null) } catch (e) { setErr(agentsError(e)) } }, [agent.id])
  useEffect(() => { void load() }, [load])
  const admin = agent.is_admin

  async function rotate(k: PaKey) {
    if (!(await confirmDialog('Đổi khóa?', `Khóa cũ của "${k.name}" hết hiệu lực ngay. Hệ thống đang dùng khóa cũ sẽ bị từ chối cho tới khi bạn dán khóa mới vào máy chủ của họ.`, { danger: true, okText: 'Đổi khóa' }))) return
    try { setReveal(await rotateKey(agent.id, k.id, Boolean(k.webhook_url))); void load() } catch (e) { toast.error(agentsError(e)) }
  }
  async function revoke(k: PaKey) {
    if (!(await confirmDialog('Thu hồi khóa?', `Khóa "${k.name}" sẽ ngừng dùng được ngay và không khôi phục được. Khung chat đang mở ở hệ thống đó cũng ngừng trả lời.`, { danger: true, okText: 'Thu hồi' }))) return
    try { await revokeKey(agent.id, k.id); toast.ok('Đã thu hồi khóa'); void load() } catch (e) { toast.error(agentsError(e)) }
  }

  return (
    <div className="ac-stack">
      <div className="ac-bar">
        <p className="ac-intro">Khóa cho phép một hệ thống khác gọi Agent này qua API hoặc nhúng khung chat. {admin ? 'Khóa chỉ hiện một lần lúc tạo.' : 'Bạn xem được danh sách; chỉ quản trị viên tạo hoặc đổi khóa.'}</p>
        {admin && <button className="btn" onClick={() => setForm('new')}><Plus size={15} />Tạo khóa</button>}
      </div>
      {err && !keys ? <ErrorBox error={err} onRetry={() => void load()} /> : !keys ? <Loading /> : !keys.length ? (
        <section className="ac-card ac-wide pa-soon"><KeyRound size={22} /><h3>Chưa có khóa nào</h3><p className="ac-does">Chưa hệ thống nào được cấp khóa để gọi Agent này.{admin ? ' Bấm "Tạo khóa" để bắt đầu.' : ''}</p></section>
      ) : (
        <ul className="ac-grid">{keys.map((k) => <KeyCard key={k.id} k={k} agent={agent} can={admin} onEdit={() => setForm(k)} onRotate={() => void rotate(k)} onRevoke={() => void revoke(k)} onLogs={() => setLogs(k)} />)}</ul>)}
      <IntegrationHowTo slug={agent.name} />
      {form && <KeyForm agent={agent} existing={form === 'new' ? null : form} onClose={() => setForm(null)} onDone={(r) => { setForm(null); void load(); if (r) setReveal(r) }} />}
      {reveal && <Reveal data={reveal} onClose={() => setReveal(null)} />}
      {logs && <KeyLogs k={logs} onClose={() => setLogs(null)} />}
    </div>)
}
