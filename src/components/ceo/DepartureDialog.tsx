// Mô phỏng "Nếu người này nghỉ": những gì mất đi và ai có thể nhận thay. Chỉ số đếm và tiêu đề, không có nội dung tài liệu.
import { INCIDENTS_ENABLED } from '../../lib/releaseStage'
import { Link } from 'react-router-dom'
import clsx from 'clsx'
import { Send } from 'lucide-react'
import { useGet } from '../../lib/api'
import { num, ROLE_LABEL } from '../../lib/format'
import { Modal } from '../ui'
import { ErrorBox, Loading } from '../shared'
import { Departure, DirectivePreset } from './types'
import { NoData } from './parts'

export const handoverPreset = (id: number, name: string, assignee?: number | null): DirectivePreset => ({
  title: `Chuyển giao tài liệu của ${name}`, note: `Chuyển người chịu trách nhiệm các tài liệu đang đứng tên ${name}.`, source_type: 'people', source_ref: String(id), suggested_assignee_id: assignee ?? null,
})

const Num = ({ label, value, unit = '', tone }: { label: string; value: number | null; unit?: string; tone?: 'bad' }) => (
  <div className={clsx('ceo-mini', tone)}><b>{value == null ? <NoData /> : `${num(value)}${unit}`}</b><span>{label}</span></div>)

export default function DepartureDialog({ id, name, onClose, onAssign }: { id: number; name: string; onClose: () => void; onAssign: (p: DirectivePreset) => void }) {
  const { data: d, loading, error, reload } = useGet<Departure>(`/executive/people/${id}/departure`)
  const assign = (uid?: number | null) => onAssign(handoverPreset(id, d?.user.name ?? name, uid))
  return (
    <Modal size="lg" className="adm-ui adm-ceo" title={`Nếu ${d?.user.name ?? name} nghỉ`} onClose={onClose}
      footer={<>
        <button type="button" className="btn outline" onClick={onClose}>Đóng</button>
        <button type="button" className="btn" disabled={!d} onClick={() => assign(d?.suggestions?.[0]?.user_id)}><Send size={15} />Giao việc chuyển giao</button>
      </>}>
      <ErrorBox error={error} onRetry={reload} />
      {loading && !d && <Loading />}
      {d && (
        <div className="ceo-dep">
          <div className="ceo-minis">
            <Num label="Tài liệu đã xuất bản" value={d.documents?.live ?? null} />
            <Num label="Trên toàn kho" value={d.documents?.share_pct ?? null} unit="%" />
            <Num label="Lượt xem 90 ngày" value={d.views_90d} />
            <Num label="Người bị ảnh hưởng" value={d.people_affected} />
            <Num label="Nháp và chờ duyệt" value={d.documents ? d.documents.draft + d.documents.pending : null} />
            {INCIDENTS_ENABLED && <Num label="Sự cố đang nhận" value={d.open_work?.incidents_assigned ?? null} tone={d.open_work?.incidents_assigned ? 'bad' : undefined} />}
            <Num label="Bài chờ duyệt" value={d.open_work?.reviews_pending ?? null} />
            <Num label="Chỉ đạo đang mở" value={d.open_work?.directives_open ?? null} />
          </div>

          <section>
            <h4>Theo lĩnh vực</h4>
            {!d.by_space ? <NoData /> : !d.by_space.length ? <div className="ceo-none">Không đứng tên tài liệu nào đã xuất bản</div> : (
              <ul className="ceo-rows">
                {d.by_space.map((s) => (
                  <li key={s.space_id ?? s.name} className="ceo-dep-sp">
                    <span className="ceo-grow" title={s.name}>{s.name}</span>
                    <span className="ceo-w-bar"><span className={clsx('ceo-bar', s.share_pct >= 70 ? 'poor' : s.share_pct >= 40 ? 'fair' : 'brand')} role="img" aria-label={`Giữ ${s.share_pct}%`}><i style={{ width: `${Math.min(100, s.share_pct)}%` }} /></span></span>
                    <b>{num(s.documents)}/{num(s.total)}</b>
                    <span className={clsx('ceo-tag', !s.other_owners && 'bad')}>{s.other_owners ? `${num(s.other_owners)} người khác` : 'Không có ai khác'}</span>
                  </li>))}
              </ul>)}
          </section>

          {!!d.suggestions?.length && (
            <section>
              <h4>Người có thể nhận</h4>
              <ul className="ceo-rows">
                {d.suggestions.map((s) => (
                  <li key={s.user_id}>
                    <span className="ov-av" aria-hidden>{s.name.trim().charAt(0).toUpperCase()}</span>
                    <span className="ceo-grow2"><b>{s.name}</b><small>{s.reason}</small></span>
                    <button type="button" className="btn outline sm" onClick={() => assign(s.user_id)}>Giao</button>
                  </li>))}
              </ul>
            </section>)}

          {!d.top_documents ? <section><h4>Tài liệu được xem nhiều</h4><NoData /></section> : d.top_documents.length > 0 && (
            <section>
              <h4>Tài liệu được xem nhiều</h4>
              <ul className="ceo-rows">
                {d.top_documents.map((t) => (
                  <li key={t.id}>
                    <Link to={`/items/${t.id}`} className="ceo-grow ceo-a" title={t.title}>{t.title}</Link>
                    {t.space && <span className="ceo-sub ceo-nowide">{t.space}</span>}
                    <b>{num(t.views_90d)}</b>
                  </li>))}
              </ul>
            </section>)}
          <div className="ceo-sub">Vai trò: {ROLE_LABEL[d.user.role] || d.user.role}{d.user.active ? '' : ', đã ngừng hoạt động'}</div>
        </div>)}
    </Modal>)
}
