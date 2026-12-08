// Các thao tác lô (chuyển, sao chép, xóa, đổi tên, khôi phục), kèm hoàn tác và báo kết quả cho người dùng.
import { useCallback, useRef } from 'react'
import { patch, post } from '../../lib/api'
import { toast } from '../../store/ui'
import { DRIVE_CHANGED, friendly } from './common'
import type { CopyResult, ItemEntry, MoveResult, Notice, Rejected, RestoreResult, Target, TrashResult } from './types'
import { keyOf, refOf } from './types'

const MAX_STEPS = 20
const MAX_BATCH = 200

interface Step { label: string; undo: () => Promise<void>; redo: () => Promise<void> }
// Giữ ngoài component để rời trang rồi quay lại vẫn hoàn tác được trong phiên làm việc
const past: Step[] = []
const future: Step[] = []

function record(step: Step) {
  past.push(step)
  if (past.length > MAX_STEPS) past.shift()
  future.length = 0
}

const count = (n: number) => `${n} mục`
// Lý do của máy chủ đã viết cho người dùng nên hiện nguyên văn. Tên dạng #id nghĩa là mục không còn tồn tại, không có tên để nêu.
const rejectLine = (r: Rejected) => {
  const why = r.message || 'Không xử lý được mục này.'
  return /^#\d+$/.test(r.name) ? why : `"${r.name}": ${why}`
}
type Ref = { kind: 'file' | 'folder'; id: number }
const renameApi = (r: Ref, name: string) => (r.kind === 'folder' ? patch(`/drive/folders/${r.id}`, { name }) : patch(`/drive/files/${r.id}`, { title: name }))
const tooMany = (n: number) => {
  if (n <= MAX_BATCH) return false
  toast.warn(`Mỗi lần chỉ xử lý được tối đa ${MAX_BATCH} mục. Hãy chọn ít hơn.`)
  return true
}
const restoreNotes = (r: RestoreResult) => {
  const notes = r.restored.filter((m) => m.renamed).map((m) => `Trùng tên ở nơi khôi phục nên đổi thành "${m.name}".`)
  r.restored.filter((m) => m.needs_review).forEach((m) => notes.push(`"${m.name}" đã về dạng nháp, cần duyệt lại mới dùng được cho Hỏi đáp.`))
  return notes
}

