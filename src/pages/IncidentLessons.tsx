// Tab "Bài học" của trang Sự cố: gom theo nguyên nhân gốc và nhóm lỗi để thấy lỗi nào lặp lại, việc sửa quy trình nào còn mở.
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import clsx from 'clsx'
import { Inbox, Loader2 } from 'lucide-react'
import { ApiError, get } from '../lib/api'
import { fmtMinutes, LessonRow, ROOT_CAUSE_TEXT, RootCause } from '../lib/incident'
import { num } from '../lib/format'
import { ErrorBox } from '../components/shared'

interface LessonsResp { days?: number; totals?: LessonRow; by_root_cause?: LessonRow[]; by_error_group?: LessonRow[] }
const n = (v?: number | null) => v ?? 0
const incidents = (r: LessonRow) => n(r.incidents ?? r.count)
const repeats = (r: LessonRow) => n(r.repeats ?? r.repeat_count)
const fOpen = (r: LessonRow) => n(r.followups_open ?? r.followup_open)
const fDone = (r: LessonRow) => n(r.followups_done ?? r.followup_done)
const median = (r: LessonRow) => (r.median_hours_to_resolve != null ? r.median_hours_to_resolve * 60 : r.median_mttr_minutes ?? r.median_minutes ?? null)
const causeName = (r: LessonRow) => { const k = r.root_cause ?? r.key; return r.label || (k && ROOT_CAUSE_TEXT[k as RootCause]) || 'Chưa ghi nguyên nhân' }
const DAYS = [30, 90, 180]

export default function IncidentLessons() {
  const nav = useNavigate()
  const [days, setDays] = useState(90)
  const [data, setData] = useState<LessonsResp | null>(null)
  const [err, setErr] = useState<ApiError | string | null>(null)
  const load = () => { setErr(null); setData(null); get<LessonsResp>('/incidents/lessons', { days }).then(setData).catch((e) => { setData({}); setErr(e instanceof ApiError ? e : String(e)) }) }
  useEffect(load, [days]) // eslint-disable-line
  const causes = [...(data?.by_root_cause ?? [])].sort((a, b) => repeats(b) - repeats(a) || incidents(b) - incidents(a))
  const groups = [...(data?.by_error_group ?? [])].sort((a, b) => repeats(b) - repeats(a) || incidents(b) - incidents(a))
  const t = data?.totals
  const total = t ? incidents(t) : causes.reduce((s, r) => s + incidents(r), 0)
  const rep = t ? repeats(t) : causes.reduce((s, r) => s + repeats(r), 0)
  const open = t ? fOpen(t) : causes.reduce((s, r) => s + fOpen(r), 0)
  // Thống kê chỉ tính sự cố đã đóng; sự cố còn mở nêu riêng để không lẫn vào nhóm "Chưa rõ"
  const stillOpen = n(t?.open)
  const openNote = stillOpen ? <> Còn <b>{num(stillOpen)}</b> sự cố đang xử lý chưa tính vào đây.</> : null

  return (
    <div className="flex flex-col gap-4">
      <div className="il-head">
        <p className="m-0 text-sm text-ink-2">{data && !err ? (total ? <><b>{num(total)}</b> sự cố đã đóng, <b className={clsx(rep > 0 && 'text-red-700')}>{num(rep)}</b> lần lặp lại, <b>{num(open)}</b> việc sửa quy trình còn mở.{openNote}</> : <>{openNote}</>) : ' '}</p>
        <select className="select !w-auto" aria-label="Khoảng thời gian" value={days} onChange={(e) => setDays(Number(e.target.value))}>{DAYS.map((d) => <option key={d} value={d}>{d} ngày qua</option>)}</select>
      </div>
      <ErrorBox error={err} onRetry={load} />
      {!data && <div className="ls-empty-line"><Loader2 size={16} className="animate-spin" />Đang tải…</div>}
      {data && !err && !causes.length && !groups.length && <div className="ls-empty-line"><Inbox size={16} />{total ? 'Các sự cố đã đóng chưa ghi nguyên nhân gốc. Khi đóng sự cố, chọn nguyên nhân gốc để thấy lỗi nào hay lặp lại.' : `Chưa có sự cố nào được đóng trong ${days} ngày qua.`}</div>}
      {causes.length > 0 && <LessonTable title="Theo nguyên nhân gốc" name={causeName} rows={causes} />}
      {groups.length > 0 && <LessonTable title="Theo nhóm lỗi" name={(r) => r.error_group || r.label || r.key || 'Chưa phân loại'} rows={groups} />}
      {open > 0 && <button className="btn outline sm w-fit" onClick={() => nav('/chi-dao')}>Xem việc sửa quy trình còn mở</button>}
    </div>)
}

function LessonTable({ title, name, rows }: { title: string; name: (r: LessonRow) => string; rows: LessonRow[] }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="hm-h">{title}</h2>
      <div className="tbl-wrap ls-table">
        <table className="tbl ls-tbl">
          <thead><tr><th>Nhóm</th><th className="num">Sự cố</th><th className="num">Lặp lại</th><th>Việc sửa quy trình</th><th className="num">Khắc phục (trung vị)</th></tr></thead>
          <tbody>{rows.map((r, i) => (
            <tr key={i}>
              <td className="font-semibold">{name(r)}</td>
              <td className="num">{num(incidents(r))}</td>
              <td className={clsx('num', repeats(r) > 0 && 'il-rep')}>{num(repeats(r))}</td>
              <td className="whitespace-nowrap">{fOpen(r) + fDone(r) ? <>{fOpen(r) > 0 && <span className="il-open">{fOpen(r)} còn mở</span>}{fOpen(r) > 0 && fDone(r) > 0 && ' · '}{fDone(r) > 0 && `${fDone(r)} đã xong`}</> : <span className="text-muted">—</span>}</td>
              <td className="num whitespace-nowrap">{median(r) == null ? '—' : fmtMinutes(median(r))}</td>
            </tr>))}
          </tbody>
        </table>
      </div>
      <div className="ls-cards">{rows.map((r, i) => (
        <div key={i} className="ls-card !cursor-default">
          <span className="ls-card-top"><span className="ls-card-title">{name(r)}</span>{repeats(r) > 0 && <span className="il-rep text-sm whitespace-nowrap">Lặp lại {repeats(r)}</span>}</span>
          <span className="ls-card-meta">{incidents(r)} sự cố · khắc phục trung vị {median(r) == null ? '—' : fmtMinutes(median(r))}{fOpen(r) ? ` · ${fOpen(r)} việc còn mở` : ''}{fDone(r) ? ` · ${fDone(r)} đã xong` : ''}</span>
        </div>))}
      </div>
    </section>)
}
