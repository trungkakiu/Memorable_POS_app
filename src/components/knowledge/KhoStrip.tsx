// Dải 5 kho ở đầu Kho tri thức + hàng loại nhỏ của Nghiệp vụ. Máy tính: 5 khối ngang (tên, số, 3-5 chữ mô tả). Điện thoại: danh sách dòng "tên … số".
import clsx from 'clsx'
import { Briefcase, ChevronRight, Database, FileText, Sparkles, TriangleAlert } from 'lucide-react'
import Switch from './Switch'
import { KHO_LIST, LOAI_LIST, khoCount, type Kho, type KhoCounts, type Loai } from './kho'

/** Cùng biểu tượng với 4 nút "Đóng góp tài liệu nhanh" ở trang chủ; Kho chung dùng biểu tượng kho. */
const KHO_ICON = { all: Database, business: Briefcase, document: FileText, runbook: TriangleAlert, prompt: Sparkles } as const

const fmt = (n: number | undefined) => (n === undefined ? '…' : n.toLocaleString('vi-VN'))

export default function KhoStrip({ kho, loai, counts, onKho, onLoai, aiOff, onAi, hideCurrent, list }: {
  kho: Kho; loai: Loai | null; counts?: KhoCounts; onKho: (k: Kho) => void; onLoai: (l: Loai | null) => void
  /** Quản trị viên: kho nào đang tắt khỏi trợ lý, và đổi công tắc */
  aiOff?: Record<string, boolean>; onAi?: (k: Kho, on: boolean) => void
  /** Màn đầu trên điện thoại: chưa chọn kho nào nên không tô kho nào */
  hideCurrent?: boolean
  /** Điện thoại: mỗi kho là một dòng lối đi (biểu tượng, tên, số, mũi tên), KHÔNG có công tắc; kho đang tắt hiện nhãn "Trợ lý không dùng" */
  list?: boolean
}) {
  return (
    <div className="kh-wrap">
      <nav className={clsx('kh-strip', list && 'as-list')} aria-label="Kho tri thức">
        {KHO_LIST.map((k) => {
          const off = !!aiOff?.[k.key]
          return (
            <div key={k.key} className={clsx('kh-cell', !hideCurrent && kho === k.key && 'on', off && 'off')}>
              <button type="button" className="kh-item" aria-current={!hideCurrent && kho === k.key ? 'true' : undefined} onClick={() => onKho(k.key)}>
                {list && (() => { const Ic = KHO_ICON[k.key]; return <span className="kh-ico" aria-hidden><Ic size={20} /></span> })()}
                <span className="kh-name">{k.label}</span>
                {list && off && <em className="kh-off">Trợ lý không dùng</em>}
                <b className="kh-n">{fmt(khoCount(counts, k.key))}</b>
                {list && <ChevronRight className="kh-go" size={20} aria-hidden />}
              </button>
              {!list && aiOff && onAi && (
                <span className="kh-ai" title={off ? 'Trợ lý đang không dùng kho này. Bật để trợ lý dùng lại.' : 'Trợ lý đang dùng kho này. Tắt thì nhân viên vẫn xem được, chỉ trợ lý không dùng.'}>
                  <small>Trợ lý dùng</small>
                  <Switch checked={!off} label={`Trợ lý dùng ${k.label}`} onChange={(next) => onAi(k.key, next)} />
                </span>)}
            </div>)
        })}
      </nav>
      {kho === 'business' && (
        <div className="kh-sub" role="group" aria-label="Loại nghiệp vụ">
          {[{ key: null as Loai | null, label: 'Tất cả', n: counts?.kho_counts?.business }, ...LOAI_LIST.map((l) => ({ key: l.key as Loai | null, label: l.label, n: counts?.business_kinds?.[l.key] }))].map((l) => (
            <button key={l.key ?? 'all'} type="button" className={clsx('kh-chip', loai === l.key && 'on')} aria-pressed={loai === l.key} onClick={() => onLoai(l.key)}>{l.label}<i>{fmt(l.n)}</i></button>))}
        </div>)}
    </div>)
}
