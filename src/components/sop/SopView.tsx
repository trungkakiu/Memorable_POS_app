// Bốn chế độ xem của trang chi tiết Quy trình: Tổng quan · Sơ đồ luồng · Từng bước (có "Làm theo") · In / Checklist.
import { useState } from 'react'
import { ArrowRight, BadgeCheck, BookCheck, CalendarDays, Clock, ListChecks, User } from 'lucide-react'
import { dt } from '../../lib/format'
import { ComplianceBar } from './ComplianceBar'
import SopFlow from './SopFlow'
import SopPrint from './SopPrint'
import type { PrintMeta } from './SopPrint'
import SopRunner from './SopRunner'
import SopSteps, { RoleChip } from './SopSteps'
import { stepWho, totalMinutes, whoList } from './sopModel'
import type { SopDetail } from './sopModel'
import { sopCompliance } from '../../lib/sopCompliance'
import { detectContradictions } from '../../lib/sopContradictions'

export type SopTab = 'sop-overview' | 'sop-flow' | 'sop-steps' | 'sop-print'
export const SOP_TABS: { v: SopTab; l: string }[] = [{ v: 'sop-overview', l: 'Tổng quan' }, { v: 'sop-flow', l: 'Sơ đồ luồng' }, { v: 'sop-steps', l: 'Từng bước' }, { v: 'sop-print', l: 'In / Checklist' }]

export interface SopViewProps {
  tab: SopTab; detail: SopDetail; meta: PrintMeta & { official?: boolean; requireAck?: boolean; owner?: string | null }
  onTab: (t: SopTab) => void; canRun?: boolean; showCompliance?: boolean; autoRun?: boolean; startAt?: number
}

