import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ClipboardCheck, ExternalLink } from 'lucide-react'
import { get, post, useGet, ApiError } from '../lib/api'
import { dt, num, pct } from '../lib/format'
import { Empty, Pill, Seg, Stat } from './ui'
import { ErrorBox, Loading, Section } from './shared'
import { toast } from '../store/ui'
import { friendlyName } from '../lib/friendlyName'

type Days = '30' | '90'
const DaysSeg = ({ value, onChange }: { value: Days; onChange: (d: Days) => void }) => (
  <Seg sm value={value} onChange={onChange} options={[{ value: '30', label: '30 ngày' }, { value: '90', label: '90 ngày' }]} />
)

type Doc = { item_id: number; title: string; space_name: string | null; owner: { id: number; name: string } | null; votes: number; doc_votes: number; answer_votes: number; main_reason: string | null; last_at: string | null; review_open: boolean; review_due: string | null }
type Ans = { id: number; at: string; reasons: string[]; note: string; content_request: boolean; question: string | null; sources: { id: number; title: string }[] }
type Person = { id: number; name: string; role: string }

/** Tab "Chất lượng nội dung": tài liệu bị chê và câu trả lời bị chê gần đây. */
export function ContentQuality() {
  const nav = useNavigate()
  const [days, setDays] = useState<Days>('30')
  const docs = useGet<{ doc_feedback_ready: boolean; total: number; items: Doc[] }>('/content-quality/docs', { days })
  const ans = useGet<{ total: number; items: Ans[] }>('/content-quality/answers', { days })
  const unnamed = useGet<{ total: number; items: { item_id: number; title: string; space_name: string | null; owner_name: string | null }[] }>('/content-quality/unnamed')
  const [pick, setPick] = useState<number | null>(null)
  const [people, setPeople] = useState<Person[] | null>(null)
  const [who, setWho] = useState('')
  const [busy, setBusy] = useState(false)

  const open = async (d: Doc) => {
    setPick(d.item_id); setWho(d.owner ? String(d.owner.id) : '')
    if (!people) { try { setPeople(await get<Person[]>('/knowledge-gaps/assignees')) } catch { setPeople([]) } }
  }
  const send = async (d: Doc) => {
    setBusy(true)
    try {
      await post(`/content-quality/docs/${d.item_id}/review`, who ? { assignee_id: Number(who) } : {})
      toast.ok('Đã giao rà soát'); setPick(null); void docs.reload()
    } catch (e) { toast.error(e instanceof ApiError ? e.full : String(e)) }
    setBusy(false)
  }

  return (<>
    <div className="flex justify-end"><DaysSeg value={days} onChange={setDays} /></div>
    {unnamed.data && unnamed.data.total > 0 && (
      <Section title="Tài liệu chưa có tên dễ hiểu" sub={`${unnamed.data.total} tài liệu đang dùng có tên do máy sinh (ví dụ IMG_2041, dãy số). Vẫn tính vào "Tài liệu đang dùng"; mở từng tài liệu để đặt lại tên.`}>
        <div className="flex flex-col gap-1.5">
          {unnamed.data.items.slice(0, 20).map((d) => (
            <button key={d.item_id} type="button" className="text-left rounded-lg border border-line p-2 flex flex-wrap gap-x-3 gap-y-0.5 items-center hover:bg-bg" onClick={() => nav(`/items/${d.item_id}`)}>
              <b className="break-all min-w-[8rem] flex-1">{d.title}</b>
              <span className="text-[12px] text-muted">{d.space_name ?? 'Chưa xếp lĩnh vực'}{d.owner_name ? ` · ${d.owner_name}` : ''}</span>
            </button>
          ))}
          {unnamed.data.total > 20 && <span className="text-[12px] text-muted">Còn {unnamed.data.total - 20} tài liệu nữa.</span>}
        </div>
      </Section>
    )}
    <Section title="Tài liệu bị chê" sub="Gộp phiếu “Không hữu ích” trên tài liệu và câu trả lời bị chê có dùng tài liệu này làm nguồn">
      {docs.loading && !docs.data ? <Loading /> : docs.error ? <ErrorBox error={docs.error} onRetry={docs.reload} /> : !docs.data || docs.data.items.length === 0 ? <Empty text="Chưa có tài liệu nào bị chê trong kỳ này" /> : (
        <div className="flex flex-col gap-2">
          {docs.data.items.map((d) => (
            <div key={d.item_id} className="rounded-lg border border-line p-2.5 flex flex-col gap-2">
              <div className="flex items-start gap-2 flex-wrap">
                <Pill sm tone="bad">{d.votes} phiếu</Pill>
                <b className="flex-1 min-w-[10rem] break-words">{d.title}</b>
              </div>
              <div className="text-[12px] text-muted flex flex-wrap gap-x-3 gap-y-1">
                {d.main_reason && <span>Lý do chính: <b className="text-ink">{d.main_reason}</b></span>}
                <span>Trên tài liệu {d.doc_votes} · Qua trả lời {d.answer_votes}</span>
                {d.owner && <span>Chủ tài liệu: {friendlyName(d.owner.name)}</span>}
                {d.last_at && <span>Gần nhất {dt(d.last_at, false)}</span>}
              </div>
              <div className="flex gap-2 flex-wrap">
                <button className="btn outline sm" onClick={() => nav(`/items/${d.item_id}`)}><ExternalLink size={13} />Mở tài liệu</button>
                {d.review_open
                  ? <Pill sm tone="ok">Đã giao rà soát{d.review_due ? `, hạn ${dt(d.review_due, false)}` : ''}</Pill>
                  : <button className="btn sm" onClick={() => void open(d)}><ClipboardCheck size={13} />Giao rà soát</button>}
              </div>
              {pick === d.item_id && !d.review_open && (
                <div className="flex gap-2 flex-wrap items-center bg-surface-2 rounded-md p-2">
                  <label className="text-[12px]" htmlFor={`who-${d.item_id}`}>Giao cho</label>
                  <select id={`who-${d.item_id}`} className="input !w-56 !py-1" value={who} onChange={(e) => setWho(e.target.value)}>
                    {!d.owner && <option value="">Chọn người nhận</option>}
                    {(people || []).map((p) => <option key={p.id} value={p.id}>{p.name}{d.owner && d.owner.id === p.id ? ' (chủ tài liệu)' : ''}</option>)}
                  </select>
                  <button className="btn sm" disabled={busy || !who} onClick={() => void send(d)}>Giao việc</button>
                  <button className="btn outline sm" disabled={busy} onClick={() => setPick(null)}>Hủy</button>
                </div>)}
            </div>))}
          {!docs.data.doc_feedback_ready && <p className="text-[12px] text-muted">Chưa đọc được phiếu trên tài liệu; mới tính câu trả lời bị chê.</p>}
        </div>)}
    </Section>
    <Section title="Câu trả lời bị chê gần đây" sub="Câu hỏi chỉ hiện khi có nguồn và bạn được xem mọi nguồn đó; không hiện tên người hỏi">
      {ans.loading && !ans.data ? <Loading /> : ans.error ? <ErrorBox error={ans.error} onRetry={ans.reload} /> : !ans.data || ans.data.items.length === 0 ? <Empty text="Chưa có câu trả lời nào bị chê" /> : (
        <div className="flex flex-col gap-2">
          {ans.data.items.slice(0, 20).map((a) => (
            <div key={a.id} className="rounded-lg border border-line p-2.5 flex flex-col gap-1.5">
              <div className="break-words">{a.question ? <b>{a.question}</b> : <span className="text-muted">Câu hỏi không hiển thị (không có nguồn hoặc nguồn bị hạn chế)</span>}</div>
              <div className="flex flex-wrap gap-1.5 items-center">
                {a.reasons.map((r) => <Pill key={r} sm tone="warn">{r}</Pill>)}
                {a.content_request && <Pill sm tone="gray">Đề nghị bổ sung tài liệu</Pill>}
                <span className="text-[11px] text-muted">{dt(a.at, false)}</span>
              </div>
              {a.note && <div className="text-[12px] text-muted break-words">Ghi chú: {a.note}</div>}
              {a.sources.length > 0 && <div className="flex flex-wrap gap-1.5">{a.sources.map((s) => <button key={s.id} className="cat-chip !py-0.5 !px-2 !text-[11px]" onClick={() => nav(`/items/${s.id}`)}>{s.title}</button>)}</div>}
            </div>))}
        </div>)}
    </Section>
  </>)
}

