import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import clsx from 'clsx'
import { AlertTriangle, Bot, Loader2, Pencil, Play, Plus, ScrollText, Trash2, Zap } from 'lucide-react'
import { get } from '../lib/api'
import { dt } from '../lib/format'
import { LEVEL_LABEL } from '../lib/knowledgeLevel'
import {
  ACTION_TEXT, ActionType, ROLE_CHOICES, RUN_TEXT, Rule, RuleInput, RuleRun, RulesData, TRIGGER_TEXT, TriggerType, WEEKDAYS, automationError, createRule, deleteRule,
  loadRules, loadRuns, runRuleNow, updateRule,
} from '../lib/automation'
import { ago, usd } from '../lib/agentsCenter'
import type { Space } from '../lib/types'
import { confirmDialog, toast } from '../store/ui'
import { Empty, Field, Modal, PageHeader, Pill } from '../components/ui'
import AdmEmpty from '../components/admin/AdmEmpty'
import AdmKpiRow from '../components/admin/AdmKpiRow'
import AdmExamples from '../components/admin/AdmExamples'
import { ErrorBox, Loading } from '../components/shared'
import ItemPick from '../components/ItemPick'

// Quy tắc tự động: khi [sự kiện] thì [hành động]. Chỉ quản trị viên. Mỗi quy tắc có hạn mức chi phí AI riêng mỗi tháng.

const emptyForm = (): RuleInput => ({
  name: '', description: '', enabled: true, trigger_type: 'item_published', space_ids: [], run_frequency: 'daily', run_hour: 8, run_weekday: 1,
  action_type: 'notify', recipient_roles: ['moderator'], notify_owner: false, notify_text: '', task_text: '', assistant_id: null, max_level: 1, monthly_budget_usd: 1,
})

const fromRule = (r: Rule): RuleInput => ({
  name: r.name, description: r.description || '', enabled: r.enabled, trigger_type: r.trigger_type, space_ids: r.space_ids, run_frequency: r.run_frequency, run_hour: r.run_hour,
  run_weekday: r.run_weekday, action_type: r.action_type, recipient_roles: r.recipient_roles, notify_owner: r.notify_owner, notify_text: r.notify_text, task_text: r.task_text,
  assistant_id: r.assistant_id, max_level: r.max_level, monthly_budget_usd: r.monthly_budget_usd || 1,
})

const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])

