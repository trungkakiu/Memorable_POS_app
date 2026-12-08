// Trang chi tiết đằng sau từng con số ở trang chủ Giám đốc: đúng danh sách đã lọc, không phải danh sách chung.
// /dieu-hanh/chi-tiet/:kind (official, new7, unread, sole) và /dieu-hanh/chi-tiet/phong/:id (một lĩnh vực).
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Send } from 'lucide-react'
import { ApiError, useGet } from '../../lib/api'
import { dt, num } from '../../lib/format'
import { ErrorBox } from '../../components/shared'
import { Card, ChartSkeleton, EmptyNote } from '../../components/overview/charts'
import { BandBar, bandOf, CeoHead, Move, NoData, useBrief } from '../../components/ceo/parts'
import clsx from 'clsx'
import { useDirectiveDialog } from '../../components/ceo/DirectiveDialog'
import type { SoleRow } from '../../components/ceo/types'

interface DocRow { id: number; title: string; space?: string | null; owner_name?: string | null; official_at?: string | null; created_at?: string | null }
interface UnreadPerson { user_id: number; name: string; group: string | null; count: number; documents: { id: number; code: string; title: string }[] }
interface ListData { kind: string; rows?: (DocRow & SoleRow)[]; people?: UnreadPerson[]; documents?: number; audience?: number; acked?: number; pct?: number | null }
interface DeptDetail {
  space: { id: number; name: string }
  pending: { id: number; title: string; waiting_days: number | null; owner_name: string | null }[]
  past_review: { id: number; title: string; next_review_date: string; days_over: number | null; owner_name: string | null }[]
  unread: { id: number; title: string; pending_count: number; ack_pct: number | null }[]
  late_directives: { id: number; title: string; due_date: string; assignee_name: string | null }[]
}

const Back = () => <Link to="/" className="ov-link ceo-back"><ArrowLeft size={14} aria-hidden /><span>Về trang chủ</span></Link>
const Doc = ({ id, title }: { id: number; title: string }) => <Link to={`/items/${id}`} className="ov-link" title={title}>{title}</Link>

function DocList({ rows, note }: { rows: DocRow[]; note: (r: DocRow) => string }) {
  if (!rows.length) return <EmptyNote>Không có tài liệu nào.</EmptyNote>
  return (
    <ul className="ceo-rows">
      {rows.map((r) => <li key={r.id} className="drill-row"><span className="ceo-grow2"><Doc id={r.id} title={r.title} /><small>{note(r)}</small></span></li>)}
    </ul>)
}

/** Danh sách tài liệu dạng bảng gọn: tên, lĩnh vực, người giữ, mốc thời gian (điện thoại: tên một dòng, ba ô nhỏ bên dưới). */
function DocTable({ rows, whenLabel, when }: { rows: DocRow[]; whenLabel: string; when: (r: DocRow) => string }) {
  if (!rows.length) return <EmptyNote>Không có tài liệu nào.</EmptyNote>
  return (
    <div className="drill-tbl" role="table">
      <div className="drill-th" role="row"><span>Tài liệu</span><span>Lĩnh vực</span><span>Người giữ</span><span>{whenLabel}</span></div>
      {rows.map((r) => (
        <div key={r.id} className="drill-tr" role="row">
          <span className="drill-t"><Doc id={r.id} title={r.title} /></span>
          <span data-l="Lĩnh vực" title={r.space ?? ''}>{r.space || '—'}</span>
          <span data-l="Người giữ" title={r.owner_name ?? ''}>{r.owner_name || '—'}</span>
          <span data-l={whenLabel}>{when(r) || '—'}</span>
        </div>))}
    </div>)
}

function Unread() {
  const [sp] = useSearchParams()
  const item = sp.get('item')
  const { data, loading, error, reload } = useGet<ListData>('/executive/lists/unread', item ? { item } : undefined)
  const people = data?.people ?? []
  return (
    <>
      <p className="drill-sub">{data ? <>Còn <b>{num(people.length)}</b> người chưa đọc{data.pct != null && <> · cả công ty đã đọc {data.pct}%</>}.{item ? ' Đang lọc theo một tài liệu.' : ''}</> : 'Đang tải…'}</p>
      <ErrorBox error={error} onRetry={() => void reload()} />
      {!data && loading ? <ChartSkeleton height={200} /> : data && (
        <Card title="Người chưa đọc">
          {!people.length ? <EmptyNote>Mọi người đã đọc.</EmptyNote> : (
            <ul className="ceo-rows">
              {people.map((p) => (
                <li key={p.user_id} className="drill-row">
                  <span className="ceo-grow2"><b>{p.name}</b><small>{[p.group, `${num(p.count)} tài liệu chưa đọc`].filter(Boolean).join(' · ')}</small></span>
                  <span className="drill-docs">{p.documents.slice(0, 3).map((d) => <Link key={d.id} to={`/items/${d.id}`} className="ov-link" title={d.title}>{d.title} ({d.code})</Link>)}{p.documents.length > 3 && <small> +{p.documents.length - 3}</small>}</span>
                </li>))}
            </ul>)}
        </Card>)}
    </>)
}

