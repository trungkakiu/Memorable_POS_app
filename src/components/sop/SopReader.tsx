// Quy trình trong giao diện Văn phòng / Sản xuất: bốn chế độ xem + "Làm theo" (mở thẳng khi vào từ Cách làm việc).
import { useState } from 'react'
import clsx from 'clsx'
import { Play } from 'lucide-react'
import { loadView, saveView } from '../../lib/viewState'
import SopRunner from './SopRunner'
import SopView, { SOP_TABS } from './SopView'
import type { SopTab } from './SopView'
import { sopFromApi } from './sopModel'
import { friendlyName } from '../../lib/friendlyName'

const remembered = (field: boolean): SopTab => {
  const t = loadView<SopTab>('sopTab')
  return t && SOP_TABS.some((x) => x.v === t) ? t : field ? 'sop-steps' : 'sop-overview'
}

export default function SopReader({ item, field, autoRun, startAt, openFlow }: {
  item: { id: number; title: string; detail?: Record<string, unknown> | null; version?: { number: number } | null; effective_date?: string; owner?: { name: string } | null; is_official?: boolean; require_ack?: boolean }
  field?: boolean; autoRun?: boolean; startAt?: number; openFlow?: boolean
}) {
  const detail = sopFromApi(item.detail)
  const [tab, setTab] = useState<SopTab>(() => (openFlow ? 'sop-flow' : remembered(!!field)))
  const [run, setRun] = useState(!!autoRun)
  const pick = (t: SopTab) => { setTab(t); saveView('sopTab', t) }
  if (!detail.steps.length) return <div className="rd-callout info">Quy trình này chưa có các bước.</div>
  return (
    <section className="flex flex-col gap-4">
      {field && <button className="fd-btn primary lg" onClick={() => setRun(true)}><Play size={26} />Làm theo từng bước</button>}
      <div className="page-tabs" role="tablist" aria-label="Cách xem quy trình">
        {SOP_TABS.map((t) => <button key={t.v} role="tab" aria-selected={tab === t.v} className={clsx(tab === t.v && 'on')} onClick={() => pick(t.v)}>{t.l}</button>)}
      </div>
      <SopView tab={tab} detail={detail} onTab={pick}
        meta={{ title: item.title, version: item.version?.number, effective: item.effective_date, owner: friendlyName(item.owner?.name), official: item.is_official, requireAck: item.require_ack }} />
      {run && <SopRunner detail={detail} title={item.title} startAt={startAt} onClose={() => setRun(false)} />}
    </section>)
}
