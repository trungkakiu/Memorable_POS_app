import { Link, useSearchParams } from 'react-router-dom'
import { useState } from 'react'
import { Archive, FileCheck2, Undo2 } from 'lucide-react'
import clsx from 'clsx'
import { ApiError, post, useGet } from '../lib/api'
import { dt } from '../lib/format'
import { confirmDialog, toast } from '../store/ui'
import { Empty, PageHeader } from '../components/ui'
import { AdmEmpty } from '../components/admin/AdmEmpty'
import { AdmKpiRow } from '../components/admin/AdmKpiRow'
import { isAdmRole } from '../lib/admSkin'
import { useAuth } from '../store/auth'
import { ErrorBox, Loading } from '../components/shared'

// "Còn cần tài liệu này không?": chủ tài liệu chọn Giữ hoặc Lưu trữ. Dùng được ở mọi giao diện (Quản lý, Văn phòng, Sản xuất).
interface Doc { id: number; item_id: number; title: string; last_used_at: string | null; due_at: string | null }

interface StaleOverview { settings?: { days: number; reply_days: number }; asked: unknown[]; suggested: unknown[]; archived: unknown[] }

export default function KeepOrArchive() {
  const role = useAuth((s) => s.user?.role)
  const adm = isAdmRole(role)
  // Số toàn công ty chỉ quản trị viên xem được (cùng nguồn trang quản trị tài liệu quá hạn)
  const ov = useGet<StaleOverview>('/governance/stale-docs', undefined, role === 'admin')
  const [sp] = useSearchParams()
  const focus = Number(sp.get('id')) || 0
  const { data, loading, error, reload } = useGet<{ documents: Doc[] }>('/governance/stale-docs/mine')
  const [busy, setBusy] = useState<number | null>(null)
  async function act(d: Doc, what: 'keep' | 'archive') {
    const keep = what === 'keep'
    if (!(await confirmDialog(keep ? 'Giữ tài liệu này?' : 'Lưu trữ tài liệu này?', keep ? `“${d.title}” được giữ thêm một thời gian, chưa hỏi lại.` : `“${d.title}” sẽ không còn hiện cho người đọc. Quản trị có thể khôi phục lại.`, { okText: keep ? 'Giữ' : 'Lưu trữ', danger: !keep }))) return
    setBusy(d.item_id)
    try { await post(`/governance/stale-docs/${d.item_id}/${what}`); toast.ok(keep ? 'Đã giữ tài liệu' : 'Đã lưu trữ tài liệu'); void reload() } catch (e) { toast.error(e instanceof ApiError ? e.message : 'Chưa làm được, thử lại sau') } finally { setBusy(null) }
  }
  const docs = [...(data?.documents || [])].sort((a, b) => (a.item_id === focus ? -1 : b.item_id === focus ? 1 : 0))
  const now = Date.now()
  const late = docs.filter((d) => d.due_at && new Date(d.due_at).getTime() < now).length
  const nextDue = docs.map((d) => d.due_at).filter(Boolean).sort()[0] || null
  const st = ov.data?.settings
  const rule = st ? `Mỗi tuần hệ thống rà một lần: tài liệu ${st.days} ngày không ai dùng sẽ được hỏi chủ, chủ có ${st.reply_days} ngày chọn Giữ hoặc Lưu trữ.` : 'Hệ thống rà mỗi tuần một lần: tài liệu lâu không ai dùng sẽ được hỏi chủ, chủ chọn Giữ hoặc Lưu trữ.'
  const emptyStats = ov.data ? [{ value: ov.data.archived.length, label: 'đã lưu trữ' }, { value: ov.data.asked.length, label: 'đang chờ chủ trả lời (cả công ty)' }, { value: ov.data.suggested.length, label: 'đề xuất lưu trữ' }] : undefined
  return (
    <div className={clsx('flex flex-col gap-3', adm && 'adm-w-table')}>
      <PageHeader title="Còn cần tài liệu này không?" subtitle="Những tài liệu bạn phụ trách mà lâu rồi chưa ai xem" />
      {adm && !loading && <AdmKpiRow items={[
        { label: 'Chờ bạn trả lời', value: docs.length, tone: docs.length > 0 ? 'warn' : undefined, sub: docs.length ? 'Giữ hoặc Lưu trữ' : 'không tồn' },
        { label: 'Quá hạn trả lời', value: late, tone: late > 0 ? 'bad' : undefined, sub: late > 0 ? 'cần xử lý sớm' : 'đúng hạn' },
        { label: 'Hạn gần nhất', value: nextDue ? dt(nextDue, false) : '-', sub: nextDue ? undefined : 'không có hạn' },
        ...(ov.data ? [{ label: 'Đã lưu trữ', value: ov.data.archived.length, sub: 'cả công ty, khôi phục được' }] : []),
      ]} />}
      <ErrorBox error={error} onRetry={reload} />
      {loading && !data && <Loading />}
      {data && docs.length === 0 && (adm
        ? <AdmEmpty icon={<FileCheck2 />} title="Không có tài liệu nào cần bạn trả lời" hint={rule} stats={emptyStats} />
        : <Empty text="Không có tài liệu nào cần bạn trả lời" />)}
      {docs.length > 0 && <div className="tbl-wrap ls-table"><table className="tbl"><thead><tr><th>Tài liệu</th><th>Lần cuối có người dùng</th><th>Hạn trả lời</th><th /></tr></thead><tbody>
        {docs.map((d) => {
          const over = !!d.due_at && new Date(d.due_at).getTime() < now
          return (
            <tr key={d.id} className={d.item_id === focus ? 'rv-on' : undefined}>
              <td className="ls-title-cell" style={{ width: '46%' }}><Link to={`/items/${d.item_id}`} className="ls-title">{d.title}</Link></td>
              <td className="whitespace-nowrap">{d.last_used_at ? dt(d.last_used_at) : 'Chưa có ai dùng'}</td>
              <td className="whitespace-nowrap">{d.due_at ? <span className={clsx('p1-due', over && 'bad')}>{over ? 'Quá hạn · ' : ''}{dt(d.due_at, false)}</span> : <span className="text-muted">Không có hạn</span>}</td>
              <td><div className="p1-act">
                <button type="button" className="btn outline sm" disabled={busy === d.item_id} onClick={() => void act(d, 'keep')}><Undo2 size={14} aria-hidden />Giữ</button>
                <button type="button" className="btn sm" disabled={busy === d.item_id} onClick={() => void act(d, 'archive')}><Archive size={14} aria-hidden />Lưu trữ</button></div></td>
            </tr>)
        })}
      </tbody></table></div>}
      <ul className="ls-cards m-0 p-0 list-none">
        {docs.map((d) => (
          <li key={d.id} className={clsx('card !p-4 flex flex-col gap-3', d.item_id === focus && 'ring-2 ring-[color:var(--ac,#1F5130)]')}>
            <div className="min-w-0">
              <Link to={`/items/${d.item_id}`} className="font-semibold break-words">{d.title}</Link>
              <p className="m-0 mt-1 text-sm text-muted">{d.last_used_at ? `Lần cuối có người dùng: ${dt(d.last_used_at)}.` : 'Chưa có ai dùng.'}{d.due_at ? ` Xin trả lời trước ${dt(d.due_at)}.` : ''}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn outline min-h-[44px]" disabled={busy === d.item_id} onClick={() => void act(d, 'keep')}><Undo2 size={16} aria-hidden />Giữ</button>
              <button type="button" className="btn min-h-[44px]" disabled={busy === d.item_id} onClick={() => void act(d, 'archive')}><Archive size={16} aria-hidden />Lưu trữ</button>
            </div>
          </li>))}
      </ul>
    </div>)
}
