// Dọn dữ liệu thử (chỉ Admin): liệt kê tài liệu, chỉ đạo, lĩnh vực có dấu hiệu dữ liệu thử rồi lưu trữ hàng loạt.
// Chỉ lưu trữ, không xóa hẳn. Máy chủ kiểm lại từng mục nên dữ liệu thật không bị lưu trữ nhầm.
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import clsx from 'clsx'
import { Archive, CheckCircle2, FlaskConical } from 'lucide-react'
import { ApiError, post, useGet } from '../lib/api'
import { num, STATUS_LABEL } from '../lib/format'
import { confirmDialog, toast } from '../store/ui'
import PageHead from '../components/layout/PageHead'
import { Stat } from '../components/ui'

interface TestItem { id: number; title: string; status: string; space: string | null }
interface TestSpace { id: number; name: string; real_documents: number; only_test: boolean }
interface TestDirective { id: number; title: string }
interface TestData { items: TestItem[]; spaces: TestSpace[]; directives: TestDirective[]; total: number }
type Kind = 'items' | 'spaces' | 'directives'

export default function TestDataCleanup() {
  const { data, loading, error, reload } = useGet<TestData>('/admin-ops/test-data')
  const [picked, setPicked] = useState<Record<Kind, number[]>>({ items: [], spaces: [], directives: [] })
  const [busy, setBusy] = useState(false)
  const total = picked.items.length + picked.spaces.length + picked.directives.length
  const spaceOk = useMemo(() => (data?.spaces || []).filter((s) => s.only_test).map((s) => s.id), [data])
  const ids: Record<Kind, number[]> = { items: (data?.items || []).map((r) => r.id), spaces: spaceOk, directives: (data?.directives || []).map((r) => r.id) }

  const toggle = (kind: Kind, id: number) => setPicked((p) => ({ ...p, [kind]: p[kind].includes(id) ? p[kind].filter((x) => x !== id) : [...p[kind], id] }))
  const toggleAll = (kind: Kind) => setPicked((p) => ({ ...p, [kind]: p[kind].length === ids[kind].length ? [] : ids[kind] }))

  const archive = async () => {
    if (!total) return
    const parts = [picked.items.length && `${num(picked.items.length)} tài liệu`, picked.directives.length && `${num(picked.directives.length)} chỉ đạo`, picked.spaces.length && `${num(picked.spaces.length)} lĩnh vực`].filter(Boolean).join(', ')
    if (!(await confirmDialog('Lưu trữ dữ liệu thử?', `Lưu trữ ${parts}. Chỉ lưu trữ, không xóa hẳn: tài liệu vẫn tìm lại và khôi phục được ở mục đã lưu trữ, chỉ đạo chuyển sang đã hủy.`, { okText: 'Lưu trữ' }))) return
    setBusy(true)
    try {
      const r = await post<{ items_archived: number; items_skipped: unknown[]; directives_cancelled: number; spaces_archived: number; spaces_kept: number; ignored: number }>('/admin-ops/test-data/archive', picked)
      const bits = [r.items_archived && `${num(r.items_archived)} tài liệu`, r.directives_cancelled && `${num(r.directives_cancelled)} chỉ đạo`, r.spaces_archived && `${num(r.spaces_archived)} lĩnh vực`].filter(Boolean).join(', ')
      toast.ok(`Đã lưu trữ ${bits || 'không có mục nào'}${r.items_skipped.length ? `; ${num(r.items_skipped.length)} tài liệu chưa lưu trữ được (đang chờ duyệt)` : ''}.`)
      setPicked({ items: [], spaces: [], directives: [] })
      await reload()
    } catch (e) { toast.error(e instanceof ApiError ? e.message : e) } finally { setBusy(false) }
  }

  const Head = ({ kind, title, count }: { kind: Kind; title: string; count: number }) => (
    <header className="td-h">
      <h2>{title} <small>{num(count)}</small></h2>
      {ids[kind].length > 0 && <button type="button" className="td-all" onClick={() => toggleAll(kind)}>{picked[kind].length === ids[kind].length ? 'Bỏ chọn hết' : 'Chọn hết'}</button>}
    </header>)

  const nItems = data?.items.length || 0; const nDir = data?.directives.length || 0; const nSp = data?.spaces.length || 0
  return (
    <div className="hm td adm-w-table">
      <PageHead title="Dọn dữ liệu thử" desc="Tài liệu, chỉ đạo, lĩnh vực mang dấu hiệu dữ liệu thử (tiêu đề bắt đầu bằng [QA, [COSTTEST], [TEST…). Chỉ lưu trữ, không xóa hẳn." />
      {error ? <div className="ov-error" role="alert">Chưa tải được danh sách. Tải lại trang để thử lại.</div> : loading && !data ? <div className="fx-none">Đang tải...</div> : (
        <>
          <div className="td-kpi">
            <Stat label="Tài liệu thử" value={num(nItems)} />
            <Stat label="Chỉ đạo thử đang mở" value={num(nDir)} />
            <Stat label="Lĩnh vực thử" value={num(nSp)} />
            <Stat label="Đã chọn để lưu trữ" value={num(total)} />
          </div>
          {!data || !data.total ? (
            <div className="hm-none ok"><CheckCircle2 size={18} aria-hidden />Không còn dữ liệu thử nào. <Link className="ov-link" to="/">Về Tổng quan</Link></div>
          ) : (<>
          <div className="td-bar">
            <span><FlaskConical size={16} aria-hidden /> Đã chọn <b>{num(total)}</b> mục</span>
            <button type="button" className="fx-btn primary" disabled={!total || busy} onClick={() => void archive()}><Archive size={16} aria-hidden />{busy ? 'Đang lưu trữ...' : 'Lưu trữ mục đã chọn'}</button>
          </div>
          <div className="td-grid">
          {data.items.length > 0 && (
            <section className="td-sec td-wide">
              <Head kind="items" title="Tài liệu" count={data.items.length} />
              <ul>{data.items.map((r) => (
                <li key={r.id}><label>
                  <input type="checkbox" checked={picked.items.includes(r.id)} onChange={() => toggle('items', r.id)} />
                  <span className="td-t"><b>{r.title}</b><small>{STATUS_LABEL[r.status] || 'Khác'}{r.space ? ` · ${r.space}` : ''}</small></span>
                </label></li>))}</ul>
            </section>)}
          {data.directives.length > 0 && (
            <section className="td-sec">
              <Head kind="directives" title="Chỉ đạo đang mở" count={data.directives.length} />
              <ul>{data.directives.map((r) => (
                <li key={r.id}><label>
                  <input type="checkbox" checked={picked.directives.includes(r.id)} onChange={() => toggle('directives', r.id)} />
                  <span className="td-t"><b>{r.title}</b></span>
                </label></li>))}</ul>
            </section>)}
          {data.spaces.length > 0 && (
            <section className="td-sec">
              <Head kind="spaces" title="Lĩnh vực" count={data.spaces.length} />
              <ul>{data.spaces.map((r) => (
                <li key={r.id} className={clsx(!r.only_test && 'off')}><label>
                  <input type="checkbox" disabled={!r.only_test} checked={picked.spaces.includes(r.id)} onChange={() => toggle('spaces', r.id)} />
                  <span className="td-t"><b>{r.name}</b><small>{r.only_test ? 'Chỉ chứa dữ liệu thử' : `Còn ${num(r.real_documents)} tài liệu thật, chưa lưu trữ được`}</small></span>
                </label></li>))}</ul>
              <p className="td-note">Lĩnh vực chỉ lưu trữ được khi không còn tài liệu thật. Chọn lưu trữ cả tài liệu thử bên trong cùng lúc rồi lưu trữ lĩnh vực: máy chủ kiểm lại sau khi lưu trữ tài liệu.</p>
            </section>)}
          </div></>)}
        </>)}
    </div>)
}