function Sole({ open }: { open: ReturnType<typeof useDirectiveDialog>['open'] }) {
  const { data, loading, error, reload } = useGet<ListData>('/executive/lists/sole')
  const rows = (data?.rows ?? []) as SoleRow[]
  return (
    <>
      <p className="drill-sub">{data ? <><b>{num(rows.length)}</b> lĩnh vực chỉ có một người giữ phần lớn tài liệu. Nghỉ người đó là mất tri thức.</> : 'Đang tải…'}</p>
      <ErrorBox error={error} onRetry={() => void reload()} />
      {!data && loading ? <ChartSkeleton height={200} /> : data && (
        <Card title="Lĩnh vực phụ thuộc một người">
          {!rows.length ? <EmptyNote>Mỗi lĩnh vực đều có từ hai người giữ.</EmptyNote> : (
            <ul className="ceo-rows ceo-risks">
              {rows.map((r) => (
                <li key={r.space_id}>
                  <span className="ceo-grow2"><Link to={r.to} className="ov-link"><b>{r.name}</b></Link><small>{r.owner_name} giữ {r.share_pct}% tài liệu ({r.held}/{r.documents}){!r.owner_active ? ' · đã ngừng hoạt động' : ''}</small></span>
                  <button type="button" className="btn sm" onClick={() => open(r.directive)}><Send size={14} />Giao việc</button>
                </li>))}
            </ul>)}
        </Card>)}
    </>)
}

function Dept({ data, loading, error, reload }: { data: DeptDetail | null; loading: boolean; error: ApiError | null; reload: () => Promise<unknown> | void }) {
  return (
    <>
      {error?.status === 404 ? <EmptyNote>Không có dữ liệu.</EmptyNote> : <ErrorBox error={error} onRetry={() => void reload()} />}
      {!data && loading ? <ChartSkeleton height={240} /> : data && (
        <div className="ceo-2col adm-pair-start">
          <Card title={`Bài chờ duyệt (${num(data.pending.length)})`}>
            <DocList rows={data.pending} note={(r) => `${(r as unknown as DeptDetail['pending'][0]).waiting_days ?? 0} ngày chờ${r.owner_name ? ` · ${r.owner_name}` : ''}`} />
          </Card>
          <Card title={`Quá hạn rà soát (${num(data.past_review.length)})`}>
            <DocList rows={data.past_review} note={(r) => { const x = r as unknown as DeptDetail['past_review'][0]; return `Hạn ${dt(x.next_review_date, false)}${x.days_over != null ? `, quá ${x.days_over} ngày` : ''}${r.owner_name ? ` · ${r.owner_name}` : ''}` }} />
          </Card>
          <Card title={`Tài liệu còn người chưa đọc (${num(data.unread.length)})`}>
            {!data.unread.length ? <EmptyNote>Không có.</EmptyNote> : (
              <ul className="ceo-rows">{data.unread.map((u) => (
                <li key={u.id} className="drill-row"><span className="ceo-grow2"><Doc id={u.id} title={u.title} /><small>Còn {u.pending_count} người chưa đọc{u.ack_pct != null ? ` · đã đọc ${u.ack_pct}%` : ''}</small></span>
                  <Link to={`/dieu-hanh/chi-tiet/unread?item=${u.id}`} className="ov-link">Ai chưa đọc</Link></li>))}</ul>)}
          </Card>
          <Card title={`Chỉ đạo trễ (${num(data.late_directives.length)})`}>
            {!data.late_directives.length ? <EmptyNote>Không có.</EmptyNote> : (
              <ul className="ceo-rows">{data.late_directives.map((d) => <li key={d.id} className="drill-row"><span className="ceo-grow2"><b>{d.title}</b><small>Hạn {dt(d.due_date, false)}{d.assignee_name ? ` · ${d.assignee_name}` : ''}</small></span></li>)}</ul>)}
            <p className="sp-note"><Link to="/chi-dao" className="ov-link">Mở trang Chỉ đạo</Link></p>
          </Card>
        </div>)}
    </>)
}

