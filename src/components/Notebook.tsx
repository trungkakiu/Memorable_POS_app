import { useState } from 'react'
import clsx from 'clsx'
import { BookHeart, EyeOff, Loader2, Lock, Pencil, Sparkles, Trash2 } from 'lucide-react'
import { ApiError, del, put, useGet } from '../lib/api'
import { dt } from '../lib/format'
import { confirmDialog, toast } from '../store/ui'
import { Modal } from './ui'

export interface NotebookPage {
  key: 'about' | 'style' | 'following' | 'feelings'; title: string; hint: string; max_chars: number; auto_fades: boolean
  content: string; empty: boolean; version: number; updated_by: 'agent' | 'user' | null; updated_at: string | null; expires_at: string | null
}
interface NotebookData { agent_write: boolean; system_enabled: boolean; pages: NotebookPage[] }

const EMPTY_HELP: Record<NotebookPage['key'], string> = {
  about: 'Chưa có gì. Khi bạn kể về công việc của mình, trợ lý sẽ ghi vào đây.',
  style: 'Chưa có gì. Hãy nói trợ lý biết bạn thích trả lời ngắn hay dài, có bảng hay không.',
  following: 'Chưa có việc nào đang theo dõi.',
  feelings: 'Chưa có gì. Trợ lý chỉ ghi khi bạn tự nói mình đang gấp hay áp lực.',
}
const errMsg = (e: unknown) => (e instanceof ApiError ? (e.status === 422 ? 'Nội dung rỗng hoặc có thông tin bí mật (mật khẩu, khóa) nên không ghi được.' : e.full) : String(e))
const lines = (t: string) => t.split('\n').map((l) => l.replace(/^\s*-\s*/, '').trim()).filter(Boolean)
const day = (iso: string | null) => (iso ? dt(iso, false) : '')

function EditPage({ page, plain, onClose, onSaved }: { page: NotebookPage; plain: boolean; onClose: () => void; onSaved: () => void }) {
  const [text, setText] = useState(page.content.split('\n').map((l) => l.replace(/^- /, '')).join('\n'))
  const [busy, setBusy] = useState(false)
  async function save() {
    setBusy(true)
    try { await put(`/agents/notebook/pages/${page.key}`, { content: text.trim() }); toast.ok('Đã lưu trang sổ tay'); onSaved(); onClose() }
    catch (e) { toast.error(errMsg(e)) } finally { setBusy(false) }
  }
  return (
    <Modal title={`Sửa: ${page.title}`} size="md" onClose={onClose}
      footer={<><button className={plain ? 'rd-btn secondary' : 'btn outline'} onClick={onClose}>Hủy</button><button className={plain ? 'rd-btn' : 'btn'} disabled={busy || !text.trim()} onClick={() => void save()}>Lưu</button></>}>
      <div className="flex flex-col gap-3">
        <p className="m-0 text-muted leading-relaxed">{page.hint} Mỗi dòng là một ý ngắn. Trợ lý sẽ không viết ngược lại điều bạn đã sửa.</p>
        <textarea className="textarea nb-text" rows={7} value={text} maxLength={1200} onChange={(e) => setText(e.target.value)} aria-label={page.title} />
        <span className="text-xs text-muted">Tối đa khoảng {page.max_chars} ký tự; phần dài hơn sẽ được cắt bớt. Đừng ghi mật khẩu hay số điện thoại.</span>
      </div>
    </Modal>)
}

