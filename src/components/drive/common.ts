// Kiểu và hằng dùng chung cho Kho tệp và các nút tải lên ở trang chủ.
import { createElement, useEffect, useState } from 'react'
import { AudioLines, FileArchive, FileSpreadsheet, FileText, Image as ImageIcon, Presentation } from 'lucide-react'
import { kindOf } from '../../lib/preview'

export type DataKind = 'document' | 'process' | 'business'
export type Sens = 'internal' | 'restricted'
export type FileState = 'saved' | 'reading' | 'confirm' | 'unreadable' | 'error' | 'draft' | 'review' | 'stored'

export const KIND_LABEL: Record<DataKind, string> = { document: 'Tài liệu', process: 'Quy trình', business: 'Nghiệp vụ' }
export const fmtSize = (b: number) => (!b ? '' : b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`)

/** Phát sau mỗi lần tải tệp thành công để danh sách tệp chờ xác nhận tự làm mới. */
export const DRIVE_CHANGED = 'memorable:drive-changed'

/** Biểu tượng tệp theo loại, suy từ đuôi tên tệp. */
export function FileIcon({ name, size, className }: { name: string; size: number; className?: string }) {
  const k = kindOf(name)
  const Ico = k === 'image' || k === 'rawimage' ? ImageIcon : k === 'audio' ? AudioLines : k === 'csv' || k === 'xlsx' ? FileSpreadsheet : k === 'pptx' ? Presentation : k === 'archive' ? FileArchive : FileText
  return createElement(Ico, { size, className, 'aria-hidden': true })
}

/** Máy chủ hoặc trình duyệt có thể trả câu kỹ thuật: người dùng chỉ thấy câu tiếng Việt dễ hiểu. */
export function friendly(e: unknown, fallback = 'Chưa thực hiện được. Hãy thử lại sau.') {
  const m = e instanceof Error ? e.message : typeof e === 'string' ? e : ''
  return /[À-ỹ]/.test(m) && !/HTTP|Cannot |Error|undefined|null/.test(m) ? m : fallback
}

/**
 * Tỷ lệ phóng to thật của giao diện (giao diện quản trị có CSS zoom ở thẻ html).
 * Tọa độ chuột và getBoundingClientRect tính theo điểm ảnh màn hình; left, top, width của phần tử
 * nằm dưới vùng zoom thì bị nhân thêm tỷ lệ này, nên phải chia trước khi gán.
 */
export function uiScale(el?: HTMLElement | null) {
  const box = el || document.querySelector<HTMLElement>('.dv')
  if (box && box.offsetWidth) {
    const ratio = box.getBoundingClientRect().width / box.offsetWidth
    if (ratio > 0) return ratio
  }
  return parseFloat(getComputedStyle(document.documentElement).zoom) || 1
}

/** Ghi nhớ tùy chọn hiển thị trên máy; trình duyệt chặn bộ nhớ thì vẫn chạy bình thường. */
export function loadPref<T>(key: string, fallback: T): T {
  try { const s = localStorage.getItem(`memorable.drive.${key}`); return s ? (JSON.parse(s) as T) : fallback } catch { return fallback }
}
export function savePref(key: string, value: unknown) {
  try { localStorage.setItem(`memorable.drive.${key}`, JSON.stringify(value)) } catch { /* bỏ qua */ }
}

export const fmtDate = (s?: string | null) => { if (!s) return ''; const d = new Date(s); return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) }

export async function copyText(text: string) {
  try { await navigator.clipboard.writeText(text); return true } catch {
    const t = document.createElement('textarea')
    t.value = text; t.style.position = 'fixed'; t.style.opacity = '0'
    document.body.appendChild(t); t.select()
    let ok = false
    try { ok = document.execCommand('copy') } catch { /* bỏ qua */ }
    t.remove()
    return ok
  }
}

/** Màn hình điện thoại (≤ 640px): Kho tệp đổi sang thanh công cụ gọn và danh sách dạng thẻ. */
export const PHONE_QUERY = '(max-width: 640px)'
export function usePhone() {
  const [on, setOn] = useState(() => typeof window !== 'undefined' && window.matchMedia(PHONE_QUERY).matches)
  useEffect(() => {
    const m = window.matchMedia(PHONE_QUERY)
    const f = () => setOn(m.matches)
    f(); m.addEventListener('change', f)
    return () => m.removeEventListener('change', f)
  }, [])
  return on
}
/** Ngày ngắn (không giờ) cho dòng phụ ở điện thoại. */
export const fmtDay = (s?: string | null) => { if (!s) return ''; const d = new Date(s); return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }) }
