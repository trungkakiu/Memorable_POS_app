import { useCallback, useEffect, useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { agentsError } from '../../lib/agentsCenter'
import { PaAgent, PaCosts, PaRun, RESULT_LABEL, loadCosts, loadRuns, money, resultTone, runWhy, whenText } from '../../lib/phongAgent'
import { Pill } from '../ui'
import { ErrorBox, Loading } from '../shared'

// ---------------------------------------------------------------- Chi phí
export function CostTab({ agent }: { agent: PaAgent }) {
  const [d, setD] = useState<PaCosts | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const load = useCallback(async () => { try { setD(await loadCosts(agent.id)); setErr(null) } catch (e) { setErr(agentsError(e)) } }, [agent.id])
  useEffect(() => { void load() }, [load])
  if (err && !d) return <ErrorBox error={err} onRetry={() => void load()} />
  if (!d) return <Loading />
  const pct = d.budget_usd > 0 ? Math.min(100, Math.round((d.spent_month_usd / d.budget_usd) * 100)) : 0
  const any = d.by_day.some((x) => x.cost_usd > 0)
  const data = d.by_day.map((x) => ({ name: `${x.day.slice(8, 10)}/${x.day.slice(5, 7)}`, cost: x.cost_usd }))
  return (
    <div className="ac-stack">
      <section className="ac-card">
        <div className="ac-card-top"><h3>Tháng này</h3><span className="pa-big">{money(d.spent_month_usd)}</span></div>
        {d.budget_usd > 0 ? (
          <>
            <div className="pa-bar" role="img" aria-label={`Đã dùng ${pct} phần trăm trần`}><span className={pct >= 100 ? 'over' : undefined} style={{ width: `${pct}%` }} /></div>
            <p className="ac-hint">Trần của Agent là {money(d.budget_usd)} một tháng. {d.spent_month_usd >= d.budget_usd ? 'Đã chạm trần: phần AI dừng đến đầu tháng sau, phần đếm bằng chương trình vẫn chạy.' : `Còn ${money(Math.max(0, d.budget_usd - d.spent_month_usd))}.`}</p>
          </>) : <p className="ac-hint">Agent chưa đặt trần chi phí.</p>}
      </section>
      <section className="ac-card">
        <div className="ac-card-top"><h3>30 ngày gần nhất</h3></div>
        {any ? (
          <div className="pa-chart"><ResponsiveContainer><BarChart data={data} margin={{ left: 0, right: 4, top: 6 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
            <XAxis dataKey="name" tickLine={false} axisLine={false} fontSize={12} interval="preserveStartEnd" minTickGap={28} />
            <YAxis tickLine={false} axisLine={false} fontSize={12} width={58} tickFormatter={(v) => String(v).replace('.', ',')} />
            <Tooltip formatter={(v) => [money(Number(v)), 'Chi phí']} />
            <Bar dataKey="cost" fill="#2e6b3f" radius={[3, 3, 0, 0]} isAnimationActive={false} />
          </BarChart></ResponsiveContainer></div>)
          : <p className="ac-hint">Chưa phát sinh chi phí AI trong 30 ngày qua. Việc đếm bằng chương trình không tốn chi phí.</p>}
      </section>
      <section className="ac-card">
        <div className="ac-card-top"><h3>Theo từng việc, tháng này</h3></div>
        <ul className="pa-rows">
          {d.by_task.map((t) => (
            <li key={t.task_id}><span className="pa-row-main">{t.name}<small>{t.runs} lần chạy{t.budget_usd ? ` · trần ${money(t.budget_usd)}` : ''}</small></span><b>{money(t.cost_usd)}</b></li>))}
        </ul>
      </section>
    </div>)
}

// ---------------------------------------------------------------- Nhật ký
export function RunRow({ r, name }: { r: PaRun; name: string }) {
  const why = runWhy(r)
  return (
    <li className="pa-run">
      <div className="pa-run-top"><b>{name}</b><Pill tone={resultTone(r.status)} sm>{RESULT_LABEL[r.status]}</Pill>{r.dry_run && <Pill tone="soft" sm>Chạy thử</Pill>}</div>
      <div className="pa-run-meta">
        <span>{whenText(r.started_at)}</span>
        {!r.dry_run && r.status === 'done' && <span>{r.recipients} người nhận</span>}
        <span>{money(r.cost_usd)}</span>
      </div>
      {why && <p className="pa-run-why">{why}</p>}
    </li>)
}

export function LogTab({ agent }: { agent: PaAgent }) {
  const [task, setTask] = useState<number>(0)
  const [rows, setRows] = useState<PaRun[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const load = useCallback(async () => { try { setRows(await loadRuns(agent.id, task || undefined)); setErr(null) } catch (e) { setErr(agentsError(e)) } }, [agent.id, task])
  useEffect(() => { setRows(null); void load() }, [load])
  const nameOf = (id: number) => agent.tasks.find((t) => t.id === id)?.name || 'Việc đã xóa'
  return (
    <div className="ac-stack">
      <div className="ac-bar">
        <p className="ac-intro">Các lần chạy gần nhất, mới nhất ở trên. Lần chạy theo lịch bị bỏ qua vì đã chạy xong thì không ghi.</p>
        <select className="select pa-filter" aria-label="Lọc theo việc" value={task} onChange={(e) => setTask(Number(e.target.value))}>
          <option value={0}>Tất cả các việc</option>
          {agent.tasks.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
      </div>
      {err && !rows ? <ErrorBox error={err} onRetry={() => void load()} /> : !rows ? <Loading /> : !rows.length ? <p className="ac-note">Chưa có lần chạy nào.</p> : (
        <ul className="pa-runs">{rows.map((r) => <RunRow key={r.id} r={r} name={nameOf(r.task_id)} />)}</ul>)}
    </div>)
}
