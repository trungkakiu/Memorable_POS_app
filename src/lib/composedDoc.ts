// Tài liệu AI soạn ngay trong chat (câu trả lời có ans.document): kiểu dữ liệu, kho trạng thái khung xem trước, tải Word, lưu vào kho.
import { create } from 'zustand'
import { downloadPost, post } from './api'
import { useAuth } from '../store/auth'
import { exportMarkdown, saveGenerated } from './exportFile'
import { useEffect, useState } from 'react'

export type DocKind = 'plan' | 'report' | 'minutes' | 'email' | 'proposal' | 'checklist' | 'other'
export interface ComposedDoc { title: string; markdown: string; kind: DocKind }

export const DOC_KIND_LABEL: Record<DocKind, string> = {
  plan: 'Kế hoạch', report: 'Báo cáo', minutes: 'Biên bản', email: 'Thư', proposal: 'Đề xuất', checklist: 'Danh sách việc', other: 'Tài liệu',
}
export const docKindLabel = (k?: string) => DOC_KIND_LABEL[(k as DocKind)] ?? DOC_KIND_LABEL.other

/** Đếm mục (dòng ## ngoài khối mã). */
export function countSections(md: string) {
  let n = 0; let fence = false
  for (const l of (md || '').split('\n')) {
    if (/^\s*(```|~~~)/.test(l)) { fence = !fence; continue }
    if (!fence && /^#{2}\s+\S/.test(l)) n++
  }
  return n
}
export const countWords = (md: string) => (md || '').trim().split(/\s+/).filter(Boolean).length
/** "Kế hoạch · 6 mục" (không có mục thì ghi số từ). */
export function docMeta(d: Pick<ComposedDoc, 'kind' | 'markdown'>) {
  const s = countSections(d.markdown)
  return `${docKindLabel(d.kind)} · ${s > 0 ? `${s} mục` : `${countWords(d.markdown).toLocaleString('vi-VN')} từ`}`
}

/** Tên tệp an toàn từ tiêu đề (giữ tiếng Việt, bỏ ký tự cấm). */
export function docFileName(title: string, ext: string) {
  const base = (title || 'Tai lieu').replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Tai lieu'
  return `${base}.${ext}`
}

/** Câu tóm tắt: đoạn văn đầu tiên, bỏ ký hiệu markdown và dấu trích nguồn. */
export function docSummary(md: string, max = 300) {
  const body = (md || '').split('\n').find((l) => l.trim() && !/^\s*(#|\||[-*+]\s|\d+[.)]\s|>|```|---)/.test(l)) || ''
  const t = body.replace(/\[doc:\d+\]/g, '').replace(/[*_`>#]/g, '').replace(/\s+/g, ' ').trim()
  return (t || 'Tài liệu do trợ lý soạn').slice(0, max)
}

const normTitle = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/\s+/g, ' ').replace(/[\s.:;,!?\-–—]+$/, '').trim()
/** Bản để hiển thị: bỏ dòng "# Tiêu đề" đầu tiên nếu trùng tiêu đề (đã in riêng trên giấy). Không đổi markdown gốc. */
export function stripLeadingTitle(md: string, title: string) {
  const lines = (md || '').split('\n')
  const i = lines.findIndex((l) => l.trim())
  if (i < 0) return md || ''
  const m = /^\s{0,3}#\s+(.+?)\s*#*\s*$/.exec(lines[i])
  if (!m || normTitle(m[1]) !== normTitle(title || '')) return md
  return lines.slice(i + 1).join('\n').replace(/^\s*\n/, '')
}

export async function downloadDocx(d: Pick<ComposedDoc, 'title' | 'markdown'> & { kind?: string }) {
  return downloadPost('/docs/export', { title: d.title, markdown: d.markdown, format: 'docx', ...(d.kind ? { doc_kind: d.kind } : {}) }, docFileName(d.title, 'docx'))
}

/** Bố cục văn bản hành chính (Nghị định 30/2020/NĐ-CP) do máy chủ dựng: dùng chung cho xem trước, Word và PDF. */
export interface AdminLayout {
  type: string; org: string; number: string; place: string; dateLine: string; typeName: string; subject: string; subjectOnLeft: boolean
  salutation: string; salutationLeft: boolean; personal?: boolean; body: string; recipients: string[]; signMode: 'single' | 'multi'; signers: string[]; singleRole: string; hint: string
}
const layoutCache = new Map<string, AdminLayout | null>()
export async function fetchLayout(d: Pick<ComposedDoc, 'title' | 'markdown'> & { kind?: string }): Promise<AdminLayout | null> {
  const key = `${d.kind || ''}\n${d.title}\n${d.markdown}`
  if (layoutCache.has(key)) return layoutCache.get(key) ?? null
  const r = await post<{ layout: AdminLayout | null }>('/docs/layout', { title: d.title.slice(0, 200), markdown: d.markdown.slice(0, 190000), ...(d.kind ? { doc_kind: d.kind } : {}) })
  if (layoutCache.size > 30) layoutCache.clear()
  layoutCache.set(key, r.layout ?? null)
  return r.layout ?? null
}
/** Bố cục hành chính của tài liệu đang xem (null: tài liệu thường). Gọi lại khi tiêu đề hoặc nội dung đổi. */
export function useAdminLayout(doc: Pick<ComposedDoc, 'title' | 'markdown' | 'kind'> | null): AdminLayout | null {
  const [layout, setLayout] = useState<AdminLayout | null>(null)
  const title = doc?.title; const markdown = doc?.markdown; const kind = doc?.kind
  useEffect(() => {
    if (!title || !markdown) { setLayout(null); return }
    let live = true
    const h = setTimeout(() => { fetchLayout({ title, markdown, kind }).then((l) => { if (live) setLayout(l) }).catch(() => { if (live) setLayout(null) }) }, 250)
    return () => { live = false; clearTimeout(h) }
  }, [title, markdown, kind])
  return layout
}
/** Văn bản hành chính: tải PDF do máy chủ dựng (đúng thể thức). Trả false nếu là tài liệu thường (giao diện in PDF như cũ). */
export async function downloadAdminPdf(d: Pick<ComposedDoc, 'title' | 'markdown'> & { kind?: string }): Promise<boolean> {
  const l = await fetchLayout(d)
  if (!l) return false
  await saveGenerated(await exportMarkdown(d.title, d.markdown, 'pdf', d.kind))
  return true
}

/** Lưu bản nháp vào kho tri thức; trả về mã bài vừa tạo. */
export async function saveDocToKb(d: Pick<ComposedDoc, 'title' | 'markdown'>) {
  const spaceId = useAuth.getState().spaces[0]?.id
  if (!spaceId) throw new Error('Chưa có lĩnh vực nào để lưu bài')
  const r = await post<{ id: number }>('/items', {
    title: d.title.slice(0, 200), type: 'article', space_id: spaceId, content: d.markdown, summary: docSummary(d.markdown),
    risk_level: 'R2', sensitivity_level: 'internal', allow_duplicate: true,
  })
  return r.id
}

interface PreviewState {
  open: boolean
  doc: ComposedDoc | null
  /** Số hiệu tin nhắn chứa bản này (để nhận bản mới của cùng hội thoại) */
  msgId: number | null
  /** Người dùng đã sửa tay (chưa lưu/chưa tải) */
  dirty: boolean
  /** Mở xong thì gọi in ngay (nút Tải PDF trên thẻ) */
  autoPrint: boolean
  show: (doc: ComposedDoc, msgId: number | null, opts?: { print?: boolean }) => void
  setMarkdown: (md: string) => void
  setTitle: (t: string) => void
  markClean: () => void
  clearAutoPrint: () => void
  close: () => void
}
export const useDocPreview = create<PreviewState>((set, get) => ({
  open: false, doc: null, msgId: null, dirty: false, autoPrint: false,
  show: (doc, msgId, opts) => set({ open: true, doc, msgId, dirty: false, autoPrint: !!opts?.print }),
  setMarkdown: (md) => { const d = get().doc; if (d && d.markdown !== md) set({ doc: { ...d, markdown: md }, dirty: true }) },
  setTitle: (t) => { const d = get().doc; if (d && d.title !== t) set({ doc: { ...d, title: t }, dirty: true }) },
  markClean: () => set({ dirty: false }),
  clearAutoPrint: () => set({ autoPrint: false }),
  close: () => set({ open: false, dirty: false, autoPrint: false }),
}))
