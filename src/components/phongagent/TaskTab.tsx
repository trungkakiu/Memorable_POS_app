import { useEffect, useRef, useState } from 'react'
import clsx from 'clsx'
import { Loader2, Play } from 'lucide-react'
import { agentsError } from '../../lib/agentsCenter'
import {
  CHANNEL_TEXT, PaAgent, PaField, PaHandler, PaPlanMessage, PaRunResult, PaTask, RESULT_LABEL, ROLE_TEXT, createTask, errorText, fieldValueText, listHandlers, money, noteText, resultTone,
  runLine, runTask, scheduleText, updateTask,
} from '../../lib/phongAgent'
import { confirmDialog, toast } from '../../store/ui'
import { Field, Modal, Pill } from '../ui'
import ViDate from './ViDate'

const todayVn = () => new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10)

// ---------------------------------------------------------------- Form Chỉnh
const toLines = (v: unknown) => (Array.isArray(v) ? v.join('\n') : '')
const fromLines = (s: string) => s.split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean)

// Ô danh sách giữ nguyên chữ người gõ (xuống dòng) cho tới khi lưu
function ListInput({ f, value, onChange }: { f: PaField; value: unknown; onChange: (v: unknown) => void }) {
  const [txt, setTxt] = useState(toLines(value))
  return <textarea className="input" rows={3} aria-label={f.label} value={txt} placeholder="Mỗi dòng một mục" onChange={(e) => { setTxt(e.target.value); onChange(fromLines(e.target.value)) }} />
}

function FieldInput({ f, value, onChange }: { f: PaField; value: unknown; onChange: (v: unknown) => void }) {
  if (f.type === 'list') return <ListInput f={f} value={value} onChange={onChange} />
  if (f.type === 'bool') return <label className="ac-check slim"><input type="checkbox" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} /><span>{value ? 'Đang bật' : 'Đang tắt'}</span></label>
  if (f.type === 'time') return <input className="input" type="time" value={String(value || '')} onChange={(e) => onChange(e.target.value)} />
  if (f.type === 'channels') {
    const cur = Array.isArray(value) ? (value as string[]) : []
    const opts = f.options || CHANNEL_TEXT
    return <div>{Object.keys(opts).map((k) => <label key={k} className="ac-check slim"><input type="checkbox" checked={cur.includes(k)} onChange={() => onChange(cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k])} /><span>{opts[k]}</span></label>)}</div>
  }
  return <div className="pa-unit"><input className="input" type="number" min={f.min ?? undefined} max={f.max ?? undefined} value={value === null || value === undefined ? '' : String(value)} onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))} />{f.unit && <span>{f.unit}</span>}</div>
}

export function EditTaskModal({ agent, task, onClose, onSaved }: { agent: PaAgent; task: PaTask; onClose: () => void; onSaved: () => void }) {
  const fields = task.handler_info.config_fields.filter((f) => agent.is_admin || f.editable)
  const [at, setAt] = useState(task.trigger_config.at || '')
  const [until, setUntil] = useState(task.trigger_config.until || '')
  const [vals, setVals] = useState<Record<string, unknown>>(() => Object.fromEntries(fields.map((f) => [f.key, task.effective_config[f.key] ?? f.default])))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const schedule = task.trigger_type === 'schedule'
  async function save() {
    setBusy(true); setErr(null)
    const config: Record<string, unknown> = {}
    for (const f of fields) {
      const now = vals[f.key]; const was = task.effective_config[f.key] ?? f.default
      if (JSON.stringify(now) !== JSON.stringify(was)) config[f.key] = now
    }
    const body: Record<string, unknown> = {}
    if (schedule) {
      const trig: Record<string, string> = {}
      if (at && at !== task.trigger_config.at) trig.at = at
      if (until && until !== task.trigger_config.until) trig.until = until
      if (Object.keys(trig).length) body.trigger_config = trig
    }
    if (Object.keys(config).length) body.config = config
    if (!Object.keys(body).length) { onClose(); return }
    try { await updateTask(agent.id, task.id, body); toast.ok('Đã lưu. Có hiệu lực từ lần chạy sau.'); onSaved(); onClose() } catch (e) { setErr(agentsError(e)) } finally { setBusy(false) }
  }
  return (
    <Modal title={`Chỉnh: ${task.name}`} onClose={onClose} footer={<><button className="btn outline" onClick={onClose}>Hủy</button><button className="btn" disabled={busy} onClick={() => void save()}>{busy ? 'Đang lưu…' : 'Lưu'}</button></>}>
      <div className="ac-form">
        {schedule && (
          <div className="ac-row2">
            <Field label="Giờ chạy"><input className="input" type="time" value={at} onChange={(e) => setAt(e.target.value)} /></Field>
            {task.trigger_config.until !== undefined && <Field label="Thử lại muộn nhất đến" hint="Lỗi thì hệ thống thử lại đến giờ này."><input className="input" type="time" value={until} onChange={(e) => setUntil(e.target.value)} /></Field>}
          </div>)}
        {schedule && <p className="ac-hint">Hiện chạy vào: {scheduleText(task)}.</p>}
        {fields.map((f) => <Field key={f.key} label={f.label} hint={f.help}><FieldInput f={f} value={vals[f.key]} onChange={(v) => setVals((o) => ({ ...o, [f.key]: v }))} /></Field>)}
        {!fields.length && !schedule && <p className="ac-hint">Việc này không có mục nào để chỉnh.</p>}
        {err && <p className="ac-error">{err}</p>}
      </div>
    </Modal>)
}