function RuleForm({ initial, data, spaces, onClose, onSaved }: { initial: Rule | null; data: RulesData; spaces: Space[]; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState<RuleInput>(() => (initial ? fromRule(initial) : emptyForm()))
  const [busy, setBusy] = useState(false)
  const isEvent = f.trigger_type !== 'schedule'
  const ai = f.action_type === 'agent_summary'
  const uploaded = f.trigger_type === 'item_uploaded'
  const set = (patch: Partial<RuleInput>) => setF((x) => ({ ...x, ...patch }))
  // Nút bị mờ phải nói còn thiếu gì
  const missing: string[] = []
  if (f.name.trim().length < 3) missing.push('tên quy tắc (ít nhất 3 ký tự)')
  if (!(f.recipient_roles.length > 0 || (isEvent && f.notify_owner))) missing.push('người nhận thông báo')
  if (ai) { if (!f.assistant_id) missing.push('trợ lý thực hiện'); if (!(f.monthly_budget_usd > 0)) missing.push('hạn mức chi phí lớn hơn 0') }
  else if (f.notify_text.trim().length < 3) missing.push('nội dung thông báo (ít nhất 3 ký tự)')
  const valid = missing.length === 0
  async function save() {
    setBusy(true)
    const body: Partial<RuleInput> = {
      ...f, name: f.name.trim(), notify_text: f.notify_text.trim(), task_text: f.task_text.trim(), assistant_id: ai ? f.assistant_id : null,
      monthly_budget_usd: ai ? f.monthly_budget_usd : 0, notify_owner: isEvent && f.notify_owner, space_ids: isEvent ? f.space_ids : [],
    }
    try {
      if (initial) await updateRule(initial.id, body)
      else await createRule(body)
      toast.ok(initial ? 'Đã lưu quy tắc' : 'Đã tạo quy tắc')
      onSaved()
    } catch (e) { toast.error(automationError(e)) } finally { setBusy(false) }
  }
  return (
    <Modal title={initial ? 'Sửa quy tắc tự động' : 'Thêm quy tắc tự động'} onClose={onClose} size="lg"
      footer={<>{!valid && <span className="text-xs text-amber-800 font-semibold mr-auto self-center" role="status">Còn thiếu: {missing.join('; ')}.</span>}<button className="btn outline" onClick={onClose}>Hủy</button><button className="btn" disabled={!valid || busy} onClick={() => void save()}>{busy && <Loader2 size={15} className="animate-spin" />}{initial ? 'Lưu thay đổi' : 'Tạo quy tắc'}</button></>}>
      <div className="ac-form">
        <Field label="Tên quy tắc"><input className="input" value={f.name} maxLength={120} onChange={(e) => set({ name: e.target.value })} placeholder="Ví dụ: Báo khi có quy trình an toàn thực phẩm mới" /></Field>

        <fieldset className="ac-fs"><legend>1. Khi nào</legend>
          <Field label="Sự kiện" hint={TRIGGER_TEXT[f.trigger_type].hint}>
            <select className="select" value={f.trigger_type} onChange={(e) => { const t = e.target.value as TriggerType; set({ trigger_type: t, ...(t === 'item_uploaded' && f.action_type === 'agent_summary' ? { action_type: 'notify' as ActionType } : {}) }) }}>
              {(Object.keys(TRIGGER_TEXT) as TriggerType[]).map((t) => <option key={t} value={t}>{TRIGGER_TEXT[t].label}</option>)}
            </select>
          </Field>
          {isEvent && (
            <div>
              <p className="ac-hint">{f.space_ids.length ? 'Chỉ tài liệu thuộc các lĩnh vực đã chọn.' : 'Không chọn gì nghĩa là mọi lĩnh vực.'}</p>
              <div className="ac-spaces">{spaces.map((s) => <label key={s.id} className="ac-check slim"><input type="checkbox" checked={f.space_ids.includes(s.id)} onChange={() => set({ space_ids: toggle(f.space_ids, s.id) })} /><span>{s.name}</span></label>)}</div>
            </div>)}
          {!isEvent && (
            <div className="ac-row2">
              <Field label="Lặp lại"><select className="select" value={f.run_frequency} onChange={(e) => set({ run_frequency: e.target.value as 'daily' | 'weekly' })}><option value="daily">Mỗi ngày</option><option value="weekly">Mỗi tuần</option></select></Field>
              {f.run_frequency === 'weekly' && <Field label="Vào"><select className="select" value={f.run_weekday} onChange={(e) => set({ run_weekday: Number(e.target.value) })}>{WEEKDAYS.map((w) => <option key={w.v} value={w.v}>{w.l}</option>)}</select></Field>}
              <Field label="Lúc (giờ Việt Nam)"><select className="select" value={f.run_hour} onChange={(e) => set({ run_hour: Number(e.target.value) })}>{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>)}</select></Field>
            </div>)}
        </fieldset>

        <fieldset className="ac-fs"><legend>2. Làm gì</legend>
          <Field label="Hành động" hint={uploaded ? 'Tài liệu mới tải lên chưa được duyệt nên chỉ gửi được thông báo.' : ACTION_TEXT[f.action_type].hint}>
            <select className="select" value={f.action_type} onChange={(e) => set({ action_type: e.target.value as ActionType })}>
              <option value="notify">{ACTION_TEXT.notify.label}</option>
              {!uploaded && <option value="agent_summary">{ACTION_TEXT.agent_summary.label}</option>}
            </select>
          </Field>
          {ai && (
            <>
              <Field label="Trợ lý thực hiện" hint={data.agents.length ? undefined : 'Chưa có trợ lý chuyên trách nào. Hãy tạo ở trang Trợ lý chuyên trách.'}>
                <select className="select" value={f.assistant_id ?? ''} onChange={(e) => set({ assistant_id: e.target.value ? Number(e.target.value) : null })}>
                  <option value="">Chọn trợ lý…</option>
                  {data.agents.map((a) => <option key={a.id} value={a.id}>{a.name}{a.is_active ? '' : ' (đang tắt)'}</option>)}
                </select>
              </Field>
              <Field label="Dặn trợ lý làm gì" hint="Để trống thì trợ lý tóm tắt ngắn gọn các điểm chính. Không ghi mật khẩu hay thông tin cá nhân.">
                <textarea className="input as-area" rows={2} maxLength={500} value={f.task_text} onChange={(e) => set({ task_text: e.target.value })} placeholder="Ví dụ: Chỉ nêu những điểm khác so với quy trình cũ" />
              </Field>
            </>)}
          <div>
            <div className="as-label">Gửi cho ai</div>
            <div className="ac-spaces roles">
              {ROLE_CHOICES.map((r) => <label key={r.v} className="ac-check slim"><input type="checkbox" checked={f.recipient_roles.includes(r.v)} onChange={() => set({ recipient_roles: toggle(f.recipient_roles, r.v) })} /><span>{r.l}</span></label>)}
              {isEvent && <label className="ac-check slim"><input type="checkbox" checked={f.notify_owner} onChange={(e) => set({ notify_owner: e.target.checked })} /><span>Chủ tài liệu</span></label>}
            </div>
            {isEvent && <p className="ac-hint">Người không xem được tài liệu đó sẽ không nhận thông báo.</p>}
          </div>
          <Field label={ai ? 'Dòng mở đầu của thông báo' : 'Nội dung thông báo'} hint={isEvent ? 'Gõ {tai_lieu} để chèn tên tài liệu.' : undefined}>
            <input className="input" value={f.notify_text} maxLength={300} onChange={(e) => set({ notify_text: e.target.value })} placeholder={ai ? 'Ví dụ: Tóm tắt quy trình mới' : 'Ví dụ: Có tài liệu mới cần xem: {tai_lieu}'} />
          </Field>
        </fieldset>

        {ai && (
          <fieldset className="ac-fs"><legend>3. Chi phí và phạm vi đọc</legend>
            <div className="ac-row2">
              <Field label="Hạn mức chi phí AI mỗi tháng (USD)" hint={`Chạm hạn mức thì quy tắc tạm dừng tới đầu tháng sau. Tối đa ${data.limits.max_monthly_budget_usd} USD.`}>
                <input className="input" type="number" min={0.1} max={data.limits.max_monthly_budget_usd} step={0.1} value={f.monthly_budget_usd} onChange={(e) => set({ monthly_budget_usd: Math.max(0, Number(e.target.value) || 0) })} />
              </Field>
              <Field label="Trợ lý được đọc đến cấp" hint="Kết quả chỉ gửi cho người có cấp kiến thức từ mức này trở lên. Tài liệu Hạn chế không bao giờ được đọc.">
                <select className="select" value={f.max_level} onChange={(e) => set({ max_level: Number(e.target.value) as 1 | 2 | 3 })}>{([1, 2, 3] as const).map((l) => <option key={l} value={l}>{LEVEL_LABEL[l]}</option>)}</select>
              </Field>
            </div>
            <p className="ac-hint">Tổng chi phí vẫn nằm trong ngân sách AI hằng tháng chung của công ty.</p>
          </fieldset>)}
      </div>
    </Modal>)
}

