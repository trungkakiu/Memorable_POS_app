// Ô tìm nhanh (Ctrl+K) của giao diện Quản lý: gõ tên trang để đi tới, hoặc chọn dòng cuối để tìm trong tài liệu.
// Danh sách trang lấy từ thanh bên (lib/nav NAV) và trang Công cụ khác (ADMIN_HUB), đã lọc theo quyền người đang dùng.
// Bàn phím: lên/xuống chọn, Enter mở, Esc đóng. Theo mẫu combobox + listbox của WAI-ARIA.
import { KeyboardEvent, ReactNode, useEffect, useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import clsx from 'clsx'
import { ArrowRight, Bell, CornerDownLeft, FileSearch, Link2, Search } from 'lucide-react'
import { ADMIN_HUB, navFor } from '../../lib/nav'
import { can } from '../../lib/permissions'
import { isPathReleased, useReleaseStage } from '../../lib/releaseStage'
import { useAuth } from '../../store/auth'

/** `kw`: từ khóa phụ chỉ dùng để tìm, không hiện (ví dụ tên nhóm "Danh mục" của trang Công cụ khác). */
interface Entry { key: string; to: string; label: string; hint: string; icon: ReactNode; kw?: string }

/** Bỏ dấu tiếng Việt và viết thường để "cai dat" khớp "Cài đặt". */
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'd').toLowerCase()

// Từ người dùng hay gõ mà tên trang không có (gõ "danh muc" ra Lĩnh vực ở mọi vai trò)
const KEYWORDS: Record<string, string> = { '/spaces': 'danh mục lĩnh vực phân loại', '/kho-tri-thuc': 'tài liệu danh sách cây thư mục kho chung quy trình nghiệp vụ', '/knowledge': 'tình trạng đọc tệp tệp lỗi' }

function useEntries(): Entry[] {
  const role = useAuth((s) => s.user)?.role
  const stage = useReleaseStage((s) => s.stage)
  const adminPreview = useReleaseStage((s) => s.adminPreview)
  return useMemo(() => {
    const out: Entry[] = []
    const seen = new Set<string>()
    const add = (e: Entry) => { if (!seen.has(e.to)) { seen.add(e.to); out.push(e) } }
    for (const g of navFor(role)) for (const i of g.items) add({ key: `nav-${i.id}`, to: i.to, label: i.label, hint: g.label || 'Trang chính', icon: i.icon, kw: KEYWORDS[i.to] })
    for (const s of ADMIN_HUB) for (const l of s.links) if (can(role, l.cap) && isPathReleased(l.to, role, stage, adminPreview)) add({ key: `hub-${l.to}`, to: l.to, label: l.label, hint: l.hint, icon: <Link2 size={18} />, kw: `${s.title} ${KEYWORDS[l.to] || ''}` })
    add({ key: 'notifications', to: '/notifications', label: 'Thông báo', hint: 'Mọi thông báo gửi cho bạn', icon: <Bell size={18} /> })
    return out
  }, [role, stage, adminPreview])
}

/** Khớp theo tên trước, rồi tới mô tả. Từ nào gõ vào cũng phải có mặt. */
function rank(entries: Entry[], q: string): Entry[] {
  const words = fold(q).split(/\s+/).filter(Boolean)
  if (!words.length) return entries
  return entries
    .map((e) => {
      const name = fold(e.label)
      const all = `${name} ${fold(e.hint)} ${fold(e.kw || '')}`
      if (!words.every((w) => all.includes(w))) return null
      const score = (name.startsWith(words[0]) ? 0 : name.includes(words[0]) ? 1 : 2) + (words.every((w) => name.includes(w)) ? 0 : 1)
      return { e, score }
    })
    .filter((x): x is { e: Entry; score: number } => !!x)
    .sort((a, b) => a.score - b.score)
    .map((x) => x.e)
}