// ---------------------------------------------------------------- Kết quả chạy thử
function Message({ m, names }: { m: PaPlanMessage; names?: Record<string, string> }) {
  return (
    <li className="pa-msg">
      <div className="pa-msg-to">Gửi cho <b>{ROLE_TEXT[m.role] || 'người nhận'}</b> · {names && names[m.recipient] ? `${names[m.recipient]} (${m.recipient})` : m.recipient}{m.email ? ` · ${m.email}` : ''}</div>
      <div className="pa-msg-title">{m.title}</div>
      <div className="pa-msg-body">{m.body}</div>
    </li>)
}

export function PreviewModal({ agent, task, onClose }: { agent: PaAgent; task: PaTask; onClose: () => void }) {
  const [date, setDate] = useState(todayVn())
  const [res, setRes] = useState<PaRunResult | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [all, setAll] = useState(false)
  async function go() {
    setBusy(true); setErr(null)
    try { setRes(await runTask(agent.id, task.id, { dry_run: true, date })) } catch (e) { setErr(agentsError(e)); setRes(null) } finally { setBusy(false) }
  }
  const started = useRef(false)
  useEffect(() => { if (started.current) return; started.current = true; void go() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const pv = res?.result.preview
  const plan = [...(pv?.plan || []), ...((pv?.detail && pv.detail.brief) || [])]
  const shown = all ? plan : plan.slice(0, 6)
  const judged = pv?.detail ? (pv.detail.items?.length ?? pv.detail.people?.length ?? 0) : 0
  const note = res ? noteText(res.result.note, res.reason) : null
  const cost = res && res.result.stats && typeof res.result.stats.cost_usd === 'number' ? res.result.stats.cost_usd : 0
  const summary = res?.result.error ? errorText(res.result.error)
    : plan.length ? `Sẽ gửi ${plan.length} thông báo`
      : pv && pv.snapshot_rows !== undefined ? `Sẽ lưu ${pv.snapshot_rows} dòng dữ liệu`
        : judged ? `Đã xét ${judged} mục (tên đã ẩn)` : 'Không có gì để gửi'
  return (
    <Modal title={`Chạy thử: ${task.name}`} size="lg" onClose={onClose} footer={<button className="btn outline" onClick={onClose}>Đóng</button>}>
      <div className="ac-form">
        <p className="pa-safe">Đây là chạy thử: không gửi gì cho ai và không ghi dữ liệu nghiệp vụ.</p>
        <div className="pa-datebar">
          <Field label="Chạy thử cho ngày"><ViDate label="Chạy thử cho ngày (dd/mm/yyyy)" value={date} onChange={setDate} /></Field>
          <button className="btn outline" disabled={busy || !date} onClick={() => void go()}>{busy ? <Loader2 size={15} className="animate-spin" /> : <Play size={15} />}Chạy lại</button>
        </div>
        {busy && !res && <p className="ac-hint">Đang chạy thử…</p>}
        {err && <p className="ac-error">{err}</p>}
        {res && (
          <div className="pa-result">
            <div className="pa-result-head"><Pill tone={resultTone(res.status)} sm>{RESULT_LABEL[res.status]}</Pill><span>{summary}</span></div>
            {pv && pv.working_day === false && <p className="ac-hint">Ngày này không phải ngày làm việc nên việc sẽ bỏ qua.</p>}
            {note && <p className="ac-hint">{note}</p>}
            {pv?.channels && pv.channels.length > 0 && plan.length > 0 && <p className="ac-hint">Kênh gửi: {pv.channels.map((c) => CHANNEL_TEXT[c] || c).join(', ')}</p>}
            {cost > 0 && <p className="ac-hint">Chi phí AI của lần chạy thử: {money(cost)}</p>}
            {shown.length > 0 && <ul className="pa-msgs">{shown.map((m, i) => <Message key={i} m={m} names={res?.result.names} />)}</ul>}
            {plan.length > 6 && <button className="btn ghost" onClick={() => setAll(!all)}>{all ? 'Thu gọn' : `Xem thêm ${plan.length - 6} thông báo`}</button>}
          </div>)}
      </div>
    </Modal>)
}

// ---------------------------------------------------------------- Tab Việc
function TaskCard({ agent, t, onChanged, onEdit, onPreview }: { agent: PaAgent; t: PaTask; onChanged: () => void; onEdit: () => void; onPreview: () => void }) {
  const [busy, setBusy] = useState(false)
  async function flip() {
    setBusy(true)
    try { await updateTask(agent.id, t.id, { enabled: !t.enabled }); toast.ok(t.enabled ? `Đã tắt việc "${t.name}"` : `Đã bật việc "${t.name}"`); onChanged() } catch (e) { toast.error(agentsError(e)) } finally { setBusy(false) }
  }
  async function real() {
    const ok = await confirmDialog('Chạy thật việc này?', `"${t.name}" sẽ gửi thật cho người nhận ngay bây giờ và không thu hồi được. Nếu việc đã chạy xong cho ngày hôm nay thì chỉ gửi những người chưa nhận. Muốn xem trước thì dùng Chạy thử.`, { danger: true, okText: 'Chạy thật' })
    if (!ok) return
    setBusy(true)
    try {
      const r = await runTask(agent.id, t.id, { dry_run: false })
      if (r.status === 'failed') toast.warn(`Việc gặp lỗi: ${errorText(r.result.error)}`)
      else toast.ok(r.status === 'done' ? `Đã chạy xong: ${t.name}` : noteText(r.result.note, r.reason) || 'Việc được bỏ qua')
      onChanged()
    } catch (e) { toast.error(agentsError(e)) } finally { setBusy(false) }
  }
  return (
    <li className={clsx('ac-card pa-task', !t.enabled && 'off')}>
      <div className="ac-card-top">
        <h3>{t.name}</h3>
        {agent.can_manage
          ? <button type="button" role="switch" aria-checked={t.enabled} aria-label={`${t.enabled ? 'Tắt' : 'Bật'} việc ${t.name}`} disabled={busy} className={clsx('ac-switch', t.enabled && 'on')} onClick={() => void flip()}><span /></button>
          : <Pill tone={t.enabled ? 'ok' : 'gray'} sm>{t.enabled ? 'Đang bật' : 'Đã tắt'}</Pill>}
      </div>
      <p className="ac-does">{t.handler_info.description || 'Chưa có mô tả.'}</p>
      <dl className="ac-meta">
        <div><dt>Lịch chạy</dt><dd>{scheduleText(t)}</dd></div>
        <div><dt>Dùng AI</dt><dd>{t.handler_info.uses_ai ? 'Có, chỉ phần cần hiểu nghĩa' : 'Không'}</dd></div>
        <div><dt>Lần chạy gần nhất</dt><dd>{runLine(t.last_run)}</dd></div>
      </dl>
      {agent.can_manage && (
        <div className="ac-card-foot wrap">
          <button className="btn" disabled={busy} onClick={onPreview}><Play size={15} />Chạy thử</button>
          <button className="btn outline" disabled={busy} onClick={onEdit}>Chỉnh</button>
          {agent.is_admin && <button className="btn outline ac-danger" disabled={busy || agent.status !== 'active'} title={agent.status !== 'active' ? 'Bật Agent trước khi chạy thật' : undefined} onClick={() => void real()}>Chạy thật</button>}
        </div>)}
    </li>)
}

// Admin thêm một việc cho Agent từ danh sách bộ xử lý đã có trong hệ thống. Việc mới luôn tắt.
function AddTaskModal({ agent, onClose, onSaved }: { agent: PaAgent; onClose: () => void; onSaved: () => void }) {
  const [list, setList] = useState<PaHandler[] | null>(null)
  const [pick, setPick] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => {
    // Việc hợp với gói công cụ của Agent (HRM hoặc Tri thức) xếp lên trước
    const hrm = agent.tool_packs.some((p) => p.pack === 'hrm')
    const fit = (h: PaHandler) => (h.id.startsWith('hcns.') === hrm ? 0 : 1)
    listHandlers().then((all) => { const l = [...all].sort((x, y) => fit(x) - fit(y)); setList(l); const free = l.find((h) => !agent.tasks.some((t) => t.handler === h.id)); setPick(free ? free.id : '') }).catch((e) => setErr(agentsError(e)))
  }, [agent.tasks, agent.tool_packs])
  const cur = list?.find((h) => h.id === pick)
  async function save() {
    setBusy(true); setErr(null)
    try { await createTask(agent.id, { handler: pick }); toast.ok('Đã thêm việc. Việc mới đang tắt, hãy chỉnh lịch rồi bật khi sẵn sàng.'); onSaved(); onClose() } catch (e) { setErr(agentsError(e)) } finally { setBusy(false) }
  }
  return (
    <Modal title="Thêm việc cho Agent" onClose={onClose} footer={<><button className="btn outline" onClick={onClose}>Hủy</button><button className="btn" disabled={busy || !pick} onClick={() => void save()}>{busy ? 'Đang thêm…' : 'Thêm việc'}</button></>}>
      <div className="ac-form">
        {!list && !err && <p className="ac-hint">Đang tải danh sách việc…</p>}
        {list && (
          <Field label="Loại việc" hint="Chọn một việc đã có sẵn trong hệ thống. Việc mới luôn ở trạng thái tắt.">
            <select className="input" value={pick} onChange={(e) => setPick(e.target.value)}>
              {list.map((h) => <option key={h.id} value={h.id} disabled={agent.tasks.some((t) => t.handler === h.id)}>{h.name}{agent.tasks.some((t) => t.handler === h.id) ? ' (đã có)' : ''}</option>)}
            </select>
          </Field>)}
        {cur && <p className="ac-hint">{cur.description}{cur.uses_ai ? ' Việc này có dùng AI.' : ' Việc này không dùng AI.'}</p>}
        {err && <p className="ac-error">{err}</p>}
      </div>
    </Modal>)
}

export function TasksTab({ agent, onChanged }: { agent: PaAgent; onChanged: () => void }) {
  const [edit, setEdit] = useState<PaTask | null>(null)
  const [prev, setPrev] = useState<PaTask | null>(null)
  const [adding, setAdding] = useState(false)
  return (
    <div className="ac-stack">
      {agent.is_admin && <div className="ac-card-foot"><button className="btn outline" onClick={() => setAdding(true)}>Thêm việc</button></div>}
      {agent.status !== 'active' && <p className="ac-note">Agent đang tạm dừng nên mọi việc theo lịch đều không chạy.</p>}
      {!agent.tasks.length ? <p className="ac-note">Agent này chưa có việc nào.</p> : <ul className="ac-grid">{agent.tasks.map((t) => <TaskCard key={t.id} agent={agent} t={t} onChanged={onChanged} onEdit={() => setEdit(t)} onPreview={() => setPrev(t)} />)}</ul>}
      {adding && <AddTaskModal agent={agent} onClose={() => setAdding(false)} onSaved={onChanged} />}
      {edit && <EditTaskModal agent={agent} task={edit} onClose={() => setEdit(null)} onSaved={onChanged} />}
      {prev && <PreviewModal agent={agent} task={prev} onClose={() => { setPrev(null); onChanged() }} />}
    </div>)
}

// ---------------------------------------------------------------- Tab Kênh và người nhận
export function ChannelsTab({ agent, onChanged }: { agent: PaAgent; onChanged: () => void }) {
  const [edit, setEdit] = useState<PaTask | null>(null)
  const rows = agent.tasks.map((t) => ({ t, ch: t.handler_info.config_fields.find((f) => f.type === 'channels'), rc: t.handler_info.config_fields.find((f) => f.key === 'recipients') })).filter((x) => x.ch || x.rc)
  return (
    <div className="ac-stack">
      <p className="ac-intro">Việc nào gửi thông báo thì ở đây xem gửi qua kênh nào và cho ai. Người nhận theo vai (trưởng phòng, người nộp báo cáo) lấy từ HRM, không cần liệt kê.</p>
      {!rows.length ? <p className="ac-note">Chưa có việc nào cấu hình kênh hay người nhận riêng.</p> : (
        <ul className="ac-grid">{rows.map(({ t, ch, rc }) => (
          <li key={t.id} className="ac-card">
            <div className="ac-card-top"><h3>{t.name}</h3></div>
            <dl className="ac-meta">
              {ch && <div><dt>Kênh gửi</dt><dd>{fieldValueText(ch, t.effective_config[ch.key])}</dd></div>}
              {rc && <div><dt>Người nhận bản đầy đủ</dt><dd>{fieldValueText(rc, t.effective_config[rc.key])}</dd></div>}
            </dl>
            {agent.can_manage && <div className="ac-card-foot"><button className="btn outline" onClick={() => setEdit(t)}>Chỉnh</button></div>}
          </li>))}</ul>)}
      {edit && <EditTaskModal agent={agent} task={edit} onClose={() => setEdit(null)} onSaved={onChanged} />}
    </div>)
}