function RunsModal({ rule, onClose }: { rule: Rule; onClose: () => void }) {
  const [runs, setRuns] = useState<RuleRun[] | null>(null)
  const reload = useCallback(() => { loadRuns(rule.id).then((r) => setRuns(r.runs)).catch((e) => { toast.error(automationError(e)); setRuns([]) }) }, [rule.id])
  useEffect(() => { reload() }, [reload])
  return (
    <Modal title={`Nhật ký chạy: ${rule.name}`} onClose={onClose} size="lg" footer={<><button className="btn outline" onClick={reload}>Làm mới</button><button className="btn" onClick={onClose}>Đóng</button></>}>
      {!runs ? <Loading /> : !runs.length ? <Empty text="Quy tắc này chưa chạy lần nào" /> : (
        <div className="ac-table-wrap"><table className="ac-table ac-runs">
          <thead><tr><th>Thời điểm</th><th>Kết quả</th><th>Đã báo</th><th>Chi phí</th><th>Ghi chú</th></tr></thead>
          <tbody>{runs.map((r) => (
            <tr key={r.id}>
              <td data-l="Thời điểm">{dt(r.created_at)}{r.manual && <small className="as-sub"> (chạy thử)</small>}</td>
              <td data-l="Kết quả"><Pill tone={RUN_TEXT[r.status].tone} sm>{RUN_TEXT[r.status].label}</Pill></td>
              <td data-l="Đã báo">{r.notified} người</td>
              <td data-l="Chi phí">{r.cost_usd ? usd(r.cost_usd) : '—'}</td>
              <td data-l="Ghi chú">{r.error || r.result || '—'}</td>
            </tr>))}</tbody>
        </table></div>)}
    </Modal>)
}

