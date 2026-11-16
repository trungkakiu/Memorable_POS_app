import { useEffect, useState } from 'react'
import { Sparkles } from 'lucide-react'
import { useGet } from '../lib/api'
import type { AiAction } from '../lib/aiActions'
import { AiActionCard } from '../components/AiActionCard'
import { PageHeader, Seg } from '../components/ui'
import { ErrorBox, Loading } from '../components/shared'

type Tab = 'pending' | 'done'

/** Danh sách việc AI đề xuất (dùng ở trang /ai-de-xuat và tab "AI đề xuất" của trang Cần duyệt). */
export function AiActionList({ status, onCount, emptyText }: { status: Tab; onCount?: (n: number) => void; emptyText?: string }) {
  const { data, loading, error, reload } = useGet<AiAction[]>('/ai-actions', { status })
  const rows = data || []
  const [decided, setDecided] = useState<number[]>([]) // đã bấm Đồng ý / Bỏ qua: thẻ ở lại để thấy kết quả, chỉ trừ khỏi số chờ
  const waiting = rows.filter((r) => r.can_approve && !decided.includes(r.id)).length
  useEffect(() => { if (data && onCount) onCount(waiting) }, [data, waiting]) // eslint-disable-line
  return (
    <div className="flex flex-col gap-3">
      <ErrorBox error={error} onRetry={reload} />
      {loading && !data && <Loading />}
      {data && rows.length === 0 && <div className="ls-empty-line">{emptyText || (status === 'pending' ? 'Không có việc nào chờ bạn đồng ý' : 'Chưa có việc nào đã xử lý')}</div>}
      {rows.map((a) => <AiActionCard key={`${a.id}-${a.status}`} a={a} onChanged={(r) => setDecided((d) => [...d, r.id])} />)}
    </div>)
}

/** Trang "Việc AI đề xuất": trợ lý tự làm việc đảo ngược được, việc gửi đi hay công bố chờ bạn đồng ý. */
export default function AiActionsPage() {
  const [tab, setTab] = useState<Tab>('pending')
  return (
    <div className="flex flex-col gap-4 max-w-[860px] w-full">
      <PageHeader title="Việc AI đề xuất" subtitle="Trợ lý chỉ làm sau khi bạn đồng ý. Bản nháp riêng của bạn được soạn ngay." />
      <div className="flex items-center gap-2"><Sparkles size={15} className="text-brand-600" aria-hidden />
        <Seg value={tab} onChange={setTab} options={[{ value: 'pending', label: 'Chờ duyệt' }, { value: 'done', label: 'Đã xử lý' }]} /></div>
      <AiActionList key={tab} status={tab} />
    </div>)
}