/** Sổ tay đồng cảm của chính người dùng: xem, sửa, xóa từng trang, bật tắt việc cho trợ lý ghi. plain: giao diện người đọc. */
export function NotebookPanel({ plain }: { plain?: boolean }) {
  const { data, loading, error, reload } = useGet<NotebookData>('/agents/notebook')
  const [edit, setEdit] = useState<NotebookPage | null>(null)
  const [busy, setBusy] = useState(false)
  const btn = plain ? 'rd-btn secondary sm' : 'btn outline sm'

  async function toggle(on: boolean) {
    setBusy(true)
    try { await put('/agents/notebook/settings', { agent_write: on }); toast.ok(on ? 'Trợ lý được ghi sổ tay cho bạn' : 'Trợ lý đã ngừng ghi sổ tay'); reload() }
    catch (e) { toast.error(errMsg(e)) } finally { setBusy(false) }
  }
  async function clearPage(p: NotebookPage) {
    if (!(await confirmDialog('Xóa trang này?', `Trợ lý sẽ không còn biết các điều trong trang “${p.title}”.`, { danger: true, okText: 'Xóa trang' }))) return
    try { await del(`/agents/notebook/pages/${p.key}`); toast.ok('Đã xóa trang'); reload() } catch (e) { toast.error(errMsg(e)) }
  }
  async function clearAll() {
    if (!(await confirmDialog('Xóa toàn bộ sổ tay?', 'Cả bốn trang sẽ bị xóa. Không thể khôi phục.', { danger: true, okText: 'Xóa tất cả' }))) return
    try { await del('/agents/notebook', { confirm: true }); toast.ok('Đã xóa sổ tay'); reload() } catch (e) { toast.error(errMsg(e)) }
  }

  const any = data?.pages.some((p) => !p.empty)
  return (
    <div className="nb flex flex-col gap-5">
      <div className="rd-callout info !py-3 text-[0.92em]">
        <BookHeart size={22} className="shrink-0 mt-0.5" />
        <div>
          <b>Trợ lý ghi gì vào sổ tay, và vì sao?</b>
          <ul className="nb-why">
            <li>Vài dòng ngắn về công việc của bạn, cách bạn thích được trả lời, việc đang dang dở và áp lực gần đây, để lần sau trợ lý trả lời đúng ý và thông cảm hơn.</li>
            <li>Chỉ ghi điều bạn tự nói trong lúc trò chuyện. Không ghi mật khẩu, số điện thoại, email, chuyện sức khỏe hay đời tư, và không nhận xét về con người bạn.</li>
            <li>Trang “Cảm nhận gần đây” tự mờ đi sau 14 ngày.</li>
          </ul>
        </div>
      </div>

      {data && (
        <div className="rd-card p-4 nb-switch">
          <div className="min-w-0">
            <b className="block">Cho trợ lý ghi sổ tay</b>
            <span className="text-muted text-[0.9em] leading-relaxed">{data.system_enabled ? (data.agent_write ? 'Đang bật. Trợ lý cập nhật sổ tay sau vài lượt trò chuyện.' : 'Đang tắt. Trợ lý không ghi và không đọc sổ tay của bạn; các trang cũ vẫn còn cho đến khi bạn xóa.') : 'Quản trị viên đã tạm tắt tính năng này cho cả hệ thống.'}</span>
          </div>
          <button type="button" role="switch" aria-checked={data.agent_write} aria-label="Cho trợ lý ghi sổ tay" disabled={busy || !data.system_enabled} className={clsx('ac-switch', data.agent_write && 'on')} onClick={() => void toggle(!data.agent_write)}><span /></button>
        </div>)}

      {error && <div className="rd-callout bad">{error.status === 403 ? 'Vai trò của bạn chưa dùng được tính năng này.' : error.full}</div>}
      {loading && !data && <div className="rd-card p-10 flex justify-center"><Loader2 className="animate-spin text-brand-500" /></div>}

      <div className="nb-grid">
        {data?.pages.map((p) => (
          <section key={p.key} className={clsx('rd-card nb-page', p.empty && 'is-empty')} aria-label={p.title}>
            <header className="nb-head">
              <h3>{p.title}</h3>
              {p.auto_fades && <span className="rd-chip !py-1 !px-2.5 !text-[0.76em]"><Sparkles size={12} />{p.expires_at ? `Mờ dần, hết ${day(p.expires_at)}` : 'Tự mờ sau 14 ngày'}</span>}
            </header>
            {p.empty
              ? <p className="nb-empty">{EMPTY_HELP[p.key]}</p>
              : <ul className="nb-lines">{lines(p.content).map((l, i) => <li key={i}>{l}</li>)}</ul>}
            <div className="nb-meta">{p.empty ? p.hint : `${p.updated_by === 'user' ? 'Bạn viết' : 'Trợ lý ghi'} · ${day(p.updated_at)}`}</div>
            <div className="nb-actions">
              <button className={btn} onClick={() => setEdit(p)}><Pencil size={16} />{p.empty ? 'Tự viết' : 'Sửa'}</button>
              {!p.empty && <button className={btn} onClick={() => void clearPage(p)}><Trash2 size={16} />Xóa trang</button>}
            </div>
          </section>))}
      </div>

      <div className="nb-foot">
        <span className="text-muted text-[0.88em] flex items-center gap-2"><Lock size={15} className="shrink-0" />Chỉ bạn xem được sổ tay này, kể cả quản trị viên cũng không đọc được.</span>
        {any && <button className={btn} onClick={() => void clearAll()}><EyeOff size={16} />Xóa toàn bộ sổ tay</button>}
      </div>
      {edit && <EditPage page={edit} plain={Boolean(plain)} onClose={() => setEdit(null)} onSaved={reload} />}
    </div>)
}