function RunNowModal({ rule, onClose, onDone }: { rule: Rule; onClose: () => void; onDone: () => void }) {
  const needItem = rule.trigger_type !== 'schedule'
  const [item, setItem] = useState<{ id: number; title: string } | null>(null)
  const [busy, setBusy] = useState(false)
  async function go() {
    setBusy(true)
    try { await runRuleNow(rule.id, needItem ? item?.id : undefined); toast.ok('Đã xếp vào hàng chạy. Xem kết quả ở Nhật ký.'); onDone() } catch (e) { toast.error(automationError(e)) } finally { setBusy(false) }
  }
  return (
    <Modal title={`Chạy thử: ${rule.name}`} onClose={onClose}
      footer={<>{needItem && !item && <span className="text-xs text-amber-800 font-semibold mr-auto self-center" role="status">Còn thiếu: chọn tài liệu dùng để thử.</span>}<button className="btn outline" onClick={onClose}>Hủy</button><button className="btn" disabled={busy || (needItem && !item)} onClick={() => void go()}>{busy && <Loader2 size={15} className="animate-spin" />}Chạy thử</button></>}>
      <div className="ac-form">
        <p className="ac-hint">Chạy thử gửi thông báo thật tới người nhận{rule.action_type === 'agent_summary' ? ' và tính vào hạn mức chi phí của quy tắc' : ''}.</p>
        {needItem && <Field label="Tài liệu dùng để thử" hint="Gõ tên tài liệu rồi bấm chọn."><ItemPick value={item} onChange={setItem} status={rule.trigger_type === 'item_published' ? 'approved' : undefined} /></Field>}
      </div>
    </Modal>)
}

function RuleCard({ r, onEdit, onChanged }: { r: Rule; onEdit: () => void; onChanged: () => void }) {
  const [busy, setBusy] = useState(false)
  const [runs, setRuns] = useState(false)
  const [test, setTest] = useState(false)
  async function flip() {
    setBusy(true)
    try { await updateRule(r.id, { enabled: !r.enabled }); toast.ok(r.enabled ? 'Đã tắt quy tắc' : 'Đã bật quy tắc'); onChanged() } catch (e) { toast.error(automationError(e)) } finally { setBusy(false) }
  }
  async function remove() {
    if (!(await confirmDialog('Xóa quy tắc', `Xóa “${r.name}” cùng nhật ký chạy? Không thể hoàn tác. Muốn dừng tạm thì chỉ cần tắt quy tắc.`, { danger: true, okText: 'Xóa' }))) return
    setBusy(true)
    try { await deleteRule(r.id); toast.ok('Đã xóa quy tắc'); onChanged() } catch (e) { toast.error(automationError(e)) } finally { setBusy(false) }
  }
  const pct = r.monthly_budget_usd > 0 ? Math.min(100, Math.round((r.spent_month_usd / r.monthly_budget_usd) * 100)) : 0
  const roles = r.recipient_roles.map((x) => ROLE_CHOICES.find((c) => c.v === x)?.l || x)
  const to = [...roles, ...(r.notify_owner ? ['chủ tài liệu'] : [])].join(', ')
  const when = r.trigger_type === 'schedule' ? `Lúc ${r.schedule_text}` : r.trigger_label
  return (
    <li className={clsx('ac-card', !r.enabled && 'off')}>
      <div className="ac-card-top">
        <h3>{r.name}</h3>
        <button type="button" role="switch" aria-checked={r.enabled} aria-label={`${r.enabled ? 'Tắt' : 'Bật'} ${r.name}`} disabled={busy} className={clsx('ac-switch', r.enabled && 'on')} onClick={() => void flip()}><span /></button>
      </div>
      <p className="ac-does"><b>{when}</b> thì <b>{r.action_type === 'agent_summary' ? `nhờ ${r.assistant_name || 'trợ lý'} đọc rồi báo` : 'gửi thông báo'}</b> cho {to || 'người được chọn'}.</p>
      <dl className="ac-meta">
        {r.trigger_type !== 'schedule' && <div><dt>Lĩnh vực</dt><dd>{r.space_ids.length ? `${r.space_ids.length} lĩnh vực đã chọn` : 'Tất cả'}</dd></div>}
        {r.action_type === 'agent_summary' && (
          <div><dt>Chi phí tháng này</dt><dd>{usd(r.spent_month_usd)} / {usd(r.monthly_budget_usd)}
            <span className={clsx('as-bar', r.budget_reached && 'full')} aria-hidden><i style={{ width: `${pct}%` }} /></span></dd></div>)}
        <div><dt>Chạy gần nhất</dt><dd>{r.last_run ? <>{ago(r.last_run.at)} · <Pill tone={RUN_TEXT[r.last_run.status].tone} sm>{RUN_TEXT[r.last_run.status].label}</Pill></> : 'Chưa chạy'}</dd></div>
      </dl>
      {r.budget_reached && <p className="ac-error"><AlertTriangle size={14} />Đã chạm hạn mức chi phí của tháng nên quy tắc đang tạm dừng. Tăng hạn mức để chạy tiếp, hoặc chờ đầu tháng sau.</p>}
      {r.last_run?.error && <p className="ac-error"><AlertTriangle size={14} />{r.last_run.error}</p>}
      <div className="ac-card-foot wrap">
        <button className="btn outline" onClick={onEdit}><Pencil size={15} />Sửa</button>
        <button className="btn outline" onClick={() => setTest(true)}><Play size={15} />Chạy thử</button>
        <button className="btn outline" onClick={() => setRuns(true)}><ScrollText size={15} />Nhật ký</button>
        <button className="btn outline ac-danger" disabled={busy} onClick={() => void remove()}><Trash2 size={15} />Xóa</button>
      </div>
      {runs && <RunsModal rule={r} onClose={() => setRuns(false)} />}
      {test && <RunNowModal rule={r} onClose={() => setTest(false)} onDone={() => { setTest(false); onChanged() }} />}
    </li>)
}

