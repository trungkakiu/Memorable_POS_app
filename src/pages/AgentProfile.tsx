import { ReactNode, useCallback, useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import clsx from 'clsx'
import { ArrowLeft } from 'lucide-react'
import { agentsError } from '../lib/agentsCenter'
import { PaAgent, PaCatalog, loadAgent, money, statusLabel, statusTone, updateAgent } from '../lib/phongAgent'
import { toast } from '../store/ui'
import { Field, Modal, PageHeader, Pill } from '../components/ui'
import { ErrorBox, Loading } from '../components/shared'
import IntegrationTab from '../components/phongagent/IntegrationTab'
import { ChannelsTab, TasksTab } from '../components/phongagent/TaskTab'
import { AutonomyCard, CasesTab } from '../components/phongagent/CasesTab'
import { CostTab, LogTab, RunRow } from '../components/phongagent/CostLogTabs'

type Tab = 'tong-quan' | 'viec' | 'theo-doi' | 'cong-cu' | 'kenh' | 'chi-phi' | 'nhat-ky' | 'tich-hop'
const TABS: { id: Tab; label: string }[] = [
  { id: 'tong-quan', label: 'Tổng quan' }, { id: 'viec', label: 'Việc' }, { id: 'theo-doi', label: 'Việc đang theo dõi' }, { id: 'cong-cu', label: 'Công cụ và quyền' }, { id: 'kenh', label: 'Kênh và người nhận' },
  { id: 'chi-phi', label: 'Chi phí' }, { id: 'nhat-ky', label: 'Nhật ký' }, { id: 'tich-hop', label: 'Tích hợp' },
]

// ---------------------------------------------------------------- Sửa hồ sơ (Admin)
function EditProfile({ agent, onClose, onSaved }: { agent: PaAgent; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(agent.name)
  const [purpose, setPurpose] = useState(agent.purpose)
  const [budget, setBudget] = useState(String(agent.monthly_budget_usd))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  async function save() {
    setBusy(true); setErr(null)
    try {
      await updateAgent(agent.id, { name: name.trim(), purpose: purpose.trim(), monthly_budget_usd: Number(budget.replace(',', '.')) || 0 })
      toast.ok('Đã lưu hồ sơ Agent'); onSaved(); onClose()
    } catch (e) { setErr(agentsError(e)) } finally { setBusy(false) }
  }
  return (
    <Modal title="Sửa hồ sơ Agent" onClose={onClose} footer={<><button className="btn outline" onClick={onClose}>Hủy</button><button className="btn" disabled={busy || name.trim().length < 3} onClick={() => void save()}>{busy ? 'Đang lưu…' : 'Lưu'}</button></>}>
      <div className="ac-form">
        <Field label="Tên Agent"><input className="input" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Mục đích"><textarea className="input" rows={4} value={purpose} maxLength={2000} onChange={(e) => setPurpose(e.target.value)} /></Field>
        <Field label="Trần chi phí AI mỗi tháng" hint="Vượt trần thì phần AI dừng, phần đếm bằng chương trình vẫn chạy. Đặt 0 là chưa đặt trần."><div className="pa-unit"><input className="input" inputMode="decimal" value={budget} onChange={(e) => setBudget(e.target.value)} /><span>USD</span></div></Field>
        {err && <p className="ac-error">{err}</p>}
      </div>
    </Modal>)
}

// ---------------------------------------------------------------- Tổng quan
function Overview({ agent, onChanged, onGo }: { agent: PaAgent; onChanged: () => void; onGo: (t: Tab) => void }) {
  const [busy, setBusy] = useState(false)
  const [edit, setEdit] = useState(false)
  const active = agent.status === 'active'
  async function flip() {
    setBusy(true)
    try { await updateAgent(agent.id, { status: active ? 'paused' : 'active' }); toast.ok(active ? 'Đã tạm dừng Agent. Mọi việc theo lịch sẽ không chạy.' : 'Agent đã chạy lại'); onChanged() } catch (e) { toast.error(agentsError(e)) } finally { setBusy(false) }
  }
  const pct = agent.monthly_budget_usd > 0 ? Math.min(100, Math.round((agent.cost_month_usd / agent.monthly_budget_usd) * 100)) : 0
  const nameOf = (id: number) => agent.tasks.find((t) => t.id === id)?.name || 'Việc đã xóa'
  return (
    <div className="ac-stack">
      <section className="ac-card">
        <div className="ac-card-top">
          <h3>Trạng thái</h3>
          {agent.can_manage
            ? <button type="button" role="switch" aria-checked={active} aria-label={active ? 'Tạm dừng Agent' : 'Cho Agent chạy'} disabled={busy} className={clsx('ac-switch', active && 'on')} onClick={() => void flip()}><span /></button>
            : <Pill tone={statusTone(agent)} sm>{statusLabel(agent)}</Pill>}
        </div>
        <p className="ac-does">{active ? (agent.tasks_enabled === 0 ? 'Agent đã bật nhưng chưa có việc nào được bật nên chưa chạy gì.' : 'Agent đang chạy: các việc đang bật sẽ chạy theo lịch.') : 'Agent đang tạm dừng: không việc nào chạy theo lịch.'}</p>
        <p className="ac-does">{agent.purpose || 'Chưa ghi mục đích.'}</p>
        <dl className="ac-meta">
          <div><dt>Việc đang bật</dt><dd>{agent.tasks_enabled} trên {agent.tasks_total}</dd></div>
          <div><dt>Chi phí tháng này</dt><dd>{money(agent.cost_month_usd)}{agent.monthly_budget_usd > 0 ? ` trên trần ${money(agent.monthly_budget_usd)}` : ' (chưa đặt trần)'}</dd></div>
        </dl>
        {agent.monthly_budget_usd > 0 && <div className="pa-bar" role="img" aria-label={`Đã dùng ${pct} phần trăm trần`}><span className={pct >= 100 ? 'over' : undefined} style={{ width: `${pct}%` }} /></div>}
        {agent.is_admin && <div className="ac-card-foot"><button className="btn outline" onClick={() => setEdit(true)}>Sửa hồ sơ</button></div>}
      </section>
      {agent.proactive && <AutonomyCard agent={agent} onChanged={onChanged} />}
      <section className="ac-card">
        <div className="ac-card-top"><h3>5 lần chạy gần nhất</h3><button className="btn ghost" onClick={() => onGo('nhat-ky')}>Xem nhật ký</button></div>
        {!agent.runs.length ? <p className="ac-hint">Chưa có lần chạy nào.</p> : <ul className="pa-runs">{agent.runs.slice(0, 5).map((r) => <RunRow key={r.id} r={r} name={nameOf(r.task_id)} />)}</ul>}
      </section>
      {edit && <EditProfile agent={agent} onClose={() => setEdit(false)} onSaved={onChanged} />}
    </div>)
}

// ---------------------------------------------------------------- Công cụ và quyền
function EditTools({ agent, onClose, onSaved }: { agent: PaAgent; onClose: () => void; onSaved: () => void }) {
  const [sel, setSel] = useState<Record<string, string[]>>(() => Object.fromEntries(agent.tool_packs.map((p) => [p.pack, p.scopes])))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const flip = (pack: string, scope: string) => setSel((o) => { const cur = o[pack] || []; return { ...o, [pack]: cur.includes(scope) ? cur.filter((x) => x !== scope) : [...cur, scope] } })
  async function save() {
    setBusy(true); setErr(null)
    try {
      await updateAgent(agent.id, { tool_packs: Object.entries(sel).filter(([, s]) => s.length).map(([pack, scopes]) => ({ pack, scopes })) })
      toast.ok('Đã lưu công cụ và quyền'); onSaved(); onClose()
    } catch (e) { setErr(agentsError(e)) } finally { setBusy(false) }
  }
  return (
    <Modal title="Sửa công cụ và quyền" onClose={onClose} footer={<><button className="btn outline" onClick={onClose}>Hủy</button><button className="btn" disabled={busy} onClick={() => void save()}>{busy ? 'Đang lưu…' : 'Lưu'}</button></>}>
      <div className="ac-form">
        {agent.catalog.map((c) => (
          <fieldset key={c.pack} className="ac-fs"><legend>{c.label}</legend>
            {c.scopes.map((s) => <label key={s.scope} className="ac-check slim"><input type="checkbox" checked={(sel[c.pack] || []).includes(s.scope)} onChange={() => flip(c.pack, s.scope)} /><span>{s.label}</span></label>)}
          </fieldset>))}
        {err && <p className="ac-error">{err}</p>}
      </div>
    </Modal>)
}

function ToolsTab({ agent, onChanged }: { agent: PaAgent; onChanged: () => void }) {
  const [edit, setEdit] = useState(false)
  const given = (c: PaCatalog) => agent.tool_packs.find((p) => p.pack === c.pack)?.scopes || []
  const used = agent.catalog.filter((c) => given(c).length)
  return (
    <div className="ac-stack">
      <div className="ac-bar">
        <p className="ac-intro">Agent chỉ dùng được những công cụ liệt kê ở đây. Quyền được kiểm ở máy chủ, không phải ở giao diện.</p>
        {agent.is_admin && <button className="btn" onClick={() => setEdit(true)}>Sửa công cụ và quyền</button>}
      </div>
      {!used.length ? <p className="ac-note">Agent này chưa được cấp công cụ nào.</p> : (
        <ul className="ac-grid">{used.map((c) => (
          <li key={c.pack} className="ac-card">
            <div className="ac-card-top"><h3>{c.label}</h3></div>
            <ul className="pa-checks">{c.scopes.map((s) => <li key={s.scope} className={clsx(!given(c).includes(s.scope) && 'no')}><span aria-hidden="true">{given(c).includes(s.scope) ? '✓' : '–'}</span>{s.label}{!given(c).includes(s.scope) && <small> (không cấp)</small>}</li>)}</ul>
            <p className="ac-hint"><b>Phạm vi dữ liệu:</b> {c.note}</p>
          </li>))}</ul>)}
      {edit && <EditTools agent={agent} onClose={() => setEdit(false)} onSaved={onChanged} />}
    </div>)
}

// ---------------------------------------------------------------- Trang
export default function AgentProfile() {
  const { id } = useParams()
  const [sp, setSp] = useSearchParams()
  const tab: Tab = TABS.some((t) => t.id === sp.get('tab')) ? (sp.get('tab') as Tab) : 'tong-quan'
  const [agent, setAgent] = useState<PaAgent | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const load = useCallback(async () => { try { setAgent(await loadAgent(id || '')); setErr(null) } catch (e) { setErr(agentsError(e)) } }, [id])
  useEffect(() => { setAgent(null); void load() }, [load])
  const go = (t: Tab) => setSp(t === 'tong-quan' ? {} : { tab: t })
  const back = <Link className="pa-back" to="/trung-tam-agent?tab=phong-agent"><ArrowLeft size={15} />Phòng Agent</Link>
  if (err && !agent) return <div className="ac-page">{back}<ErrorBox error={err} onRetry={() => void load()} /></div>
  if (!agent) return <div className="ac-page">{back}<Loading /></div>
  const body: Record<Tab, ReactNode> = {
    'tong-quan': <Overview agent={agent} onChanged={() => void load()} onGo={go} />,
    viec: <TasksTab agent={agent} onChanged={() => void load()} />,
    'theo-doi': <CasesTab agent={agent} />,
    'cong-cu': <ToolsTab agent={agent} onChanged={() => void load()} />,
    kenh: <ChannelsTab agent={agent} onChanged={() => void load()} />,
    'chi-phi': <CostTab agent={agent} />,
    'nhat-ky': <LogTab agent={agent} />,
    'tich-hop': <IntegrationTab agent={agent} />,
  }
  return (
    <div className="ac-page pa-page">
      {back}
      <PageHeader title={agent.name} subtitle={agent.purpose ? agent.purpose.split(/(?<=\.)\s/)[0] : undefined} actions={<Pill tone={statusTone(agent)} sm>{statusLabel(agent)}</Pill>} />
      {!agent.can_manage && <p className="ac-note">Bạn xem ở chế độ chỉ đọc.</p>}
      <div className="page-tabs pa-tabs" role="tablist">{TABS.map((t) => <button key={t.id} role="tab" aria-selected={tab === t.id} className={clsx(tab === t.id && 'on')} onClick={() => go(t.id)}>{t.label}</button>)}</div>
      {body[tab]}
    </div>)
}
