// Kho tri thức: chọn kho trước (Kho chung · Kho quy trình · Kho tài liệu · Kho nghiệp vụ), rồi mới hiện cây thư mục hoặc danh sách tài liệu.
// Một trang duy nhất thay cho "Kho tri thức" và "Tài liệu" cũ: /items cũ chuyển về đây ở cách xem Danh sách.
// Địa chỉ: ?kho=all|process|document|business & xem=cay|ds. Không có ?kho thì hiện 4 ô chọn kho.
import { useEffect, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import clsx from 'clsx'
import { LayoutGrid } from 'lucide-react'
import { useGet } from '../lib/api'
import { can } from '../lib/permissions'
import { useAuth } from '../store/auth'
import { Seg } from '../components/ui'
import StoreOverview, { ScopeDot, type Overview } from '../components/knowledge/StoreOverview'
import { isScope, type Scope } from '../components/knowledge/scope'
import Drive from './Drive'
import Items from './Items'

type Kho = Scope | 'all'
type Xem = 'cay' | 'ds'

const KHO: { key: Kho; label: string }[] = [
  { key: 'all', label: 'Kho chung' },
  { key: 'process', label: 'Kho quy trình' },
  { key: 'document', label: 'Kho tài liệu' },
  { key: 'business', label: 'Kho nghiệp vụ' },
]

const LAST = 'memorable.kho.last'
const readLast = (): { kho?: Kho; xem?: Xem } => { try { return JSON.parse(localStorage.getItem(LAST) || '{}') || {} } catch { return {} } }
const writeLast = (v: { kho: Kho; xem: Xem }) => { try { localStorage.setItem(LAST, JSON.stringify(v)) } catch { /* bỏ qua */ } }
const asKho = (s: unknown): Kho | null => (s === 'all' || isScope(s) ? s : null)
const asXem = (s: unknown): Xem | null => (s === 'cay' || s === 'ds' ? s : null)


export default function KnowledgeStore() {
  const role = useAuth((s) => s.user?.role)
  const [sp, setSp] = useSearchParams()
  const tree = can(role, 'drive') // chỉ admin và Giám đốc xem được cây thư mục; vai khác chỉ có danh sách
  const kho = asKho(sp.get('kho'))
  const xem: Xem = tree ? (asXem(sp.get('xem')) ?? asXem(readLast().xem) ?? 'cay') : 'ds'
  const counts = useGet<Overview>('/drive/scopes')
  const last = useMemo(() => asKho(readLast().kho), [])
  const countOf = (k: Kho) => (k === 'all' ? counts.data?.total : counts.data?.scopes.find((s) => s.scope === k)?.file_count)
  const num = (k: Kho) => { const n = countOf(k); return n === undefined ? '…' : n.toLocaleString('vi-VN') }

  useEffect(() => { if (kho) writeLast({ kho, xem }) }, [kho, xem])

  // Giữ các bộ lọc của danh sách (status, type…) khi đổi kho hoặc cách xem; đổi kho thì bỏ lọc theo lĩnh vực của kho cũ không cần
  const go = (next: { kho?: Kho | null; xem?: Xem }) => {
    const n = new URLSearchParams(sp)
    if (next.kho === null) n.delete('kho'); else if (next.kho) n.set('kho', next.kho)
    if (next.xem) n.set('xem', next.xem)
    setSp(n, { replace: false })
  }

  if (!kho) return <StoreOverview data={counts.data} loading={counts.loading} last={last} onPick={(k) => go({ kho: k, xem })} />

  return (
    <div className="ks-page">
      <div className="ks-bar">
        <h1 className="ks-title">Kho tri thức</h1>
        <div className="ks-tabs" role="tablist" aria-label="Kho">
          {KHO.map(({ key, label }) => (
            <button key={key} type="button" role="tab" aria-selected={kho === key} className={clsx('ks-tab', kho === key && 'on')} onClick={() => go({ kho: key })}>
              {key !== 'all' && <ScopeDot scope={key} />}{label}<span className="ks-tab-n">{num(key)}</span>
            </button>))}
        </div>
        <button type="button" className="btn ghost sm" title="Về màn hình chọn kho" onClick={() => go({ kho: null })}><LayoutGrid size={15} />Chọn kho</button>
        {tree && <Seg sm value={xem} onChange={(v) => go({ xem: v })} options={[{ value: 'cay', label: 'Cây thư mục' }, { value: 'ds', label: 'Danh sách tài liệu' }]} />}
      </div>
      <div className="ks-body">
        {xem === 'cay' && tree ? <Drive key={kho} scope={kho} /> : <Items key={kho} scope={kho === 'all' ? undefined : kho} embedded />}
      </div>
    </div>)
}