export default function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const nav = useNavigate()
  const entries = useEntries()
  const canAsk = can(useAuth((s) => s.user)?.role, 'ask')
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const back = useRef<HTMLElement | null>(null)
  const id = useId()

  const text = q.trim()
  const pages = useMemo(() => rank(entries, text), [entries, text])
  // Dòng tìm tài liệu luôn ở cuối khi đã gõ chữ, để Enter ngay khi không có trang nào khớp vẫn có kết quả
  const rows: Entry[] = useMemo(() => (text
    ? [...pages, { key: 'search', to: `/search?q=${encodeURIComponent(text)}`, label: `Tìm tài liệu: ${text}`, hint: 'Tìm theo từ khóa trong toàn bộ kho', icon: <FileSearch size={18} /> }]
    : pages), [pages, text])

  useEffect(() => {
    if (!open) return
    back.current = document.activeElement as HTMLElement | null
    setQ(''); setActive(0)
    const t = window.setTimeout(() => input.current?.focus(), 0)
    return () => { window.clearTimeout(t); back.current?.focus?.() }
  }, [open])
  useEffect(() => { setActive(0) }, [text])
  useEffect(() => { list.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' }) }, [active])

  if (!open) return null
  const go = (e: Entry | undefined) => { if (!e) return; onClose(); nav(e.to) }
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => (a + 1) % Math.max(1, rows.length)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => (a - 1 + rows.length) % Math.max(1, rows.length)) }
    else if (e.key === 'Home' && !q) { e.preventDefault(); setActive(0) }
    else if (e.key === 'End' && !q) { e.preventDefault(); setActive(rows.length - 1) }
    else if (e.key === 'Enter') { e.preventDefault(); go(rows[active]) }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose() }
    else if (e.key === 'Tab') e.preventDefault() // hộp chỉ có một ô nhập: giữ tiêu điểm trong hộp
  }
  const optId = (i: number) => `${id}-o${i}`

  // Lớp modal-backdrop để trợ lý AI và các hộp thoại khác biết đang có hộp mở (không đóng nhầm khi bấm Esc)
  return createPortal(
    <div className="modal-backdrop cmdk-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="cmdk" role="dialog" aria-modal="true" aria-label="Tìm nhanh">
        <div className="cmdk-in">
          <Search size={19} aria-hidden />
          <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey} placeholder="Tìm trang hoặc tài liệu…" autoComplete="off" spellCheck={false}
            role="combobox" aria-expanded="true" aria-controls={`${id}-list`} aria-autocomplete="list" aria-activedescendant={rows.length ? optId(active) : undefined} aria-label="Tìm trang hoặc tài liệu" />
          <span className="kbd cmdk-esc" aria-hidden>Esc</span>
          {/* Điện thoại không có phím Esc: nút Đóng thật, vùng bấm 44px (chỉ hiện dưới 640px) */}
          <button type="button" className="cmdk-close" onClick={onClose}>Đóng</button>
        </div>
        <ul ref={list} id={`${id}-list`} className="cmdk-list" role="listbox" aria-label={text ? 'Kết quả' : 'Các trang'}>
          {!text && <li className="cmdk-sec" role="presentation">Các trang</li>}
          {text && !pages.length && <li className="cmdk-none" role="presentation">Không có trang nào tên như vậy.</li>}
          {rows.map((r, i) => (
            <li key={r.key} id={optId(i)} data-i={i} role="option" aria-selected={i === active} className={clsx('cmdk-opt', i === active && 'on', r.key === 'search' && 'cmdk-search')}
              onMouseMove={() => { if (i !== active) setActive(i) }} onMouseDown={(e) => e.preventDefault()} onClick={() => go(r)}>
              <span className="cmdk-ic" aria-hidden>{r.icon}</span>
              <span className="cmdk-t"><b>{r.label}</b><small>{r.hint}</small></span>
              {i === active ? <CornerDownLeft size={15} className="cmdk-enter" aria-hidden /> : <ArrowRight size={15} className="cmdk-go" aria-hidden />}
            </li>))}
        </ul>
        <div className="cmdk-foot" aria-hidden>
          <span><span className="kbd">↑</span><span className="kbd">↓</span> chọn</span>
          <span><span className="kbd">Enter</span> mở</span>
          {canAsk && <span><span className="kbd">Ctrl</span>+<span className="kbd">J</span> hỏi trợ lý AI</span>}
        </div>
      </div>
    </div>, document.body)
}
