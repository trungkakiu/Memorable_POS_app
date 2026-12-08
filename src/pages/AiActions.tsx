import { useEffect, useState, type ReactNode } from 'react'
import { Sparkles } from 'lucide-react'
import clsx from 'clsx'
import { useGet } from '../lib/api'
import type { AiAction } from '../lib/aiActions'
import { AiActionCard } from '../components/AiActionCard'
import { PageHeader, Seg } from '../components/ui'
import { ErrorBox, Loading } from '../components/shared'
import AdmEmpty from '../components/admin/AdmEmpty'
import AdmKpiRow from '../components/admin/AdmKpiRow'
import { useAuth } from '../store/auth'
import { isAdmRole } from '../lib/admSkin'

type Tab = 'pending' | 'done'

/** Danh sách việc AI đề xuất (dùng ở trang /ai-de-xuat và tab "AI đề xuất" của trang Cần duyệt). */
export function AiActionList({ status, onCount, emptyText, empty }: { status: Tab; onCount?: (n: number) => void; emptyText?: string; /** Trạng thái rỗng riêng (trang quản trị dùng AdmEmpty) */ empty?: ReactNode }) {
  const { data, loading, error, reload } = useGet<AiAction[]>('/ai-actions', { status })
  const rows = data || []
  const [decided, setDecided] = useState<number[]>([]) // đã bấm Đồng ý / Bỏ qua: thẻ ở lại để thấy kết quả, chỉ trừ khỏi số chờ
  const waiting = rows.filter((r) => r.can_approve && !decided.includes(r.id)).length
  useEffect(() => { if (data && onCount) onCount(waiting) }, [data, waiting]) // eslint-disable-line
  return (
    <div className="flex flex-col gap-3">
      <ErrorBox error={error} onRetry={reload} />
      {loading && !data && <Loading />}
      {data && rows.length === 0 && (empty || <div className="ls-empty-line">{emptyText || (status === 'pending' ? 'Không có việc nào chờ bạn đồng ý' : 'Chưa có việc nào đã xử lý')}</div>)}
      {rows.map((a) => <AiActionCard key={`${a.id}-${a.status}`} a={a} onChanged={(r) => setDecided((d) => [...d, r.id])} />)}
    </div>)
}

/** Trang "Việc AI đề xuất": trợ lý tự làm việc đảo ngược được, việc gửi đi hay công bố chờ bạn đồng ý. */
export default function AiActionsPage() {
  const [tab, setTab] = useState<Tab>('pending')
  const adm = isAdmRole(useAuth((s) => s.user?.role))
  const pend = useGet<AiAction[]>('/ai-actions', { status: 'pending' })
  const done = useGet<AiAction[]>('/ai-actions', { status: 'done' })
  const doneRows = done.data || []
  const nDone = doneRows.filter((r) => r.status === 'done').length
  const empty = !adm ? undefined : tab === 'pending'
    ? <AdmEmpty icon={<Sparkles />} title="Không có việc nào chờ bạn đồng ý"
      hint="Trợ lý chỉ gửi đi, giao việc hay gắn thẻ sau khi bạn bấm Đồng ý; bản nháp riêng thì được soạn ngay."
      stats={[{ value: nDone, label: 'việc đã xong' }]}
      action={{ label: 'Nhờ trợ lý làm việc', to: '/ai' }} />
    : <AdmEmpty icon={<Sparkles />} title="Chưa có việc nào đã xử lý" hint="Việc bạn đã đồng ý hoặc bỏ qua sẽ xuất hiện ở đây để xem lại." />
  return (
    <div className={clsx('flex flex-col gap-4 w-full', adm ? 'adm-w-read' : 'max-w-[860px]')}>
      <PageHeader title="Việc AI đề xuất" subtitle="Trợ lý chỉ làm sau khi bạn đồng ý. Bản nháp riêng của bạn được soạn ngay." />
      {adm && (pend.data || done.data) && <AdmKpiRow items={[
        { label: 'Chờ bạn đồng ý', value: (pend.data || []).filter((r) => r.can_approve).length, tone: (pend.data || []).some((r) => r.can_approve) ? 'warn' : undefined, onClick: () => setTab('pending'), active: tab === 'pending' },
        { label: 'Đã xong', value: nDone, onClick: () => setTab('done') },
        { label: 'Đã bỏ qua', value: doneRows.filter((r) => r.status === 'rejected').length, onClick: () => setTab('done') },
        { label: 'Lỗi hoặc hết hạn', value: doneRows.filter((r) => r.status === 'failed' || r.status === 'expired').length, tone: doneRows.some((r) => r.status === 'failed') ? 'bad' : undefined, onClick: () => setTab('done') },
      ]} />}
      <Seg value={tab} onChange={setTab} options={[{ value: 'pending', label: 'Chờ duyệt' }, { value: 'done', label: 'Đã xử lý' }]} />
      <AiActionList key={tab} status={tab} empty={empty} />
    </div>)
}