export function useOps({ reload, setNotice }: { reload: () => Promise<void>; setNotice: (n: Notice | null) => void }) {
  const running = useRef(false)

  /** Toast tóm tắt; mục bị từ chối hoặc cần chú ý thì liệt kê đủ ở dải thông báo để kịp đọc. */
  const report = useCallback((okText: string | null, rejected: Rejected[] = [], notes: string[] = [], partial = false) => {
    const lines = [...rejected.map(rejectLine), ...notes]
    setNotice(lines.length ? { tone: rejected.length ? 'bad' : 'warn', lines } : null)
    if (rejected.length) toast.error(`${okText ? `${okText} ` : ''}Không thực hiện được ${count(rejected.length)}. ${rejectLine(rejected[0])}`)
    else if (okText && partial) toast.warn(okText)
    else if (okText) toast.ok(okText)
    window.dispatchEvent(new Event(DRIVE_CHANGED))
  }, [setNotice])

  const move = useCallback(async (items: ItemEntry[], target: Target) => {
    if (!items.length || tooMany(items.length)) return []
    const names = new Map(items.map((e) => [keyOf(e), e.name]))
    const send = (refs: Ref[]) => post<MoveResult>('/drive/move', { items: refs, space_id: target.spaceId, folder_id: target.folderId ?? 0 })
    try {
      const r = await send(items.map(refOf))
      const notes = r.moved.filter((m) => m.renamed).map((m) => `Trùng tên ở nơi đến nên đổi thành "${m.name}".`)
      if (r.skipped.length) notes.push(`${count(r.skipped.length)} đã ở đúng chỗ nên giữ nguyên.`)
      const raisedFiles = r.moved.reduce((n, m) => n + (m.raised_count || 0), 0)
      if (raisedFiles) notes.push(`${raisedFiles} tệp được nâng lên mức Hạn chế theo lĩnh vực mới, nên không còn gửi cho AI.`)
      report(r.moved.length ? `Đã chuyển ${count(r.moved.length)}.` : null, r.rejected, notes)
      if (r.moved.length) {
        let moved = r.moved
        record({
          label: `chuyển ${count(moved.length)}`,
          undo: async () => {
            const groups = new Map<string, MoveResult['moved']>()
            for (const m of moved) { const k = `${m.from.space_id}:${m.from.folder_id ?? 0}`; groups.set(k, [...(groups.get(k) || []), m]) }
            const rejected: Rejected[] = []
            for (const g of groups.values()) {
              const back = await post<MoveResult>('/drive/move', { items: g.map((m) => ({ kind: m.kind, id: m.id })), space_id: g[0].from.space_id, folder_id: g[0].from.folder_id ?? 0 })
              rejected.push(...back.rejected)
              // Lúc chuyển đi bị thêm (2) vì trùng tên: trả lại tên cũ, nếu đã có mục khác giữ tên đó thì để nguyên
              for (const m of back.moved) {
                const was = g.find((x) => x.kind === m.kind && x.id === m.id)
                const original = names.get(`${m.kind}:${m.id}`)
                if (was?.renamed && original && !m.renamed) await renameApi(m, original).catch(() => undefined)
              }
            }
            // Hệ thống không tự hạ mức nhạy cảm: báo rõ thay vì để người dùng tưởng đã trở lại y nguyên
            report(`Đã hoàn tác: chuyển ${count(moved.length)}.`, rejected, raisedFiles ? [`${raisedFiles} tệp vẫn giữ mức Hạn chế. Muốn hạ mức thì sửa trong từng tài liệu.`] : undefined)
          },
          redo: async () => {
            const again = await send(moved.map((m) => ({ kind: m.kind, id: m.id })))
            if (again.moved.length) moved = again.moved
            report(`Đã làm lại: chuyển ${count(again.moved.length)}.`, again.rejected)
          },
        })
      }
      await reload()
      return r.moved.map((m) => `${m.kind}:${m.id}`)
    } catch (e) { toast.error(friendly(e, 'Chưa chuyển được các mục đã chọn. Hãy thử lại sau.')); return [] }
  }, [reload, report])

  const copy = useCallback(async (items: ItemEntry[], target: Target) => {
    if (!items.length || tooMany(items.length)) return []
    try {
      const r = await post<CopyResult>('/drive/copy', { items: items.map(refOf), space_id: target.spaceId, folder_id: target.folderId ?? 0 })
      // `copied` chỉ có mục cấp trên cùng; mục bị từ chối không nằm trong số đã chọn là tệp bên trong một thư mục vẫn được sao chép
      const inner = r.rejected.filter((x) => !items.some((i) => i.kind === x.kind && i.id === x.id)).length
      const copiedText = !r.copied.length ? null
        : inner ? `Đã sao chép một phần: ${count(r.copied.length)}, nhưng ${inner} tệp bên trong không sao chép được.`
          : `Đã sao chép ${count(r.copied.length)}. Bản sao là nháp, cần xác nhận và duyệt như tệp mới tải lên.`
      report(copiedText, r.rejected)
      if (r.copied.length) {
        const copies = r.copied.map((c) => ({ kind: c.kind, id: c.id }))
        record({
          label: `sao chép ${count(copies.length)}`,
          undo: async () => {
            const u = await post<TrashResult>('/drive/trash', { items: copies })
            report(`Đã hoàn tác: bản sao được đưa vào Thùng rác (${count(u.trashed.length)}).`, u.rejected)
          },
          redo: async () => {
            const u = await post<RestoreResult>('/drive/restore', { items: copies })
            report(`Đã làm lại: sao chép ${count(u.restored.length)}.`, u.rejected)
          },
        })
      }
      await reload()
      return r.copied.map((c) => `${c.kind}:${c.id}`)
    } catch (e) { toast.error(friendly(e, 'Chưa sao chép được các mục đã chọn. Hãy thử lại sau.')); return [] }
  }, [reload, report])

  const trash = useCallback(async (items: ItemEntry[]) => {
    if (!items.length || tooMany(items.length)) return false
    try {
      const r = await post<TrashResult>('/drive/trash', { items: items.map(refOf) })
      report(r.trashed.length ? `Đã đưa ${count(r.trashed.length)} vào Thùng rác.` : null, r.rejected)
      if (r.trashed.length) {
        const done = r.trashed.map((t) => ({ kind: t.kind, id: t.id }))
        record({
          label: `xóa ${count(done.length)}`,
          undo: async () => {
            const u = await post<RestoreResult>('/drive/restore', { items: done })
            // Khôi phục chỉ đưa tệp đang dùng về nháp, nên không được nói là đã trở lại như cũ
            const review = u.restored.filter((m) => m.needs_review).length
            report(review
              ? `Đã khôi phục ${count(u.restored.length)}, nhưng ${review} tệp chưa trở lại như trước: tệp đã về nháp, cần duyệt lại mới dùng được cho Hỏi đáp.`
              : `Đã hoàn tác: khôi phục ${count(u.restored.length)}.`, u.rejected, restoreNotes(u), review > 0)
          },
          redo: async () => {
            const u = await post<TrashResult>('/drive/trash', { items: done })
            report(`Đã làm lại: đưa ${count(u.trashed.length)} vào Thùng rác.`, u.rejected)
          },
        })
      }
      await reload()
      return r.trashed.length > 0
    } catch (e) { toast.error(friendly(e, 'Chưa xóa được các mục đã chọn. Hãy thử lại sau.')); return false }
  }, [reload, report])

  const rename = useCallback(async (item: Ref, from: string, to: string) => {
    try {
      await renameApi(item, to)
      setNotice(null)
      record({
        label: 'đổi tên',
        undo: async () => { await renameApi(item, from); report(`Đã hoàn tác: đổi tên về "${from}".`) },
        redo: async () => { await renameApi(item, to); report(`Đã làm lại: đổi tên thành "${to}".`) },
      })
      await reload()
    } catch (e) { toast.error(friendly(e, 'Chưa đổi được tên. Hãy thử tên khác.')) }
  }, [reload, report, setNotice])

  /** Khôi phục từ Thùng rác; tệp từng đang dùng phải được báo rõ là cần duyệt lại. */
  const restore = useCallback(async (items: Ref[]) => {
    if (!items.length || tooMany(items.length)) return false
    try {
      const r = await post<RestoreResult>('/drive/restore', { items })
      const review = r.restored.filter((m) => m.needs_review).length
      const text = !r.restored.length ? null : review ? `Đã khôi phục ${count(r.restored.length)}. Có ${review} tệp cần duyệt lại mới dùng được cho Hỏi đáp.` : `Đã khôi phục ${count(r.restored.length)}.`
      report(text, r.rejected, restoreNotes(r), review > 0)
      await reload()
      return true
    } catch (e) { toast.error(friendly(e, 'Chưa khôi phục được các mục đã chọn. Hãy thử lại sau.')); return false }
  }, [reload, report])

  const walk = useCallback(async (from: Step[], to: Step[], run: 'undo' | 'redo', none: string) => {
    if (running.current) return
    const step = from[from.length - 1]
    if (!step) { toast.info(none); return }
    running.current = true
    try {
      await step[run]()
      from.pop(); to.push(step)
      await reload()
    } catch (e) { toast.error(friendly(e, `Chưa ${run === 'undo' ? 'hoàn tác' : 'làm lại'} được thao tác ${step.label}.`)) } finally { running.current = false }
  }, [reload])
  const undo = useCallback(() => walk(past, future, 'undo', 'Không còn thao tác nào để hoàn tác.'), [walk])
  const redo = useCallback(() => walk(future, past, 'redo', 'Không còn thao tác nào để làm lại.'), [walk])

  return { move, copy, trash, rename, restore, undo, redo }
}
