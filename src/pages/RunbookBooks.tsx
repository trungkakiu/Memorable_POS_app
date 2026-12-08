// Sổ tay xử lý lỗi (đọc): danh sách sổ tay → mục lục chương → hướng dẫn. Ô tra nhanh theo triệu chứng, mã lỗi, máy.
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import clsx from 'clsx'
import { ArrowLeft, BookMarked, BookOpenCheck, Loader2, Pencil, Play, Plus, Search, Trash2 } from 'lucide-react'
import { ApiError, del, get, post, put } from '../lib/api'
import { RBRow, RBook, flatBooks, sevLabel, sevTone, todayVi, useBookTree } from '../lib/runbookBooks'
import { can } from '../lib/permissions'
import { Pill } from '../components/ui'
import { ErrorBox, Loading } from '../components/shared'
import { useAuth } from '../store/auth'
import { confirmDialog, promptDialog, toast } from '../store/ui'

export default function RunbookBooks() {
  const nav = useNavigate()
  const role = useAuth((s) => s.user?.role)
  const [sp, setSp] = useSearchParams()
  const sel = Number(sp.get('sach')) || null
  const [q, setQ] = useState(sp.get('q') || '')
  const [chap, setChap] = useState<number | null>(null)
  const { books, error, reload } = useBookTree()
  const [rows, setRows] = useState<RBRow[] | null>(null)
  const [err, setErr] = useState('')
  const canAdd = can(role, 'upload')
  const all = useMemo(() => flatBooks(books), [books])
  const cur = all.find((b) => b.id === sel) || null
  const book = cur?.parent_id ? all.find((b) => b.id === cur.parent_id) || cur : cur

  useEffect(() => {
    // Có chương được chọn thì mở thẳng sổ tay chứa nó
    if (cur?.parent_id) setChap(cur.id)
  }, [cur?.id]) // eslint-disable-line
  useEffect(() => {
    setRows(null)
    const h = setTimeout(() => {
      get<{ runbooks: RBRow[] }>('/runbook-books/runbooks', { book_id: book?.id, q: q.trim() || undefined })
        .then((r) => { setRows(r.runbooks); setErr('') }).catch((e) => setErr(e instanceof ApiError ? e.full : String(e)))
    }, q ? 300 : 0)
    return () => clearTimeout(h)
  }, [book?.id, q])

  const open = (id: number | null) => { const n = new URLSearchParams(sp); if (id) n.set('sach', String(id)); else n.delete('sach'); setSp(n, { replace: false }); setChap(null) }
  async function newChild(parent: number | null) {
    const name = await promptDialog({ title: parent ? 'Tạo chương mới' : 'Tạo sổ tay mới', label: parent ? 'Tên chương' : 'Tên sổ tay', placeholder: parent ? 'Ví dụ: Điện và tủ điều khiển' : 'Ví dụ: Sổ tay xử lý lỗi máy sấy', okText: 'Tạo', minLength: 2 })
    if (!name) return
    try { const r = await post<RBook>('/runbook-books', { title: name.trim(), parent_id: parent || undefined }); await reload(); toast.ok('Đã tạo'); if (!parent) open(r.id) } catch (e) { toast.error(e instanceof ApiError ? e.full : e) }
  }
  async function rename(b: RBook) {
    const name = await promptDialog({ title: 'Đổi tên', label: 'Tên mới', defaultValue: b.title, okText: 'Lưu', minLength: 2 })
    if (!name || name === b.title) return
    try { await put(`/runbook-books/${b.id}`, { title: name.trim() }); await reload(); toast.ok('Đã đổi tên') } catch (e) { toast.error(e instanceof ApiError ? e.full : e) }
  }
  async function remove(b: RBook) {
    if (!(await confirmDialog('Xóa mục này?', `"${b.title}" chỉ xóa được khi không còn chương hay hướng dẫn nào bên trong.`, { danger: true, okText: 'Xóa' }))) return
    try { await del(`/runbook-books/${b.id}`); await reload(); toast.ok('Đã xóa'); if (b.id === book?.id) open(null); else setChap(null) } catch (e) { toast.error(e instanceof ApiError ? e.full : e) }
  }

  if (error) return <ErrorBox error={error} />
  if (!books) return <Loading />
  const chapters = book?.chapters || []
  const shown = (rows || []).filter((r) => !chap || r.book_id === chap)
  const groups: { title: string; list: RBRow[] }[] = []
  if (book && !chap && !q.trim()) {
    const direct = shown.filter((r) => r.book_id === book.id)
    if (direct.length) groups.push({ title: '', list: direct })
    for (const c of chapters) { const l = shown.filter((r) => r.book_id === c.id); if (l.length) groups.push({ title: c.title, list: l }) }
  } else groups.push({ title: '', list: shown })

  return (
    <div className="rbk-bk">
      <header className="rbk-bk-head">
        <div style={{ flex: '1 1 240px' }}>
          {book && <button type="button" className="btn ghost sm" onClick={() => open(null)} style={{ marginLeft: -10 }}><ArrowLeft size={16} aria-hidden />Tất cả sổ tay</button>}
          <h1>{book ? book.title : 'Sổ tay xử lý lỗi'}</h1>
          {book?.description && <p>{book.description}</p>}
        </div>
        <div className="rbk-row">
          {canAdd && <button type="button" className="btn sm" onClick={() => nav(`/items/new?type=runbook${(chap || book?.id) ? `&book=${chap || book?.id}` : ''}`)}><Plus size={18} aria-hidden />Hướng dẫn mới</button>}
          {canAdd && !book && <button type="button" className="btn outline sm" onClick={() => void newChild(null)}><BookMarked size={18} aria-hidden />Sổ tay mới</button>}
          {canAdd && book && !book.is_default && <button type="button" className="btn outline sm" onClick={() => void newChild(book.id)}><Plus size={18} aria-hidden />Chương mới</button>}
          {book?.can_manage && <button type="button" className="btn outline sm" onClick={() => void rename(book)}><Pencil size={18} aria-hidden />Đổi tên</button>}
          {book?.can_manage && <button type="button" className="btn outline sm" onClick={() => void remove(book)}><Trash2 size={18} aria-hidden />Xóa</button>}
        </div>
      </header>

      <label className="rbk-search"><Search size={18} aria-hidden /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={book ? `Tìm trong "${book.title}"` : 'Tìm: đèn đỏ, E04, kẹt giấy…'} aria-label="Tra hướng dẫn" /></label>

      {!book && !q.trim() && (
        books.length === 0 ? <div className="rbk-empty">Chưa có sổ tay nào.</div> :
          <div className="rbk-books">
            {books.map((b) => (
              <button key={b.id} type="button" className="rbk-bcard" onClick={() => open(b.id)}>
                <b><BookMarked size={18} aria-hidden />{b.title}</b>
                <span>{b.runbook_count} hướng dẫn</span>
              </button>))}
          </div>)}

      {book && chapters.length > 0 && (
        <nav className="rbk-toc" aria-label="Mục lục các chương">
          <button type="button" className={clsx(!chap && 'on')} onClick={() => setChap(null)}><span>Tất cả</span><small>{book.runbook_count}</small></button>
          {chapters.map((c) => <button key={c.id} type="button" className={clsx(chap === c.id && 'on')} onClick={() => setChap(c.id)}><span>{c.title}</span><small>{c.runbook_count}</small></button>)}
        </nav>)}
      {chap && (() => { const c = chapters.find((x) => x.id === chap); return c?.can_manage ? <div className="rbk-row"><button type="button" className="btn outline sm" onClick={() => void rename(c)}><Pencil size={16} aria-hidden />Đổi tên chương</button><button type="button" className="btn outline sm" onClick={() => void remove(c)}><Trash2 size={16} aria-hidden />Xóa chương</button></div> : null })()}

      {(book || q.trim()) && (
        <>
          {err && <div className="rbk-empty" role="alert">{err}</div>}
          {!rows && !err && <div className="rbk-empty"><Loader2 size={22} className="animate-spin" aria-hidden /> Đang tải…</div>}
          {rows && shown.length === 0 && <div className="rbk-empty">{q.trim() ? 'Không thấy hướng dẫn nào khớp. Thử từ khác.' : 'Chưa có hướng dẫn nào ở đây.'}{canAdd && !q.trim() && <><br /><button type="button" className="btn" style={{ marginTop: 10 }} onClick={() => nav(`/items/new?type=runbook${(chap || book?.id) ? `&book=${chap || book?.id}` : ''}`)}><Plus size={18} aria-hidden />Thêm hướng dẫn đầu tiên</button></>}</div>}
          {groups.map((g, gi) => (
            <section key={gi} className="rbk-list">
              {g.title && <h2 className="rbk-chead"><BookOpenCheck size={18} aria-hidden />{g.title}</h2>}
              {g.list.map((r) => (
                <div key={r.id} className="rbk-rb">
                  <button type="button" className="main" onClick={() => nav(`/items/${r.id}`)}>
                    <b>{r.title}</b>
                    <small>
                      {r.severity_level && <Pill sm tone={sevTone(r.severity_level)}>{sevLabel(r.severity_level)}</Pill>}
                      {(q.trim() || !book) && r.book && <span>{r.book}{r.chapter ? ` › ${r.chapter}` : ''}</span>}
                      <span>{r.steps} bước{r.dangerous_steps ? `, ${r.dangerous_steps} nguy hiểm` : ''}</span>
                      <span>{r.last_verified_at ? `Kiểm chứng ${todayVi(r.last_verified_at)}` : ''}</span>
                    </small>
                  </button>
                  {can(role, 'run') && r.steps > 0 && <button type="button" className="btn sm" onClick={() => nav(`/items/${r.id}?run=1`)}><Play size={16} aria-hidden />Làm theo</button>}
                </div>))}
            </section>))}
        </>)}
    </div>)
}
