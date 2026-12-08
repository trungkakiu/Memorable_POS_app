// Người chủ chốt: mức tập trung tri thức, bảng người, lĩnh vực phụ thuộc một người, mô phỏng khi một người nghỉ.
// Việc làm ngay: "Rút tri thức" (mời người đó trả lời phỏng vấn để thành tài liệu); giao việc và mô phỏng nghỉ nằm trong menu "⋯".
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import clsx from 'clsx'
import { FileText, KeyRound, Layers, NotebookPen, Send, UserCog, UserX } from 'lucide-react'
import { num } from '../../lib/format'
import { useGet } from '../../lib/api'
import OrphanDocs, { useOrphanCount } from '../../components/admin/OrphanDocs'
import { Card, ChartSkeleton, EmptyNote, FailNote } from '../../components/overview/charts'
import { BriefError, CeoHead, CeoTile, useBrief } from '../../components/ceo/parts'
import { useDirectiveDialog } from '../../components/ceo/DirectiveDialog'
import DepartureDialog, { handoverPreset } from '../../components/ceo/DepartureDialog'
import type { KeyPerson, SpaceRisk } from '../../components/ceo/types'
import { CeoMore } from '../../components/ceo/CeoMore'
import NewCaptureDialog, { type CapturePreset } from '../../components/capture/NewCaptureDialog'
import { CAPTURE_CHANGED, captureSummary, type CaptureSummary } from '../../components/capture/api'

/** "1 phiên đang mở · 2 tài liệu từ phiên" (rỗng khi chưa có phiên nào) */
const capText = (t?: { open: number; done: number }) => (t ? [t.open ? `${t.open} phiên đang mở` : '', t.done ? `${t.done} tài liệu từ phiên` : ''].filter(Boolean).join(' · ') : '')

function PeopleTable({ rows, onSim, onAssign, onCapture, cap }: { rows: KeyPerson[]; onSim: (p: KeyPerson) => void; onAssign: (p: KeyPerson) => void; onCapture: (p: KeyPerson) => void; cap: CaptureSummary | null }) {
  return (
    <table className="ceo-table ceo-t-people">
      <thead><tr><th className="ceo-t-who">Người và lĩnh vực phụ thuộc</th><th>Tài liệu</th><th className="n">Xem 90 ngày</th><th aria-label="Thao tác" /></tr></thead>
      <tbody>
        {rows.map((p) => {
          const c = capText(cap?.by_expert.find((x) => x.user_id === p.user_id))
          return (
            <tr key={p.user_id}>
              <td className="full">
                <div className="ceo-person">
                  <span className="ov-av" aria-hidden>{p.name.trim().charAt(0).toUpperCase()}</span>
                  <span className="ceo-grow2">
                    <b title={p.name}>{p.name}</b>
                    {!p.active && <small className="bad">Ngừng hoạt động</small>}
                    {p.sole_spaces.length > 0 && <span className="ceo-chips">{p.sole_spaces.map((s) => <span key={s} className="ceo-tag bad" title={s}>{s}</span>)}</span>}
                    {c && <small className="cap-mini">{c}</small>}
                  </span>
                </div>
              </td>
              <td data-l="Tài liệu">
                <span className="ceo-share"><span className="ceo-bar brand" aria-hidden><i style={{ width: `${Math.min(100, p.share_pct)}%` }} /></span><b>{num(p.documents)}</b><em>{num(p.share_pct)}%</em></span>
              </td>
              <td data-l="Xem 90 ngày" className="n">{num(p.views_90d)}</td>
              <td className="full ceo-t-act">
                <span className="ceo-acts cap-acts">
                  {p.active && <button type="button" className="btn ghost sm" onClick={() => onCapture(p)}><NotebookPen size={14} />Rút tri thức</button>}
                  <CeoMore items={[
                    { label: 'Nếu người này nghỉ', icon: <UserX size={15} />, onClick: () => onSim(p) },
                    { label: 'Giao việc', icon: <Send size={15} />, onClick: () => onAssign(p) },
                  ]} />
                </span>
              </td>
            </tr>)
        })}
      </tbody>
    </table>)
}

