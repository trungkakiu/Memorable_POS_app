// Điểm mù: điều người dùng tìm mà không có, lĩnh vực có tài liệu nhưng ít ai mở. Giao việc soạn hoặc rà soát ngay từng dòng.
import clsx from 'clsx'
import { Eye, Search, SearchX, Send } from 'lucide-react'
import { Link } from 'react-router-dom'
import { num } from '../../lib/format'
import { useGet } from '../../lib/api'
import { Card, ChartSkeleton, EmptyNote, FailNote } from '../../components/overview/charts'
import { BriefError, CeoHead, CeoTile, NoData, useBrief } from '../../components/ceo/parts'
import { useDirectiveDialog } from '../../components/ceo/DirectiveDialog'

export default function BlindSpotsPage() {
  const { brief, loading, error, reload } = useBrief()
  const dialog = useDirectiveDialog(() => void reload())
  const s = brief?.blind_spots
  const chat = useGet<{ new: number }>('/knowledge-gaps/summary')
  const failed = s ? s.gaps.reduce((a, g) => a + g.searches, 0) : null
  return (
    <div className="hm ov ceo adm-ui adm-ceo">
      <CeoHead title="Điểm mù" question={`Người dùng cần gì mà kho chưa có? Tính theo ${brief?.blind_spots?.window_days ?? 30} ngày gần nhất`} at={brief?.generated_at} loading={loading} onRefresh={() => void reload()} />
      <BriefError error={error} />
      {!brief && loading ? <ChartSkeleton height={320} /> : !s ? (!error && <FailNote />) : (
        <div className={clsx('ov-body', loading && 'stale')} aria-busy={loading}>
          <div className="ceo-tiles three adm-kpi-grid c3">
            <CeoTile icon={<SearchX size={18} />} label="Câu tìm không ra" loading={false} value={num(s.gaps.length)} tone={s.gaps.length ? 'warn' : undefined} note={`Nhiều nhất, trong ${s.window_days} ngày`} />
            <CeoTile icon={<Search size={18} />} label="Lượt tìm thất bại" loading={false} value={num(failed)} note="Của các câu trong danh sách" />
            <CeoTile icon={<Eye size={18} />} label="Lĩnh vực ít dùng" loading={false} value={num(s.little_used_spaces.length)} tone={s.little_used_spaces.length ? 'warn' : undefined} note="Có tài liệu, ít người mở" />
          </div>
          <div className="ceo-2col adm-pair-start">
            <Card title="Tìm không ra" aside={chat.data && chat.data.new > 0 ? <Link className="ov-link" to="/cau-hoi-chua-co-dap-an" title="Câu hỏi trong chat chưa có đáp án">{num(chat.data.new)} câu hỏi chat chưa có đáp án</Link> : null}>
              {!s.gaps.length ? <EmptyNote>Không có lượt tìm nào không ra kết quả trong kỳ này.</EmptyNote> : (
                <ul className="ceo-rows ceo-gaps">
                  {s.gaps.map((g) => (
                    <li key={g.query}>
                      <span className="ceo-grow2"><b title={g.query}>{g.query}</b><small>{num(g.searches)} lượt, {g.people == null ? <NoData /> : `${num(g.people)} người`}</small></span>
                      <button type="button" className="btn outline sm" onClick={() => dialog.open({ title: `Soạn tài liệu: ${g.query}`.slice(0, 255), note: `${g.searches} lượt tìm không ra trong ${s.window_days} ngày.`, source_type: 'gap', source_ref: g.query.slice(0, 120) })}><Send size={14} />Giao soạn</button>
                    </li>))}
                </ul>)}
            </Card>
            <Card title="Lĩnh vực ít dùng">
              {!s.little_used_spaces.length ? <EmptyNote>Không có lĩnh vực nào ít được dùng.</EmptyNote> : (
                <ul className="ceo-rows ceo-gaps">
                  {s.little_used_spaces.map((x) => (
                    <li key={x.space_id ?? x.name}>
                      <span className="ceo-grow2"><b title={x.name}>{x.name}</b><small>{num(x.documents)} tài liệu, {num(x.views)} lượt xem</small></span>
                      <button type="button" className="btn outline sm" onClick={() => dialog.open({ title: `Rà soát lĩnh vực ${x.name}`, note: `${x.documents} tài liệu, ${x.views} lượt xem.`, source_type: x.space_id == null ? null : 'space', source_ref: x.space_id == null ? null : String(x.space_id) })}><Send size={14} />Giao rà soát</button>
                    </li>))}
                </ul>)}
            </Card>
          </div>
        </div>)}
      {dialog.el}
    </div>)
}
