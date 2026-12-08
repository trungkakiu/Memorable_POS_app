// Giá trị đầu tư: tách rõ số đo được và số ước tính, giả định sửa được. Chi phí chỉ gồm AI, không tính hệ số hoàn vốn.
import { INCIDENTS_ENABLED } from '../../lib/releaseStage'
import { useEffect, useState } from 'react'
import clsx from 'clsx'
import { Bot, Clock, Coins, UsersRound } from 'lucide-react'
import { ApiError, put } from '../../lib/api'
import { money, num } from '../../lib/format'
import { fmtMinutes } from '../../lib/incident'
import { toast } from '../../store/ui'
import { Field, MoneyInput } from '../../components/ui'
import { Spin } from '../../components/shared'
import { Card, ChartSkeleton, FailNote } from '../../components/overview/charts'
import { Basis, BriefError, CeoHead, CeoTile, moneyShort, NoData, usdText, useBrief } from '../../components/ceo/parts'
import type { Assumptions, IncidentMedian, Value } from '../../components/ceo/types'

const SMALL_SAMPLE = 5

function Formula({ v, days }: { v: Value; days: number }) {
  const a = v.assumptions
  const prev = v.prev?.questions_answered
  const q = v.questions_answered
  return (
    <Card title="Cách tính">
      <ul className="ceo-calc">
        <li><span className="ceo-grow">Câu hỏi đã trả lời trong {days} ngày</span><b>{q == null ? <NoData /> : num(q)}</b></li>
        <li><span className="ceo-grow">Kỳ liền trước</span><b>{prev == null ? <NoData /> : num(prev)}</b></li>
        <li><span className="ceo-grow">Mỗi câu tiết kiệm <Basis kind="estimated" /></span><b>{num(a.minutes_per_answer)} phút</b></li>
        <li><span className="ceo-grow">Chi phí một giờ công <Basis kind="estimated" /></span><b>{money(a.hourly_cost_vnd)}</b></li>
      </ul>
      {q != null && v.hours_saved != null && v.value_vnd != null && (
        <div className="ceo-formula">{num(q)} câu × {num(a.minutes_per_answer)} phút = <b>{num(v.hours_saved, 1)} giờ</b>; {num(v.hours_saved, 1)} giờ × {money(a.hourly_cost_vnd)} = <b>{money(v.value_vnd)}</b></div>)}
      <div className="ceo-scope">Chi phí chỉ gồm AI, chưa gồm xây dựng và vận hành.</div>
    </Card>)
}

const MedianRow = ({ label, m, max, cls }: { label: string; m: IncidentMedian; max: number; cls: string }) => (
  <li className="ceo-med">
    <div className="ceo-med-t"><span>{label}</span><em>{num(m.count)} sự cố</em></div>
    {m.median_minutes == null ? <NoData /> : (
      <div className="ceo-med-b"><span className={clsx('ceo-bar', cls)} aria-hidden><i style={{ width: `${Math.max(2, (m.median_minutes / max) * 100)}%` }} /></span><b>{fmtMinutes(m.median_minutes)}</b></div>)}
  </li>)

function Incidents({ v }: { v: Value }) {
  const i = v.incidents
  const a = i?.with_runbook; const b = i?.without_runbook
  const max = Math.max(1, a?.median_minutes ?? 0, b?.median_minutes ?? 0)
  const faster = a?.median_minutes != null && b?.median_minutes ? Math.round((1 - a.median_minutes / b.median_minutes) * 100) : null
  return (
    <Card title="Thời gian khắc phục sự cố">
      {!i || !a || !b ? <NoData /> : (
        <>
          <ul className="ceo-meds">
            <MedianRow label="Có quy trình" m={a} max={max} cls="good" />
            <MedianRow label="Không có quy trình" m={b} max={max} cls="poor" />
          </ul>
          <div className="ceo-sub">Trung vị, sự cố đóng trong 90 ngày{faster != null && faster > 0 ? `. Nhanh hơn ${num(faster)}% khi có quy trình` : ''}</div>
          {(a.count < SMALL_SAMPLE || b.count < SMALL_SAMPLE) && a.count + b.count > 0 && <div className="ceo-scope warn">Mẫu nhỏ, chỉ để tham khảo.</div>}
        </>)}
    </Card>)
}