/** Vì sao điểm sức khỏe ra con số này: mỗi yếu tố đóng góp bao nhiêu điểm, bằng chữ dễ hiểu. */
function HealthWhy() {
  const { brief, loading, error, reload } = useBrief()
  const h = brief?.health
  const scored = h ? h.components.filter((c) => c.score != null) : []
  const totalW = scored.reduce((t, c) => t + c.weight, 0)
  const pts = (c: { weight: number; score: number | null }) => (totalW > 0 && c.score != null ? (c.weight * c.score) / totalW : 0)
  const lowest = scored.length ? scored.reduce((a, b) => (b.score! < a.score! ? b : a)) : null
  return (
    <>
      <ErrorBox error={error} onRetry={() => void reload()} />
      {!h && loading ? <ChartSkeleton height={260} /> : h && (
        <>
          <Card title={h.score == null ? 'Điểm sức khỏe' : `Điểm sức khỏe ${num(h.score)}/100`}
            aside={h.delta_7d == null ? <span className="ceo-sub">Chưa có số 7 ngày trước để so sánh</span> : <Move by={h.delta_7d} text="điểm so với 7 ngày trước" />}>
            <p className="ceo-def">Điểm tổng là trung bình có trọng số của {num(scored.length)} yếu tố dưới đây. Mỗi yếu tố được chấm theo tỉ lệ tài liệu đạt. Yếu tố nào chưa có dữ liệu thì không tính và phần trọng số được chia lại cho các yếu tố còn lại.</p>
            <ul className="ceo-comps">
              {h.components.map((c) => (
                <li key={c.key} className="ceo-comp">
                  <div className="ceo-comp-t"><span className="ceo-comp-n">{c.label}</span><span className="ceo-sub">{c.score == null ? 'Chưa đủ dữ liệu, không tính vào điểm' : `Đóng góp ${num(pts(c), 1)} trên ${num((c.weight / (totalW || 1)) * 100, 1)} điểm tối đa`}</span></div>
                  <div className="ceo-comp-b">
                    <BandBar value={c.score} label={c.score == null ? 'Chưa đủ dữ liệu' : `${c.label}: ${c.score}%`} />
                    <b className={clsx('ceo-comp-v', bandOf(c.score))}>{c.score == null ? <NoData /> : `${num(c.score)}%`}</b>
                    <span className="ceo-comp-r">{c.total ? `${num(c.good)}/${num(c.total)}` : ''}</span>
                  </div>
                  <div className="ceo-def-l">{c.definition}. Trọng số {num(c.weight)}%.</div>
                </li>))}
            </ul>
            {h.explain?.text && <p className="sp-note">{h.explain.text}</p>}
            {lowest && lowest.score! < 100 && <p className="sp-note">Kéo điểm xuống nhiều nhất: <b>{lowest.label}</b> ({num(lowest.score!)}%).</p>}
          </Card>
          <p className="sp-note"><Link to="/dieu-hanh" className="ov-link">Xem các điểm cần chú ý</Link></p>
        </>)}
    </>)
}

const TITLES: Record<string, [string, string]> = {
  official: ['Tài liệu chính thống', 'Tài liệu đang dùng đã được đánh dấu là nguồn chính thống'],
  new7: ['Tài liệu mới 7 ngày', 'Tài liệu đang dùng được tạo trong 7 ngày gần nhất'],
  unread: ['Người chưa đọc', 'Ai còn nợ tài liệu bắt buộc đọc (hệ thống tự ghi nhận khi mở đủ lâu hoặc được trích dẫn khi hỏi trợ lý)'],
  'suc-khoe': ['Vì sao điểm sức khỏe là vậy', 'Mỗi yếu tố đóng góp bao nhiêu điểm vào điểm tổng'],
  sole: ['Lĩnh vực phụ thuộc một người', 'Nghỉ một người là mất tri thức: giao rút tri thức ngay'],
}

export default function DrillPage() {
  const { kind = '', id } = useParams()
  const dialog = useDirectiveDialog()
  const isDept = kind === 'phong' && !!id
  const dept = useGet<DeptDetail>(`/executive/departments/${id ?? ''}`, undefined, isDept)
  const [title, q] = isDept ? [dept.data ? dept.data.space.name : 'Phòng', 'Việc đang vướng ở phòng này'] : TITLES[kind] ?? ['Chi tiết', '']
  const list = useGet<ListData>(`/executive/lists/${kind}`, undefined, !isDept && (kind === 'official' || kind === 'new7'))
  return (
    <div className="hm ov ceo adm-ui adm-ceo">
      <CeoHead title={title} question={q} actions={<Back />} />
      {isDept && <Dept data={dept.data ?? null} loading={dept.loading} error={dept.error} reload={dept.reload} />}
      {kind === 'suc-khoe' && <HealthWhy />}
      {kind === 'unread' && <Unread />}
      {kind === 'sole' && <Sole open={dialog.open} />}
      {(kind === 'official' || kind === 'new7') && (
        <>
          <ErrorBox error={list.error} onRetry={() => void list.reload()} />
          {!list.data && list.loading ? <ChartSkeleton height={200} /> : list.data && (
            <Card title={`${title} (${num(list.data.rows?.length ?? 0)})`}>
              <DocTable rows={list.data.rows ?? []} whenLabel={kind === 'official' ? 'Chính thống từ' : 'Tạo lúc'} when={(r) => (kind === 'official' ? (r.official_at ? dt(r.official_at, false) : '') : r.created_at ? dt(r.created_at, false) : '')} />
            </Card>)}
        </>)}
      {!isDept && !TITLES[kind] && <EmptyNote>Không có trang này.</EmptyNote>}
      {dialog.el}
    </div>)
}
