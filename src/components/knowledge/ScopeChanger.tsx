import { useState } from 'react'
import { patch } from '../../lib/api'
import { can } from '../../lib/permissions'
import { useAuth } from '../../store/auth'
import { Modal } from '../ui'
import { useBusy } from '../shared'
import { SCOPES, SCOPE_LABEL, isScope, type Scope } from './scope'

/** Kho tổng của một tài liệu: ai cũng xem; kiểm duyệt viên và quản trị đổi được (lan xuống đoạn và module của tài liệu). */
export function ScopeChanger({ itemId, scope, onDone }: { itemId: number; scope: string | null | undefined; onDone?: () => void }) {
  const role = useAuth((s) => s.user?.role)
  const canChange = can(role, 'moderate')
  const [open, setOpen] = useState(false)
  const [next, setNext] = useState<Scope>(isScope(scope) ? scope : 'document')
  const { busy, run } = useBusy()
  const label = isScope(scope) ? SCOPE_LABEL[scope] : 'Chưa phân'
  async function save() {
    const r = await run(() => patch(`/knowledge-modules/items/${itemId}/scope`, { scope: next }), `Đã chuyển sang ${SCOPE_LABEL[next]}`)
    if (r) { setOpen(false); onDone?.() }
  }
  return (
    <span className="inline-flex items-center gap-2 flex-wrap">
      <span>{label}</span>
      {canChange && <button type="button" className="text-brand-fg-strong font-semibold text-xs underline min-h-[44px] -my-3 px-1" onClick={() => { setNext(isScope(scope) ? scope : 'document'); setOpen(true) }}>Đổi</button>}
      {open && (
        <Modal title="Đổi kho tổng của tài liệu" size="sm" onClose={() => setOpen(false)}
          footer={<><button className="btn outline" onClick={() => setOpen(false)}>Hủy</button><button className="btn" disabled={busy || next === scope} onClick={() => void save()}>Xác nhận đổi</button></>}>
          <div className="grid gap-3 text-sm font-normal">
            <select className="select" aria-label="Kho tổng" value={next} onChange={(e) => setNext(e.target.value as Scope)}>{SCOPES.map((s) => <option key={s} value={s}>{SCOPE_LABEL[s]}</option>)}</select>
            <p className="m-0 text-muted">Các đoạn và module của tài liệu này sẽ chuyển sang kho tổng mới, nên câu hỏi về {SCOPE_LABEL[next].toLowerCase()} sẽ tìm thấy tài liệu này. Quyền xem không đổi.</p>
          </div>
        </Modal>)}
    </span>)
}