function RiskList({ rows, onAssign, onCapture, cap }: { rows: SpaceRisk[]; onAssign: (s: SpaceRisk) => void; onCapture: (s: SpaceRisk) => void; cap: CaptureSummary | null }) {
  return (
    <ul className="ceo-rows ceo-risks">
      {rows.map((s) => {
        const c = capText(cap?.by_space.find((x) => x.space_id === s.space_id))
        return (
          <li key={s.space_id ?? s.name}>
            <span className="ceo-grow2"><b title={s.name}>{s.name}</b><small>{s.owner_name} giữ {num(s.share_pct)}% trong {num(s.documents)} tài liệu{c ? ` · ${c}` : ''}</small></span>
            <span className="ceo-acts cap-acts">
              <button type="button" className="btn ghost sm" onClick={() => onCapture(s)}><NotebookPen size={14} />Rút tri thức</button>
              <CeoMore items={[{ label: 'Thêm người thứ hai', icon: <Send size={15} />, onClick: () => onAssign(s) }]} />
            </span>
          </li>)
      })}
    </ul>)
}

export default function KeyPeoplePage() {
  const { brief, loading, error, reload } = useBrief()
  const dialog = useDirectiveDialog(() => void reload())
  const [sim, setSim] = useState<KeyPerson | null>(null)
  const [capture, setCapture] = useState<CapturePreset | null>(null)
  const [cap, setCap] = useState<CaptureSummary | null>(null)
  useEffect(() => {
    const load = () => captureSummary().then(setCap).catch(() => setCap(null))
    void load()
    window.addEventListener(CAPTURE_CHANGED, load)
    return () => window.removeEventListener(CAPTURE_CHANGED, load)
  }, [])
  const k = brief?.key_people
  const hygiene = useGet<{ inactive: { days: number; total: number; by_audience: Record<string, number> } | null }>('/people-hygiene/summary')
  const idle = hygiene.data?.inactive
  const orphanCount = useOrphanCount().count
  const inactive = k ? k.people.filter((p) => !p.active && p.documents > 0).length : null
  const assignSpace = (s: SpaceRisk) => {
    // Cùng khóa nguồn với luật "việc cần quyết" để việc đã giao không bị gợi ý lại
    const owner = k?.people.find((p) => p.name === s.owner_name && p.sole_spaces.includes(s.name))
    dialog.open({
      title: `Thêm người thứ hai cho lĩnh vực ${s.name}`, note: `${s.owner_name} đang giữ ${s.share_pct}% tài liệu của lĩnh vực này.`,
      source_type: owner ? 'people' : s.space_id == null ? null : 'space', source_ref: owner ? String(owner.user_id) : s.space_id == null ? null : String(s.space_id),
    })
  }
  const captureSpace = (s: SpaceRisk) => {
    const owner = k?.people.find((p) => p.name === s.owner_name && p.sole_spaces.includes(s.name))
    setCapture({ expertId: owner?.active ? owner.user_id : undefined, expertName: s.owner_name, topic: s.name, spaceId: s.space_id })
  }
  const conc = k?.concentration_pct
  const risk = cap?.risk
  return (
    <div className="hm ov ceo adm-ui adm-ceo">
      <CeoHead title="Người chủ chốt" question="Kinh nghiệm nào đang nằm ở một người, và đã ghi lại được chưa?" at={brief?.generated_at} loading={loading} onRefresh={() => void reload()} />
      <BriefError error={error} />
      {!brief && loading ? <ChartSkeleton height={320} /> : !k ? (!error && <FailNote />) : (
        <div className={clsx('ov-body', loading && 'stale')} aria-busy={loading}>
          <div className="ceo-tiles adm-kpi-grid">
            <CeoTile icon={<KeyRound size={18} />} label="Độ tập trung" loading={false} value={conc == null ? null : `${num(conc)}%`} tone={conc != null && conc >= 50 ? 'bad' : conc != null && conc >= 35 ? 'warn' : undefined} note="Tài liệu do 2 người nhiều nhất giữ" />
            <CeoTile icon={<Layers size={18} />} label="Phụ thuộc 1 người" tip="Lĩnh vực chỉ một người giữ từ 70% tài liệu" loading={false} value={k.live_documents ? num(k.spaces_at_risk.length) : null} tone={k.spaces_at_risk.length ? 'bad' : undefined} note="Một người giữ từ 70%" />
            <CeoTile icon={<UserX size={18} />} label="Đã nghỉ còn đứng tên" tip="Người ngừng hoạt động nhưng còn đứng tên tài liệu" loading={false} value={k.live_documents ? num(inactive) : null} tone={inactive ? 'bad' : undefined} note="Trong danh sách bên dưới" />
            <CeoTile icon={<FileText size={18} />} label="Tài liệu xuất bản" loading={false} value={num(k.live_documents)} note="Mẫu số của độ tập trung" />
          </div>
          {cap && (risk?.spaces || cap.totals.open || cap.totals.done || cap.pending?.total) ? (
            <div className="cap-cover">
              <NotebookPen size={16} className="text-brand shrink-0" />
              <span>{risk?.spaces
                ? <>Đã ghi lại kinh nghiệm thành tài liệu cho <b>{num(risk.documented)}/{num(risk.spaces)}</b> lĩnh vực rủi ro ({num(risk.pct ?? 0)}%)</>
                : <>Đã có <b>{num(cap.totals.done)}</b> tài liệu đã xuất bản từ phiên rút tri thức</>}
                {(risk?.spaces ? cap.pending?.risk_spaces : cap.pending?.total) ? ` · ${num((risk?.spaces ? cap.pending?.risk_spaces : cap.pending?.total) ?? 0)} ${risk?.spaces ? 'lĩnh vực có tài liệu' : 'tài liệu'} đang chờ duyệt` : ''}
                {cap.totals.open ? ` · ${num(cap.totals.open)} phiên đang mở` : ''}</span>
              <Link to="/rut-tri-thuc?tab=open" className="btn ghost sm">Xem các phiên</Link>
            </div>) : null}
          {(orphanCount || idle?.total) ? (
            <Card title="Người phụ trách và người chưa dùng" aside={<span className="ceo-sub">{idle ? `Chưa dùng quá ${idle.days} ngày: ${num(idle.total)} người` : ''}</span>}>
              {idle && idle.total > 0 && (
                <p className="m-0 mb-2 text-sm"><UserCog size={14} className="inline mr-1" aria-hidden />{num(idle.total)} người chưa đăng nhập, xem hay hỏi gì quá {num(idle.days)} ngày
                  {(idle.by_audience.field || idle.by_audience.office) ? ` (${[idle.by_audience.office ? `${num(idle.by_audience.office)} văn phòng` : '', idle.by_audience.field ? `${num(idle.by_audience.field)} sản xuất` : ''].filter(Boolean).join(', ')})` : ''}.</p>)}
              {orphanCount ? <><h3 className="text-sm font-bold m-0 mb-1">Tài liệu chưa có người phụ trách: {num(orphanCount)}</h3><OrphanDocs max={3} /></> : null}
            </Card>) : null}
          <Card title="Lĩnh vực rủi ro" aside={k.spaces_at_risk.length ? <b className="ov-total">{num(k.spaces_at_risk.length)} lĩnh vực</b> : null}>
            {!k.live_documents ? <EmptyNote>Chưa đủ dữ liệu</EmptyNote> : !k.spaces_at_risk.length ? <EmptyNote>Không có lĩnh vực nào phụ thuộc một người.</EmptyNote> : <RiskList rows={k.spaces_at_risk} onAssign={assignSpace} onCapture={captureSpace} cap={cap} />}
          </Card>
          <Card title="Người giữ nhiều tài liệu nhất" aside={<span className="ceo-sub">Tối đa 8 người</span>}>
            {!k.people.length ? <EmptyNote>Chưa đủ dữ liệu</EmptyNote> : <PeopleTable rows={k.people} cap={cap} onSim={setSim} onAssign={(p) => dialog.open(handoverPreset(p.user_id, p.name))}
              onCapture={(p) => setCapture({ expertId: p.user_id, expertName: p.name, topic: p.sole_spaces[0] || '', spaceId: k.spaces_at_risk.find((s) => s.name === p.sole_spaces[0])?.space_id ?? null })} />}
          </Card>
        </div>)}
      {sim && <DepartureDialog id={sim.user_id} name={sim.name} onClose={() => setSim(null)} onAssign={(p) => { setSim(null); dialog.open(p) }} />}
      {capture && <NewCaptureDialog preset={capture} onClose={() => setCapture(null)} />}
      {dialog.el}
    </div>)
}
