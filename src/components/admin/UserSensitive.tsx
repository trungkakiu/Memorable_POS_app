// Hai việc nhạy cảm trên trang Người dùng, chỉ Quản trị viên: xuất tài khoản kèm mật khẩu tạm, xóa vĩnh viễn một tài khoản.
// Cả hai bắt nhập lại mật khẩu của chính quản trị. Không lưu và không ghi mật khẩu ở đâu (chỉ giữ trong ô nhập đến khi đóng hộp).
import { useEffect, useState } from 'react'
import { api, downloadPost, get } from '../../lib/api'
import { Field, Modal } from '../ui'
import { useBusy } from '../shared'

export interface PickUser { id: number; name: string; email: string }

const PW_HINT = 'Nhập lại mật khẩu đăng nhập của bạn để xác nhận.'
const btn44 = { minHeight: 44 } as const

function pwField(value: string, set: (v: string) => void) {
  return (
    <Field label="Mật khẩu của bạn *" hint={PW_HINT}>
      <input className="input" type="password" autoComplete="current-password" value={value} onChange={(e) => set(e.target.value)} style={btn44} />
    </Field>)
}

/** Tên các tài khoản, rút gọn khi nhiều. */
const shortNames = (users: PickUser[], max = 5) => users.slice(0, max).map((u) => u.name).join(', ') + (users.length > max ? ` và ${users.length - max} người khác` : '')

export function ExportDialog({ users, onClose, onDone }: { users: PickUser[]; onClose: () => void; onDone: (n: number) => void }) {
  const [password, setPassword] = useState('')
  const { busy, run } = useBusy()
  async function go() {
    const r = await run(() => downloadPost('/admin/users/export-credentials', { user_ids: users.map((u) => u.id), password }))
    setPassword('')
    if (r && (r as { ok?: boolean }).ok) { onDone(users.length); onClose() }
  }
  return (
    <Modal title="Xuất tài khoản" size="sm" onClose={onClose} footer={<>
      <button className="btn outline" style={btn44} disabled={busy} onClick={onClose}>Hủy</button>
      <button className="btn danger" style={btn44} disabled={busy || !password} onClick={() => void go()}>{busy ? 'Đang xuất…' : 'Xuất'}</button></>}>
      <div className="grid gap-4">
        <p className="m-0">Đặt lại mật khẩu cho <b>{users.length}</b> tài khoản. Mật khẩu cũ của họ sẽ không dùng được nữa. Họ phải đổi mật khẩu khi đăng nhập lần đầu.</p>
        <p className="m-0 text-sm text-muted" data-testid="export-names">{shortNames(users)}</p>
        {pwField(password, setPassword)}
      </div>
    </Modal>)
}

interface Preview { transfer: Record<string, number>; deleted: Record<string, number> }

export function PurgeDialog({ user, me, others, onClose, onDone }: { user: PickUser; me: PickUser; others: PickUser[]; onClose: () => void; onDone: () => void }) {
  const [password, setPassword] = useState('')
  const [email, setEmail] = useState('')
  const [to, setTo] = useState<number>(me.id)
  const [pv, setPv] = useState<Preview | null>(null)
  const { busy, run } = useBusy()
  useEffect(() => { get<Preview>(`/admin/users/${user.id}/purge-preview`).then(setPv).catch(() => undefined) }, [user.id])
  const matched = email.trim().toLowerCase() === user.email.toLowerCase()
  const t = pv?.transfer, d = pv?.deleted
  const moveParts = t ? [[t.items, 'tài liệu'], [t.drafts, 'bản nháp'], [t.questions, 'câu hỏi'], [t.review_tasks, 'việc chờ duyệt'], [t.spaces, 'lĩnh vực'], [t.businesses, 'nghiệp vụ']].filter(([n]) => Number(n) > 0).map(([n, l]) => `${n} ${l}`) : []
  const dropParts = d ? [[d.conversations, 'cuộc chat'], [d.memories, 'ghi nhớ của AI'], [d.notebook_pages, 'trang sổ tay'], [d.notifications, 'thông báo'], [d.private_files, 'tệp riêng']].filter(([n]) => Number(n) > 0).map(([n, l]) => `${n} ${l}`) : []
  async function go() {
    const r = await run(() => api('DELETE', `/admin/users/${user.id}`, { body: { password, confirm_email: email.trim(), transfer_to: to } }), `Đã xóa vĩnh viễn ${user.name}`)
    setPassword('')
    if (r !== undefined) { onDone(); onClose() }
  }
  return (
    <Modal title={`Xóa vĩnh viễn: ${user.name}`} size="sm" onClose={onClose} footer={<>
      <button className="btn outline" style={btn44} disabled={busy} onClick={onClose}>Hủy</button>
      <button className="btn danger" style={btn44} disabled={busy || !matched || !password} onClick={() => void go()}>{busy ? 'Đang xóa…' : 'Xóa vĩnh viễn'}</button></>}>
      <div className="grid gap-4">
        <p className="m-0"><b>Không thể hoàn tác.</b> Tài liệu của người này sẽ chuyển cho:</p>
        <select className="select" style={btn44} aria-label="Người nhận tài liệu" value={to} onChange={(e) => setTo(Number(e.target.value))}>
          <option value={me.id}>Bạn ({me.name})</option>
          {others.filter((o) => o.id !== user.id && o.id !== me.id).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
        {pv && <p className="m-0 text-sm" data-testid="purge-counts">
          {moveParts.length ? <>Sẽ chuyển: {moveParts.join(', ')}.</> : <>Không có tài liệu nào cần chuyển.</>}
          {dropParts.length > 0 && <> Sẽ xóa: {dropParts.join(', ')}.</>}</p>}
        <Field label="Gõ lại email của tài khoản *"><input className="input" style={btn44} value={email} onChange={(e) => setEmail(e.target.value)} placeholder={user.email} autoComplete="off" />
          {email && !matched && <span className="text-xs text-red-600 font-semibold">Email chưa khớp</span>}</Field>
        {pwField(password, setPassword)}
      </div>
    </Modal>)
}
