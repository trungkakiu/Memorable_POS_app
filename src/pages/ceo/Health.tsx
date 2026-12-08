// Sức khỏe tri thức: điểm tổng, xu hướng, 5 thành phần có mẫu số, và bảng nhiệt theo lĩnh vực.
// Điểm tổng dùng 5 thành phần; điểm lĩnh vực chỉ dùng 3 (còn hiệu lực, có chủ, được dùng) vì mâu thuẫn và tìm kiếm không gắn được lĩnh vực. Hai số khác nhau là đúng, trang ghi rõ lý do.
import { useState } from 'react'
import clsx from 'clsx'
import { Send } from 'lucide-react'
import { num } from '../../lib/format'
import { Card, ChartSkeleton, DayRow, EmptyNote, FailNote, SERIES_COLOR, TimeChart } from '../../components/overview/charts'
import { BAND_LABEL, BandBar, bandOf, BriefError, CeoHead, Move, NoData, ScoreRing, useBrief } from '../../components/ceo/parts'
import { useDirectiveDialog } from '../../components/ceo/DirectiveDialog'
import type { Health, HealthComponent, SpaceHealth } from '../../components/ceo/types'

function ScoreCard({ h }: { h: Health }) {
  return (
    <Card title="Điểm hiện tại" className="ceo-score-card">
      <div className="ceo-score">
        <ScoreRing score={h.score} />
        <div className="ceo-score-m">
          {h.band && <span className={clsx('ceo-tag big', h.band)}>{BAND_LABEL[h.band]}</span>}
          {h.delta_7d == null ? <span className="ceo-sub">Chưa có số 7 ngày trước</span> : <Move by={h.delta_7d} text="điểm so với 7 ngày" />}
          <span className="ceo-sub">Tốt từ 80, trung bình từ 60</span>
        </div>
      </div>
    </Card>)
}

function Trend({ h }: { h: Health }) {
  const rows = h.trend
  return (
    <Card title="Xu hướng" aside={rows.length >= 2 ? <span className="ceo-sub">{num(rows.length)} ngày có số</span> : null}>
      {rows.length < 2 ? <EmptyNote>Đang thu thập, cần ít nhất 2 ngày</EmptyNote> : (
        <TimeChart rows={rows as unknown as DayRow[]} series={[{ key: 'score', name: 'Điểm', color: SERIES_COLOR[0] }]} kind="line" height={168} label={`Điểm sức khỏe tri thức qua ${rows.length} ngày`} />)}
    </Card>)
}

function ComponentRow({ c, def }: { c: HealthComponent; def: boolean }) {
  return (
    <li className="ceo-comp">
      <div className="ceo-comp-t">
        <span className="ceo-comp-n">{c.label}</span>
        <span className="ceo-sub">Trọng số {num(c.weight)}%</span>
      </div>
      <div className="ceo-comp-b">
        <BandBar value={c.score} label={c.score == null ? 'Chưa đủ dữ liệu' : `${c.label}: ${c.score}%`} />
        <b className={clsx('ceo-comp-v', bandOf(c.score))}>{c.score == null ? <NoData /> : `${num(c.score)}%`}</b>
        <span className="ceo-comp-r">{c.total ? `${num(c.good)}/${num(c.total)}` : ''}</span>
      </div>
      {def && <div className="ceo-def-l">{c.definition}{c.total ? '.' : '. Chưa có mẫu số nên không tính vào điểm.'}</div>}
    </li>)
}

/** Năm thành phần với một nút "Cách tính" chung, thay cho năm nút lặp trên từng dòng. */
function Components({ h }: { h: Health }) {
  const [def, setDef] = useState(false)
  return (
    <Card title="Năm thành phần" aside={<button type="button" className="ov-link" aria-expanded={def} onClick={() => setDef(!def)}>{def ? 'Ẩn cách tính' : 'Cách tính'}</button>}>
      {def && <p className="ceo-def">Điểm tổng là trung bình có trọng số của năm thành phần. Thành phần chưa có dữ liệu thì không tính và trọng số được chia lại cho các phần còn lại.</p>}
      <ul className="ceo-comps">{h.components.map((c) => <ComponentRow key={c.key} c={c} def={def} />)}</ul>
    </Card>)
}