type Reviewer = { reviewer_id: number; name: string; decisions: number; approved: number; rejected: number; return_rate: number | null; avg_hours: number | null; median_hours: number | null }
type Approvals = {
  min_sample: number; totals: { decisions: number; approved: number; rejected: number; return_rate: number | null }
  reviewers: Reviewer[]; top_reasons: { reason: string; count: number }[]
  contributors: { owner_id: number; name: string; submissions: number; returned: number; return_rate: number }[]
  overdue: { total: number; items: { item_id: number; title: string; risk_level: string; waiting_days: number; owner_name: string | null }[] }
}
const hours = (h: number | null) => (h == null ? '—' : h < 1 ? 'dưới 1 giờ' : h >= 48 ? `${num(h / 24, 1)} ngày` : `${num(h, 1)} giờ`)

/** Tab "Duyệt": phân tích duyệt bài theo người duyệt, lý do trả, người đóng góp, bài quá hạn. */
export function ApprovalStats() {
  const nav = useNavigate()
  const [days, setDays] = useState<Days>('30')
  const { data, loading, error, reload } = useGet<Approvals>('/content-quality/approvals', { days })
  if (loading && !data) return <Loading />
  if (error) return <ErrorBox error={error} onRetry={reload} />
  if (!data) return null
  return (<>
    <div className="flex justify-end"><DaysSeg value={days} onChange={setDays} /></div>
    <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
      <Stat label="Bài đã quyết định" value={data.totals.decisions} />
      <Stat label="Đã duyệt" value={data.totals.approved} />
      <Stat label="Trả lại" value={data.totals.rejected} hint={data.totals.return_rate == null ? undefined : `${pct(data.totals.return_rate)} số bài`} />
      <Stat label="Chờ quá hạn" value={data.overdue.total} />
    </div>
    <Section title="Theo người duyệt" sub="Thời gian tính từ lần sửa cuối của bài đến lúc duyệt hoặc trả">
      {data.reviewers.length === 0 ? <Empty text="Chưa có bài nào được duyệt trong kỳ này" /> : (
        <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Người duyệt</th><th className="num">Số bài</th><th className="num">Tỉ lệ trả</th><th className="num">Trung bình</th><th className="num">Trung vị</th></tr></thead><tbody>
          {data.reviewers.map((r) => <tr key={r.reviewer_id}><td className="font-bold">{r.name}</td><td className="num">{r.decisions}</td><td className="num">{pct(r.return_rate)}</td><td className="num">{hours(r.avg_hours)}</td><td className="num">{hours(r.median_hours)}</td></tr>)}</tbody></table></div>)}
    </Section>
    <div className="grid xl:grid-cols-2 gap-3">
      <Section title="Lý do bị trả nhiều nhất">
        {data.top_reasons.length === 0 ? <Empty text="Chưa có bài bị trả" /> : <div className="flex flex-col gap-2">{data.top_reasons.map((r) => <div key={r.reason} className="flex items-center gap-2 p-2.5 rounded-lg border border-line"><span className="flex-1 break-words">{r.reason}</span><Pill sm tone="warn">{r.count} lần</Pill></div>)}</div>}
      </Section>
      <Section title="Người đóng góp hay bị trả bài" sub={`Chỉ tính người có từ ${data.min_sample} bài trở lên`}>
        {data.contributors.length === 0 ? <Empty text="Chưa đủ số bài để so sánh" /> : <div className="flex flex-col gap-2">{data.contributors.slice(0, 8).map((c) => <div key={c.owner_id} className="flex items-center gap-2 p-2.5 rounded-lg border border-line"><b className="flex-1 truncate">{c.name}</b><span className="text-[12px] text-muted">{c.returned}/{c.submissions} bài</span><Pill sm tone={c.return_rate >= 0.5 ? 'bad' : 'gray'}>{pct(c.return_rate)}</Pill></div>)}</div>}
      </Section>
    </div>
    <Section title="Bài chờ duyệt quá hạn" sub="Hạn theo mức rủi ro: mức 2 là 3 ngày làm việc, mức 3 là 2 ngày">
      {data.overdue.items.length === 0 ? <Empty text="Không có bài quá hạn" /> : <div className="flex flex-col gap-2">{data.overdue.items.map((o) => (
        <button key={o.item_id} className="text-left flex items-center gap-2 p-2.5 rounded-lg border border-line hover:bg-brand-50 cursor-pointer" onClick={() => nav(`/items/${o.item_id}`)}>
          <Pill sm tone="bad">{o.waiting_days} ngày</Pill><b className="flex-1 truncate">{o.title}</b>{o.owner_name && <span className="text-xs text-muted">{o.owner_name}</span>}</button>))}</div>}
    </Section>
  </>)
}
