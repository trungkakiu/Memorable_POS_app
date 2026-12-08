// Thanh địa chỉ: các phần đường dẫn bấm và thả vào được; bấm vùng trống thì thành ô nhập đường dẫn.
import { DragEvent, useEffect, useRef, useState } from 'react'
import clsx from 'clsx'
import { ChevronRight } from 'lucide-react'
import type { DropTarget } from './useDragDrop'
import type { Loc, Target } from './types'

export interface Crumb { name: string; loc: Loc }
interface Props {
  trail: Crumb[]; dropOn: string | null; editSignal: number
  onGo: (l: Loc) => void
  /** Trả về true nếu đi được, false thì giữ nguyên ô nhập để người dùng sửa. */
  onSubmit: (text: string) => Promise<boolean>
  onDone: () => void
  dropProps: (t: DropTarget) => { onDragOver: (e: DragEvent) => void; onDragLeave: (e: DragEvent) => void; onDrop: (e: DragEvent) => void }
  /** Điện thoại: chỉ hiện "… / thư mục cha / thư mục hiện tại", phần còn lại cuộn ngang trong dải. */
  compact?: boolean
}

const targetOfLoc = (l: Loc): Target | null => (l.spaceId === null ? null : { spaceId: l.spaceId, folderId: l.folderId })

export default function AddressBar({ trail, dropOn, editSignal, onGo, onSubmit, onDone, dropProps, compact = false }: Props) {
  const [editing, setEditing] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const cancel = () => { setEditing(false); onDone() }

  useEffect(() => { if (editSignal) setEditing(true) }, [editSignal])
  // Đường dẫn dài: luôn thấy phần cuối, giống Windows
  useEffect(() => { const b = box.current; if (b) b.scrollLeft = b.scrollWidth }, [trail, editing])

  if (editing) {
    return (
      <div className="dv-addr editing">
        <input autoFocus aria-label="Đường dẫn" defaultValue={trail.map((t) => t.name).join(' / ')} onFocus={(e) => e.target.select()}
          onBlur={() => setEditing(false)}
          onKeyDown={async (e) => {
            if (e.key === 'Escape') { e.preventDefault(); cancel() }
            if (e.key === 'Enter') {
              e.preventDefault()
              if (await onSubmit(e.currentTarget.value)) cancel()
            }
          }} />
      </div>)
  }
  const cut = compact && trail.length > 2 ? trail.length - 2 : 0 // số phần đầu được gộp vào "…"
  return (
    <div className={clsx('dv-addr', compact && 'compact')} ref={box} onClick={(e) => { if (e.target === e.currentTarget || (e.target as HTMLElement).classList.contains('dv-addr-fill')) setEditing(true) }}>
      {cut > 0 && (
        <span className="dv-crumb">
          <button title={trail.slice(0, cut).map((t) => t.name).join(' / ')} aria-label={`Lên ${trail[cut - 1].name}`} onClick={() => onGo(trail[cut - 1].loc)}>…</button>
        </span>)}
      {trail.map((t, i) => {
        if (i < cut) return null
        const target = targetOfLoc(t.loc)
        const key = `c${i}`
        return (
          <span key={i} className="dv-crumb">
            {(i > 0) && <ChevronRight size={12} />}
            <button className={clsx(dropOn === key && 'drop')} onClick={() => onGo(t.loc)} {...(target ? dropProps({ key, label: t.name, target }) : {})}>{t.name}</button>
          </span>)
      })}
      <span className="dv-addr-fill" />
    </div>)
}