function AssumptionForm({ a, onSaved }: { a: Assumptions; onSaved: () => void }) {
  const [min, setMin] = useState(String(a.minutes_per_answer))
  const [cost, setCost] = useState(a.hourly_cost_vnd)
  const [usd, setUsd] = useState(a.usd_vnd)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => { setMin(String(a.minutes_per_answer)); setCost(a.hourly_cost_vnd); setUsd(a.usd_vnd) }, [a.minutes_per_answer, a.hourly_cost_vnd, a.usd_vnd])
  const dirty = Number(min) !== a.minutes_per_answer || cost !== a.hourly_cost_vnd || usd !== a.usd_vnd
  const save = async () => {
    const m = Number(min)
    if (!Number.isInteger(m) || m < 1 || m > 240) return setErr('Số phút phải từ 1 đến 240.')
    if (cost < 1000 || cost > 100000000) return setErr('Chi phí giờ công phải từ 1.000đ đến 100.000.000đ.')
    if (usd < 1000 || usd > 100000) return setErr('Tỷ giá phải từ 1.000 đến 100.000.')
    setBusy(true); setErr(null)
    try {
      await put('/executive/assumptions', { minutes_per_answer: m, hourly_cost_vnd: cost, usd_vnd: usd })
      toast.ok('Đã lưu giả định')
      onSaved()
    } catch (e) { setErr(e instanceof ApiError ? e.full : (e as Error).message) } finally { setBusy(false) }
  }
  return (
    <Card title="Giả định" aside={<span className="ceo-aside-note">{a.is_default ? 'Đang dùng mặc định' : 'Đã chỉnh'}</span>}>
      {err && <div className="ov-error" role="alert">{err}</div>}
      <div className="ceo-assume">
        <Field label="Phút tiết kiệm mỗi câu"><input className="input right" type="number" min={1} max={240} step={1} value={min} onChange={(e) => setMin(e.target.value)} /></Field>
        <Field label="Chi phí một giờ công (đồng)"><MoneyInput value={cost} onChange={setCost} /></Field>
        <Field label="Tỷ giá USD (đồng)"><MoneyInput value={usd} onChange={setUsd} /></Field>
        <button type="button" className="btn" disabled={busy || !dirty} onClick={() => void save()}>{busy && <Spin />}Lưu giả định</button>
      </div>
    </Card>)
}

export default function ValuePage() {
  const [days, setDays] = useState(30)
  const { brief, loading, error, reload } = useBrief(days)
  const v = brief?.value
  const cover = v && v.people_active != null && v.people_total ? Math.min(100, Math.round((v.people_active / v.people_total) * 100)) : null
  return (
    <div className="hm ov ceo adm-ui adm-ceo">
      <CeoHead title="Giá trị đầu tư" question="Tiền bỏ ra có đáng không?" days={days} onDays={setDays} at={brief?.generated_at} loading={loading} onRefresh={() => void reload()} />
      <BriefError error={error} />
      {!brief && loading ? <ChartSkeleton height={320} /> : !v ? (!error && <FailNote />) : (
        <div className={clsx('ov-body', loading && 'stale')} aria-busy={loading}>
          <div className="ceo-tiles adm-kpi-grid">
            <CeoTile icon={<Clock size={18} />} label="Giờ tiết kiệm" basis="estimated" loading={false} value={v.hours_saved == null ? null : <>{num(v.hours_saved, 1)}<small> giờ</small></>} note={`Trong ${brief?.days} ngày`} />
            <CeoTile icon={<Coins size={18} />} label="Giá trị quy đổi" basis="estimated" loading={false} value={v.value_vnd == null ? null : moneyShort(v.value_vnd)} title={v.value_vnd == null ? undefined : money(v.value_vnd)} note="Giờ tiết kiệm × giờ công" />
            <CeoTile icon={<Bot size={18} />} label="Chi phí AI" loading={false} value={v.ai_cost_vnd == null ? null : moneyShort(v.ai_cost_vnd)} title={v.ai_cost_vnd == null ? undefined : money(v.ai_cost_vnd)} note={v.ai_cost_usd == null ? null : `${usdText(v.ai_cost_usd)}, tỷ giá ${num(v.assumptions.usd_vnd)}`} />
            <CeoTile icon={<UsersRound size={18} />} label="Độ phủ người dùng" tip="Tài khoản đang mở có dùng hệ thống trong kỳ" loading={false} value={cover == null ? null : `${num(cover)}%`} note={cover == null ? null : `${num(v.people_active)}/${num(v.people_total)} tài khoản có dùng`} />
          </div>
          <div className="ceo-2col">
            <Formula v={v} days={brief!.days} />
            {INCIDENTS_ENABLED && <Incidents v={v} />}
          </div>
          <AssumptionForm a={v.assumptions} onSaved={() => void reload()} />
        </div>)}
    </div>)
}
