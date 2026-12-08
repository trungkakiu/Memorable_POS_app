import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import clsx from 'clsx'
import { Plus } from 'lucide-react'
import { ApiError } from '../../lib/api'
import { agentsError } from '../../lib/agentsCenter'
import { PaAgentSummary, createAgent, listAgents, money, runLine, slugify, statusLabel, statusTone } from '../../lib/phongAgent'
import { toast } from '../../store/ui'
import { Empty, Field, Modal, Pill } from '../ui'
import { ErrorBox, Loading } from '../shared'

function NewAgent({ onClose }: { onClose: () => void }) {
  const nav = useNavigate()
  const [name, setName] = useState('')
  const [purpose, setPurpose] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const ok = name.trim().length >= 3 && purpose.trim().length >= 5
  async function save() {
    setBusy(true); setErr(null)
    const base = slugify(name) || 'agent'
    try {
      let a
      try { a = await createAgent({ name: name.trim(), slug: base.length < 2 ? `${base}-ai` : base, purpose: purpose.trim() }) } catch (e) {
        if (e instanceof ApiError && e.status === 409 && /Mã/.test(e.message)) a = await createAgent({ name: name.trim(), slug: `${base}-${Math.random().toString(36).slice(2, 5)}`, purpose: purpose.trim() })
        else throw e
      }
      toast.ok('Đã tạo Agent. Agent mới ở trạng thái tạm dừng, chưa có việc nào.')
      nav(`/phong-agent/${a.id}`)
    } catch (e) { setErr(agentsError(e)) } finally { setBusy(false) }
  }
  return (
    <Modal title="Thêm Agent" onClose={onClose} footer={<><button className="btn outline" onClick={onClose}>Hủy</button><button className="btn" disabled={!ok || busy} onClick={() => void save()}>{busy ? 'Đang tạo…' : 'Tạo Agent'}</button></>}>
      <div className="ac-form">
        <p className="ac-hint">Agent mới ở trạng thái tạm dừng và chưa có việc nào. Công cụ và việc được thêm sau.</p>
        <Field label="Tên Agent"><input className="input" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} placeholder="Ví dụ: Agent Kinh doanh" /></Field>
        <Field label="Mục đích" hint="Một hai câu: Agent này làm gì cho ai."><textarea className="input" rows={3} value={purpose} maxLength={2000} onChange={(e) => setPurpose(e.target.value)} /></Field>
        {err && <p className="ac-error">{err}</p>}
      </div>
    </Modal>)
}

function Card({ a }: { a: PaAgentSummary }) {
  const over = a.monthly_budget_usd > 0 && a.cost_month_usd >= a.monthly_budget_usd
  return (
    <li className={clsx('ac-card pa-card', a.status !== 'active' && 'off')}>
      <Link className="pa-card-link" to={`/phong-agent/${a.id}`} aria-label={`Mở hồ sơ ${a.name}`}>
        <div className="ac-card-top"><h3>{a.name}</h3><Pill tone={statusTone(a)} sm>{statusLabel(a)}</Pill></div>
        <p className="ac-does pa-purpose">{a.purpose || 'Chưa ghi mục đích.'}</p>
        <dl className="ac-meta">
          <div><dt>Việc đang bật</dt><dd>{a.tasks_enabled} trên {a.tasks_total}</dd></div>
          <div><dt>Chi phí tháng này</dt><dd className={clsx(over && 'pa-over')}>{money(a.cost_month_usd)} / {a.monthly_budget_usd > 0 ? money(a.monthly_budget_usd) : 'chưa đặt trần'}</dd></div>
          <div><dt>Lần chạy gần nhất</dt><dd>{runLine(a.last_run)}</dd></div>
        </dl>
      </Link>
    </li>)
}

export default function AgentList({ admin }: { admin: boolean }) {
  const [list, setList] = useState<PaAgentSummary[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const load = useCallback(async () => { try { setList(await listAgents()); setErr(null) } catch (e) { setErr(agentsError(e)) } }, [])
  useEffect(() => { void load() }, [load])
  if (err && !list) return <ErrorBox error={err} onRetry={() => void load()} />
  if (!list) return <Loading />
  return (
    <div className="ac-stack">
      <div className="ac-bar">
        <p className="ac-intro">Mỗi Agent là một nhân viên số làm việc nền, có việc riêng, chi phí riêng và nhật ký riêng.</p>
        {admin && <button className="btn" onClick={() => setAdding(true)}><Plus size={15} />Thêm Agent</button>}
      </div>
      {!list.length ? <Empty text="Chưa có Agent nào" /> : <ul className="ac-grid">{list.map((a) => <Card key={a.id} a={a} />)}</ul>}
      {adding && <NewAgent onClose={() => setAdding(false)} />}
    </div>)
}