export default function AutomationRules() {
  const [data, setData] = useState<RulesData | null>(null)
  const [spaces, setSpaces] = useState<Space[]>([])
  const [err, setErr] = useState<string | null>(null)
  const [form, setForm] = useState<Rule | 'new' | null>(null)
  const load = useCallback(async () => { try { setData(await loadRules()); setErr(null) } catch (e) { setErr(automationError(e)) } }, [])
  useEffect(() => { void load(); get<Space[]>('/spaces').then(setSpaces).catch(() => {}) }, [load])
  return (
    <div className="ac-page adm-w-table">
      <PageHeader title="Quy tắc tự động" subtitle="Đặt sẵn: khi có việc xảy ra hoặc đến giờ thì hệ thống tự báo đúng người, hoặc nhờ trợ lý chuyên trách đọc giúp. Mỗi quy tắc có hạn mức chi phí AI riêng."
        actions={<><Link className="btn outline" to="/tro-ly-chuyen-trach"><Bot size={15} />Trợ lý chuyên trách</Link><button className="btn" onClick={() => setForm('new')}><Plus size={15} />Thêm quy tắc</button></>} />
      {data && data.rules.length > 0 && (() => {
        const rs = data.rules
        const failed = rs.filter((r) => r.last_run?.status === 'failed').length
        const spent = rs.reduce((n, r) => n + (r.spent_month_usd || 0), 0)
        const budget = rs.filter((r) => r.action_type === 'agent_summary').reduce((n, r) => n + (r.monthly_budget_usd || 0), 0)
        return <AdmKpiRow items={[
          { label: 'Quy tắc', value: rs.length, sub: `tối đa ${data.limits.max_rules}` },
          { label: 'Đang bật', value: rs.filter((r) => r.enabled).length, tone: 'good' },
          { label: 'Lần chạy gần nhất lỗi', value: failed, tone: failed ? 'bad' : undefined },
          { label: 'Chi phí AI tháng', value: usd(spent), sub: budget ? `hạn mức ${usd(budget)}` : 'chưa dùng AI', tone: rs.some((r) => r.budget_reached) ? 'warn' : undefined },
        ]} />
      })()}
      {err && !data ? <ErrorBox error={err} onRetry={() => void load()} /> : !data ? <Loading /> : !data.rules.length
        ? <>
          <AdmEmpty icon={<Zap />} title="Chưa có quy tắc tự động nào"
            hint="Quy tắc dạng “khi có việc xảy ra thì báo đúng người”, hoặc nhờ trợ lý chuyên trách đọc giúp; mỗi quy tắc có hạn mức chi phí AI riêng."
            stats={[...(data.agents.length ? [{ value: data.agents.length, label: 'trợ lý có thể nhờ' }] : []), { value: data.limits.max_rules, label: 'quy tắc tối đa' }]}
            action={{ label: 'Thêm quy tắc đầu tiên', icon: <Plus size={15} />, onClick: () => setForm('new') }} />
          <AdmExamples items={[
            { label: 'Có tài liệu mới được xuất bản', text: 'thì báo cho kiểm duyệt viên của lĩnh vực.' },
            { label: 'Có tài liệu mới tải lên', text: 'thì báo cho người phụ trách duyệt.' },
            { label: 'Thứ Hai hằng tuần', text: 'nhờ trợ lý đọc tài liệu mới trong tuần rồi gửi bản tóm tắt.' },
          ]} />
        </>
        : <ul className="ac-grid">{data.rules.map((r) => <RuleCard key={r.id} r={r} onEdit={() => setForm(r)} onChanged={() => void load()} />)}</ul>}
      {form && data && <RuleForm initial={form === 'new' ? null : form} data={data} spaces={spaces} onClose={() => setForm(null)} onSaved={() => { setForm(null); void load() }} />}
    </div>)
}
