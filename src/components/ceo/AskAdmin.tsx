// Nút "Nhờ admin xử lý": gửi thông báo tới các Admin kèm nội dung và liên kết. Cùng một điểm chỉ nhờ một lần trong 24 giờ;
// đã nhờ thì nút đổi thành "Đã nhờ admin" kèm giờ. Dùng ở trang Điểm cần chú ý và khối Việc cần quyết.
import { useEffect, useState } from 'react'
import { BellRing, Check } from 'lucide-react'
import type { MoreItem } from '../ui'
import { ApiError, post } from '../../lib/api'
import { dt } from '../../lib/format'
import { toast } from '../../store/ui'
import { Spin } from '../shared'

export interface AskItem { key: string; title: string; detail?: string; to: string }
const clip = (s: string) => s.slice(0, 120)

export function useAskAdmin(keys: string[]) {
  const [sent, setSent] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState<string | null>(null)
  const sig = keys.map(clip).join('\n')
  useEffect(() => {
    if (!sig) return
    let off = false
    post<Record<string, string>>('/executive/ask-admin/status', { keys: sig.split('\n') }).then((r) => { if (!off) setSent(r) }).catch(() => undefined)
    return () => { off = true }
  }, [sig])
  const ask = async (it: AskItem) => {
    const key = clip(it.key)
    setBusy(key)
    try {
      const r = await post<{ requested: boolean; already: boolean; requested_at: string }>('/executive/ask-admin', { key, title: it.title.slice(0, 255), detail: it.detail?.slice(0, 600), to: it.to })
      setSent((s) => ({ ...s, [key]: r.requested_at }))
      toast.ok(r.already ? 'Đã nhờ admin trước đó, không gửi lại.' : 'Đã nhờ admin xử lý.')
    } catch (e) { toast.error(e instanceof ApiError ? e.full : (e as Error).message) } finally { setBusy(null) }
  }
  return { sent, busy, ask }
}

export function AskAdminButton({ item, ctl, className }: { item: AskItem; ctl: ReturnType<typeof useAskAdmin>; className?: string }) {
  const at = ctl.sent[clip(item.key)]
  if (at) return <span className="inline-flex items-center gap-1 text-sm text-muted min-h-[44px] sm:min-h-0" title={dt(at)}><Check size={15} aria-hidden />Đã nhờ admin lúc {dt(at)}</span>
  const busy = ctl.busy === clip(item.key)
  return <button type="button" className={className ?? 'btn sm outline'} disabled={busy} onClick={() => void ctl.ask(item)}>{busy ? <Spin /> : <BellRing size={14} />}Nhờ admin xử lý</button>
}

/** Mục "Nhờ admin xử lý" cho menu "…" của một dòng: đã nhờ thì mờ đi và ghi giờ. */
export function askAdminItem(ctl: ReturnType<typeof useAskAdmin>, item: AskItem): MoreItem {
  const key = clip(item.key)
  const at = ctl.sent[key]
  return at
    ? { label: `Đã nhờ admin lúc ${dt(at)}`, icon: <Check size={15} aria-hidden />, disabled: true, onClick: () => undefined }
    : { label: 'Nhờ admin xử lý', icon: <BellRing size={15} aria-hidden />, disabled: ctl.busy === key, onClick: () => void ctl.ask(item) }
}