const Heat = ({ v, label, score }: { v: number | null; label: string; score?: boolean }) => (
  <td data-l={label} className="ceo-heat-td"><span className={clsx('ceo-heat', bandOf(v))}>{v == null ? '—' : score ? num(v) : `${num(v)}%`}</span></td>)

function SpaceTable({ rows, onAssign }: { rows: SpaceHealth[]; onAssign: (s: SpaceHealth) => void }) {
  return (
    <table className="ceo-table ceo-t-space">
      <thead><tr><th>Lĩnh vực</th><th className="n">Tài liệu</th><th className="c">Điểm</th><th className="c">Còn hiệu lực</th><th className="c">Có chủ</th><th className="c">Được dùng</th><th aria-label="Thao tác" /></tr></thead>
      <tbody>
        {rows.map((s) => (
          <tr key={s.space_id ?? 'none'}>
            <td className="full ceo-t-name"><b title={s.name}>{s.name}</b><span className="ceo-only-narrow ceo-sub">{num(s.documents)} tài liệu</span></td>
            <td className="n ceo-only-wide">{num(s.documents)}</td>
            <Heat v={s.score} label="Điểm" score />
            <Heat v={s.fresh} label="Còn hiệu lực" />
            <Heat v={s.owned} label="Có chủ" />
            <Heat v={s.used} label="Được dùng" />
            <td className="full ceo-t-act"><button type="button" className="btn outline sm" onClick={() => onAssign(s)}><Send size={14} />Giao việc</button></td>
          </tr>))}
      </tbody>
    </table>)
}

export default function HealthPage() {
  const { brief, loading, error, reload } = useBrief()
  const dialog = useDirectiveDialog(() => void reload())
  const h = brief?.health
  const assign = (s: SpaceHealth) => dialog.open({
    title: `Rà soát lĩnh vực ${s.name}`, note: s.score == null ? undefined : `Điểm sức khỏe hiện ${s.score}/100.`,
    source_type: s.space_id == null ? null : 'space', source_ref: s.space_id == null ? null : String(s.space_id),
  })
  return (
    <div className="hm ov ceo adm-ui adm-ceo">
      <CeoHead title="Sức khỏe tri thức" question="Tri thức công ty có khỏe không, chỗ nào yếu?" at={brief?.generated_at} loading={loading} onRefresh={() => void reload()} />
      <BriefError error={error} />
      {!brief && loading ? <ChartSkeleton height={320} /> : !h ? (!error && <FailNote />) : (
        <div className={clsx('ov-body', loading && 'stale')} aria-busy={loading}>
          <div className="ceo-2col ceo-2col-score adm-pair-start">
            <ScoreCard h={h} />
            <Trend h={h} />
          </div>
          <Components h={h} />
          <Card title="Theo lĩnh vực" aside={<span className="ceo-sub">Thấp nhất trước</span>}>
            {/* Điểm lĩnh vực chỉ có 3 thành phần gắn được với lĩnh vực; "Không mâu thuẫn" và "Trả lời được" chỉ tính cho cả công ty nên điểm lĩnh vực có thể khác điểm tổng */}
            {h.by_space.length > 0 && <p className="ceo-sub ceo-space-note">Điểm lĩnh vực tính từ 3 thành phần: còn hiệu lực, có người chịu trách nhiệm, được sử dụng. Không mâu thuẫn và trả lời được chỉ đo cho cả công ty, nên điểm lĩnh vực có thể khác điểm tổng {h.score == null ? '' : `${num(h.score)}`}.</p>}
            {!h.by_space.length ? <EmptyNote>Chưa có lĩnh vực nào có tài liệu đã xuất bản.</EmptyNote> : <SpaceTable rows={h.by_space} onAssign={assign} />}
          </Card>
        </div>)}
      {dialog.el}
    </div>)
}
