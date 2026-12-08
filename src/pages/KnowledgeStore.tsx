// Kho tri thức: 5 kho rõ ràng ở đầu trang (Kho chung · Nghiệp vụ · Tài liệu / Bài viết · Hướng dẫn xử lý lỗi · Mẫu câu hỏi);
// kho Nghiệp vụ có thêm hàng loại nhỏ (Quy trình · Quy tắc · Kiến thức chuyên môn · Bảng tra cứu). Mở trang là vào thẳng Kho chung.
// Địa chỉ: ?kho=all|business|document|runbook|prompt & loai=process|rule|knowledge|table & xem=cay|ds. Địa chỉ cũ (?kho=process…) vẫn mở được.
// Cây thư mục chỉ có ở Kho chung, Nghiệp vụ, Tài liệu / Bài viết (Hướng dẫn xử lý lỗi và Mẫu câu hỏi chỉ xem dạng danh sách).
import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { History, Library } from 'lucide-react'
import { useGet } from '../lib/api'
import { can } from '../lib/permissions'
import { useAuth } from '../store/auth'
import { Seg } from '../components/ui'
import { isAdmRole } from '../lib/admSkin'
import { useShowTest } from '../lib/testData'
import KhoStrip from '../components/knowledge/KhoStrip'
import { isLoai, legacyKho, type Kho, type KhoCounts, type Loai } from '../components/knowledge/kho'
import KnowledgeSets from '../components/knowledge/KnowledgeSets'
import BulkJobBar from '../components/knowledge/BulkJobBar'
import { toggleAiGroup, type AiScopeOverview } from '../lib/aiScope'
import MobileStore from '../components/knowledge/MobileStore'
import { useMobile } from '../lib/useMobile'
import Drive from './Drive'
import Items from './Items'
import PageGoal from '../components/admin/PageGoal'

type Xem = 'cay' | 'ds'

const LAST = 'memorable.kho.last'
const readLast = (): { xem?: Xem } => { try { return JSON.parse(localStorage.getItem(LAST) || '{}') || {} } catch { return {} } }
const writeLast = (v: { xem: Xem }) => { try { localStorage.setItem(LAST, JSON.stringify(v)) } catch { /* bỏ qua */ } }
const asXem = (s: unknown): Xem | null => (s === 'cay' || s === 'ds' ? s : null)

/** Điện thoại (rộng tối đa 600px): giao diện kiểu ứng dụng riêng (components/knowledge/MobileStore.tsx); máy tính: cây thư mục và bảng như bên dưới. */
export default function KnowledgeStore() {
  const mobile = useMobile()
  return mobile ? <MobileStore /> : <DesktopStore />
}

function DesktopStore() {
  const role = useAuth((s) => s.user?.role)
  const [sp, setSp] = useSearchParams()
  const canTree = can(role, 'drive') // chỉ admin và Giám đốc xem được cây thư mục; vai khác chỉ có danh sách
  const old = legacyKho(sp.get('kho'), sp.get('loai'))
  const kho: Kho = old.kho ?? 'all'
  const loai: Loai | null = kho === 'business' && isLoai(old.loai) ? old.loai : null
  const treeOk = canTree && (kho === 'all' || kho === 'business' || kho === 'document')
  // Chọn một loại nhỏ của Nghiệp vụ thì xem theo danh sách (cây thư mục không lọc theo loại nhỏ)
  const xem: Xem = treeOk && !loai ? (asXem(sp.get('xem')) ?? asXem(readLast().xem) ?? 'cay') : 'ds'
  const [showTest] = useShowTest()
  const adm = isAdmRole(role)
  const counts = useGet<KhoCounts>('/drive/scopes', { include_test: adm && showTest ? 1 : undefined })
  const isAdmin = can(role, 'admin')
  // Quản trị viên: công tắc "Trợ lý dùng" của từng kho, và màn Bộ tri thức (?bo=1)
  const scope = useGet<AiScopeOverview>('/ai-scope', {}, isAdmin)
  const aiOff = useMemo(() => (scope.data ? Object.fromEntries(scope.data.kho.map((k) => [k.ref, k.off])) : undefined), [scope.data])
  const bo = isAdmin && sp.get('bo') === '1'
  const [tick, setTick] = useState(0)
  const refreshAll = () => { void scope.reload(); void counts.reload(); setTick((n) => n + 1) }

  useEffect(() => { if (treeOk) writeLast({ xem }) }, [xem, treeOk])
  // Địa chỉ cũ được chuẩn hóa sang địa chỉ mới
  useEffect(() => { if (sp.get('kho') === 'process') { const n = new URLSearchParams(sp); n.set('kho', 'business'); n.set('loai', 'process'); setSp(n, { replace: true }) } }, []) // eslint-disable-line

  // Đổi kho thì bỏ các bộ lọc của kho cũ (loại nhỏ, trạng thái…) nhưng giữ cách xem
  const go = (next: { kho?: Kho; loai?: Loai | null; xem?: Xem }) => {
    const n = new URLSearchParams(next.kho ? [] : sp)
    n.set('kho', next.kho ?? kho)
    if (next.loai) n.set('loai', next.loai); else if (!next.kho && next.loai !== null && loai) n.set('loai', loai)
    const x = next.xem ?? asXem(sp.get('xem')); if (x) n.set('xem', x)
    setSp(n, { replace: false })
  }

  return (
    <div className="ks-page">
      <div className="ks-bar">
        <h1 className="ks-title">Kho tri thức</h1>
        <span className="flex-1" />
        {isAdmin && <button type="button" className="btn ghost sm" title="Chọn tài liệu nào trợ lý được dùng" onClick={() => { const n = new URLSearchParams(sp); n.set('bo', '1'); setSp(n) }}><Library size={15} />Bộ tri thức{scope.data ? `: ${scope.data.active_set.name}` : ''}</button>}
        <Link className="btn ghost sm" to="/lo-tai-len" title="Xem kết quả các lần tải tệp lên gần đây"><History size={15} />Lô tải gần đây</Link>
        {treeOk && !loai && <Seg sm value={xem} onChange={(v) => go({ xem: v })} options={[{ value: 'cay', label: 'Cây thư mục' }, { value: 'ds', label: 'Danh sách tài liệu' }]} />}
      </div>
      <KhoStrip kho={kho} loai={loai} counts={counts.data} onKho={(k) => go({ kho: k })} onLoai={(l) => go({ loai: l })} aiOff={aiOff} onAi={(k, on) => void toggleAiGroup('kho', k, on, refreshAll)} />
      {isAdmin && <BulkJobBar onChanged={refreshAll} />}
      <PageGoal id="kho" />
      <div className="ks-body">
        {bo ? <KnowledgeSets onBack={() => { const n = new URLSearchParams(sp); n.delete('bo'); setSp(n) }} onChanged={refreshAll} /> : xem === 'cay' && treeOk ? <Drive key={kho} kho={kho} /> : <Items key={`${kho}-${loai ?? ''}-${tick}`} kho={kho === 'all' ? undefined : kho} loai={loai ?? undefined} embedded />}
      </div>
    </div>)
}