export default function SopView({ tab, detail, meta, onTab, showCompliance, autoRun, startAt }: SopViewProps) {
  const [run, setRun] = useState(!!autoRun)
  const [sel, setSel] = useState<number | null>(null)
  const pick = (no: number) => { setSel(no); onTab('sop-steps'); window.setTimeout(() => document.getElementById(`sop-step-${no}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 120) }
  return (
    <div className="flex flex-col gap-4 sop-view">
      {tab === 'sop-overview' && <Overview detail={detail} meta={meta} onRun={() => setRun(true)} showCompliance={showCompliance} />}
      {tab === 'sop-flow' && (
        <section className="panel"><div className="panel-head"><div className="panel-title">Sơ đồ luồng xử lý</div><span className="text-xs text-muted">Bấm vào một ô để xem chi tiết bước</span></div>
          <div className="panel-body"><SopFlow detail={detail} selected={sel} onSelect={pick} /></div></section>)}
      {tab === 'sop-steps' && <SopSteps detail={detail} selected={sel} onRun={() => setRun(true)} />}
      {tab === 'sop-print' && <SopPrint detail={detail} meta={meta} />}
      {run && <SopRunner detail={detail} title={meta.title} startAt={startAt} onClose={() => setRun(false)} />}
    </div>)
}

function Overview({ detail, meta, onRun, showCompliance }: { detail: SopDetail; meta: SopViewProps['meta']; onRun: () => void; showCompliance?: boolean }) {
  const mins = totalMinutes(detail)
  return (
    <>
      <section className="sop-cover">
        <div className="sop-cover-code">{detail.code || 'Chưa có mã'}</div>
        <div className="sop-cover-badges">
          {meta.version ? <span className="sop-badge">Phiên bản v{meta.version}</span> : null}
          {meta.official && <span className="sop-badge ok"><BadgeCheck size={14} />Chính thống</span>}
          {meta.requireAck && <span className="sop-badge warn"><BookCheck size={14} />Bắt buộc đọc</span>}
        </div>
        <div className="sop-cover-meta">
          {meta.effective && <span><CalendarDays size={15} />Hiệu lực từ {dt(meta.effective, false)}</span>}
          {meta.owner && <span><User size={15} />Chủ quy trình: {meta.owner}</span>}
          {mins > 0 && <span><Clock size={15} />Khoảng {mins} phút</span>}
          <span><ListChecks size={15} />{detail.steps.length} bước{whoList(detail).length > 0 ? ` · ${whoList(detail).length} người làm` : ''}</span>
        </div>
      </section>
      <div className="sop-cols">
        <section className="panel"><div className="panel-head"><div className="panel-title">Mục đích</div></div><div className="panel-body sop-text">{detail.purpose || '—'}</div></section>
        <section className="panel"><div className="panel-head"><div className="panel-title">Phạm vi áp dụng</div></div><div className="panel-body sop-text">{detail.scope || '—'}</div></section>
      </div>
      {(detail.inputs.length > 0 || detail.outputs.length > 0) && (
        <section className="panel"><div className="panel-head"><div className="panel-title">Đầu vào → Đầu ra</div></div>
          <div className="panel-body sop-io">
            <ul>{detail.inputs.map((x, i) => <li key={i}>{x}</li>)}{!detail.inputs.length && <li className="none">Chưa nêu đầu vào</li>}</ul>
            <ArrowRight size={22} className="sop-io-arrow" />
            <ul>{detail.outputs.map((x, i) => <li key={i}>{x}</li>)}{!detail.outputs.length && <li className="none">Chưa nêu đầu ra</li>}</ul>
          </div></section>)}
      {whoList(detail).length > 0 && <section className="panel"><div className="panel-head"><div className="panel-title">Người tham gia</div></div>
        <div className="panel-body sop-roles">
          {whoList(detail).map((w) => { const first = detail.steps.find((s) => stepWho(s) === w)!; return (
            <div key={w} className="sop-rolecard"><RoleChip step={first} /><small>{detail.steps.map((s, i) => (stepWho(s) === w ? `Bước ${i + 1}` : '')).filter(Boolean).join(', ')}</small></div>) })}
        </div></section>}
      <div className="sop-runbar"><div><b>Làm theo từng bước ngay</b><small>Chế độ một bước một màn hình, dành cho xưởng.</small></div><button className="btn lg" onClick={onRun}>Làm theo</button></div>
      {detail.completion && <section className="panel"><div className="panel-head"><div className="panel-title">Tiêu chí hoàn thành</div></div><div className="panel-body sop-text">{detail.completion}</div></section>}
      {detail.safety && <section className="panel"><div className="panel-head"><div className="panel-title">Lưu ý an toàn</div></div><div className="panel-body sop-text sop-safe">{detail.safety}</div></section>}
      {(detail.records.length > 0 || detail.references.length > 0 || detail.definitions.length > 0) && (
        <div className="sop-cols">
          {detail.records.length > 0 && <section className="panel"><div className="panel-head"><div className="panel-title">Hồ sơ phải lưu</div></div><div className="panel-body"><ul className="sop-list">{detail.records.map((r, i) => <li key={i}>{r.name}{r.keep && <small> · lưu {r.keep}</small>}</li>)}</ul></div></section>}
          {detail.references.length > 0 && <section className="panel"><div className="panel-head"><div className="panel-title">Tài liệu liên quan</div></div><div className="panel-body"><ul className="sop-list">{detail.references.map((r, i) => <li key={i}>{r.item_id ? <a href={`#/items/${r.item_id}`}>{r.title || `Tài liệu #${r.item_id}`}</a> : r.title}</li>)}</ul></div></section>}
          {detail.definitions.length > 0 && <section className="panel"><div className="panel-head"><div className="panel-title">Thuật ngữ</div></div><div className="panel-body"><dl className="sop-defs">{detail.definitions.map((d, i) => <div key={i}><dt>{d.term}</dt><dd>{d.meaning}</dd></div>)}</dl></div></section>}
        </div>)}
      {showCompliance && <ComplianceBar c={sopCompliance(detail)} contradictions={detectContradictions(detail, { title: meta?.title })} sticky={false} />}
    </>)
}
