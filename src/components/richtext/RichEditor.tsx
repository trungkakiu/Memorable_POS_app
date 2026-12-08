// Trình soạn bài kiểu Word (TipTap). Nội dung vẫn LƯU DẠNG MARKDOWN (gạch chân là <u>…</u>) nên bài cũ, trang đọc và AI đọc không đổi.
// Dán từ Word / Google Docs / web / ChatGPT giữ tiêu đề, đậm nghiêng, danh sách lồng, bảng, liên kết (lib/richPaste.ts). Ctrl+Shift+V = dán không định dạng.
import { createPortal } from 'react-dom'
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { EditorContent, ReactNodeViewRenderer, NodeViewWrapper, useEditor, useEditorState } from '@tiptap/react'
import type { NodeViewProps } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { Markdown } from '@tiptap/markdown'
import { Table, TableRow, TableCell, TableHeader } from '@tiptap/extension-table'
import Image from '@tiptap/extension-image'
import Placeholder from '@tiptap/extension-placeholder'
import { TaskList, TaskItem } from '@tiptap/extension-list'
import {
  Bold, Italic, Underline as UnderlineIcon, Heading2, Heading3, Pilcrow, List, ListOrdered, IndentIncrease, IndentDecrease, Quote, Table2, Link2, ImagePlus,
  Minus, Undo2, Redo2, RemoveFormatting, ClipboardType, Rows3, Columns3, Trash2,
} from 'lucide-react'
import { AttachImage } from '../Attachments'
import { Sheet } from '../Sheet'
import { useSheetBack } from '../runbook/useSheetBack'
import { toast } from '../../store/ui'
import { cleanPastedHtml, looksLikeMarkdown, plainToHtml } from '../../lib/richPaste'

export interface RichHandle {
  focus: () => void
  /** Lấy Markdown hiện tại ngay (bỏ qua độ trễ gõ) */
  flush: () => string
  /** Chèn ảnh đã tải lên (đường dẫn dạng attachment:số) tại con trỏ */
  insertImage: (src: string, alt: string) => void
}
interface Props {
  value: string
  onChange: (markdown: string) => void
  /** Ảnh dán/chọn: trả về danh sách ảnh đã tải lên để chèn; trả null nếu chưa tải được (bài mới chưa lưu) */
  onImages: (files: File[]) => Promise<{ src: string; alt: string }[] | null>
  placeholder?: string
  invalid?: boolean
  ariaLabel?: string
  /** Nơi đặt thanh công cụ (nằm ngoài vùng cuộn, sát bàn phím) */
  toolbarHost: HTMLElement | null
}

const ATT = /^attachment:(\d+)$/
function ImageView({ node }: NodeViewProps) {
  const src = String(node.attrs.src || ''); const m = ATT.exec(src)
  return <NodeViewWrapper as="span" className="rt-img" contentEditable={false}>
    {m ? <AttachImage id={Number(m[1])} alt={node.attrs.alt || undefined} className="max-w-full rounded-md border border-line" /> : <img src={src} alt={node.attrs.alt || ''} />}
  </NodeViewWrapper>
}
const ImageExt = Image.extend({ addNodeView() { return ReactNodeViewRenderer(ImageView) } })

const imgFiles = (dt: DataTransfer | null) => Array.from(dt?.files || []).filter((f) => f.type.startsWith('image/'))
function dataUrlToFile(u: string, i: number): File | null {
  try {
    const [h, b] = u.split(','); const mime = /data:([^;]+)/.exec(h)?.[1] || 'image/png'
    const bin = atob(b); const arr = new Uint8Array(bin.length); for (let k = 0; k < bin.length; k++) arr[k] = bin.charCodeAt(k)
    return new File([arr], `anh-dan-${Date.now()}-${i}.${mime.split('/')[1]?.replace('jpeg', 'jpg') || 'png'}`, { type: mime })
  } catch { return null }
}

const RichEditor = forwardRef<RichHandle, Props>(function RichEditor({ value, onChange, onImages, placeholder, invalid, ariaLabel, toolbarHost }, ref) {
  const lastMd = useRef(value)
  const timer = useRef<number | undefined>(undefined)
  const plainNext = useRef(false)
  const onChangeRef = useRef(onChange); onChangeRef.current = onChange
  const onImagesRef = useRef(onImages); onImagesRef.current = onImages
  const [linkSheet, setLinkSheet] = useState(false)
  const [linkUrl, setLinkUrl] = useState('https://')
  const fileIn = useRef<HTMLInputElement>(null)
  useSheetBack(linkSheet, () => setLinkSheet(false))

  const sendImages = useCallback(async (files: File[]) => {
    if (!files.length) return
    const r = await onImagesRef.current(files).catch((e) => { toast.error(e instanceof Error ? e.message : 'Chưa tải được ảnh'); return null })
    if (!r) return
    const ed = editorRef.current
    if (ed) r.forEach((x) => ed.chain().focus().setImage({ src: x.src, alt: x.alt }).run())
  }, [])

  const editorRef = useRef<ReturnType<typeof useEditor>>(null)
  const editor = useEditor({
    immediatelyRender: true,
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] }, link: { openOnClick: false, autolink: true, protocols: ['http', 'https', 'mailto', 'tel'], HTMLAttributes: { rel: 'noreferrer noopener', target: '_blank' } } }),
      Markdown, ImageExt.configure({ inline: false }), Table.configure({ resizable: false }), TableRow, TableHeader, TableCell,
      TaskList, TaskItem.configure({ nested: true }), Placeholder.configure({ placeholder: placeholder || 'Viết nội dung bài…' }),
    ],
    content: value, contentType: 'markdown',
    editorProps: {
      attributes: { class: 'rt-doc md-body', role: 'textbox', 'aria-multiline': 'true', 'aria-label': ariaLabel || 'Nội dung', spellcheck: 'true' },
      handleKeyDown: (_v, e) => {
        const mod = e.ctrlKey || e.metaKey
        plainNext.current = mod && e.shiftKey && e.key.toLowerCase() === 'v'
        if (mod && !e.shiftKey && e.key.toLowerCase() === 'k') { e.preventDefault(); openLink(); return true }
        return false
      },
      handlePaste: (_v, e) => {
        const ed = editorRef.current; const dt = e.clipboardData
        if (!ed || !dt) return false
        const text = dt.getData('text/plain'); const html = dt.getData('text/html'); const files = imgFiles(dt)
        const plain = plainNext.current; plainNext.current = false
        const put = (c: string, md = false) => ed.chain().focus().insertContent(c, md ? { contentType: 'markdown' } : { parseOptions: { preserveWhitespace: false } }).run()
        if (plain) { e.preventDefault(); if (text) put(plainToHtml(text)); return true }
        if (html && /<(?!meta|!--|html|body)[a-z]/i.test(html.replace(/<!--[\s\S]*?-->/g, ''))) {
          e.preventDefault()
          const r = cleanPastedHtml(html)
          if (r.html) put(r.html)
          else if (text) put(plainToHtml(text))
          const fromData = r.dataImages.map(dataUrlToFile).filter(Boolean) as File[]
          const all = files.length ? files : fromData
          if (all.length) void sendImages(all)
          else if (r.images) toast.info(`Có ${r.images} ảnh trong nội dung dán chưa được giữ. Dùng nút Ảnh để thêm lại.`)
          return true
        }
        if (files.length) { e.preventDefault(); void sendImages(files); return true }
        if (text) {
          e.preventDefault()
          if (looksLikeMarkdown(text)) put(text, true); else put(plainToHtml(text))
          return true
        }
        return false
      },
      handleDrop: (_v, e) => { const f = imgFiles((e as DragEvent).dataTransfer); if (f.length) { e.preventDefault(); void sendImages(f); return true } return false },
    },
    onUpdate: ({ editor: ed }) => {
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => { const md = ed.getMarkdown(); lastMd.current = md; onChangeRef.current(md) }, 250)
    },
  })
  editorRef.current = editor

  // Nội dung đổi từ bên ngoài (khôi phục bản nháp, chèn ảnh từ Tệp đính kèm): nạp lại, không phát sự kiện sửa
  useEffect(() => {
    if (!editor || value === lastMd.current) return
    lastMd.current = value
    editor.commands.setContent(value, { contentType: 'markdown', emitUpdate: false })
  }, [value, editor])
  useEffect(() => () => window.clearTimeout(timer.current), [])

  useImperativeHandle(ref, () => ({
    focus: () => editor?.commands.focus('start'),
    flush: () => { if (!editor) return value; window.clearTimeout(timer.current); const md = editor.getMarkdown(); if (md !== lastMd.current) { lastMd.current = md; onChangeRef.current(md) } return md },
    insertImage: (src, alt) => { editor?.chain().focus().setImage({ src, alt }).run() },
  }), [editor, value])

  const st = useEditorState({
    editor,
    selector: ({ editor: e }) => !e ? null : ({
      bold: e.isActive('bold'), italic: e.isActive('italic'), underline: e.isActive('underline'), h2: e.isActive('heading', { level: 2 }), h3: e.isActive('heading', { level: 3 }),
      ul: e.isActive('bulletList'), ol: e.isActive('orderedList'), quote: e.isActive('blockquote'), link: e.isActive('link'), table: e.isActive('table'),
      undo: e.can().undo(), redo: e.can().redo(), sink: e.can().sinkListItem('listItem') || e.can().sinkListItem('taskItem'), lift: e.can().liftListItem('listItem') || e.can().liftListItem('taskItem'),
    }),
  })

  function openLink() {
    const ed = editorRef.current; if (!ed) return
    setLinkUrl(ed.isActive('link') ? String(ed.getAttributes('link').href || 'https://') : 'https://'); setLinkSheet(true)
  }
  function applyLink(remove = false) {
    const ed = editorRef.current; if (!ed) return
    const url = linkUrl.trim()
    if (remove) ed.chain().focus().extendMarkRange('link').unsetLink().run()
    else if (url && url !== 'https://') {
      const href = /^(https?:|mailto:|tel:)/i.test(url) ? url : `https://${url}`
      if (ed.state.selection.empty && !ed.isActive('link')) ed.chain().focus().insertContent({ type: 'text', text: href, marks: [{ type: 'link', attrs: { href } }] }).run()
      else ed.chain().focus().extendMarkRange('link').setLink({ href }).run()
    }
    setLinkSheet(false)
  }
  async function pastePlain() {
    try { const t = await navigator.clipboard.readText(); if (t) editor?.chain().focus().insertContent(plainToHtml(t), { parseOptions: { preserveWhitespace: false } }).run(); else toast.info('Chưa có chữ nào để dán') }
    catch { toast.info('Máy chưa cho đọc bộ nhớ tạm. Hãy nhấn Ctrl+Shift+V (máy tính) hoặc giữ ô viết rồi chọn Dán.') }
  }
  if (!editor) return null
  const c = () => editor.chain().focus()
  const B = (label: string, onClick: () => void, icon: React.ReactNode, on?: boolean, off?: boolean) =>
    <button type="button" className={on ? 'on' : ''} onClick={onClick} aria-label={label} title={label} aria-pressed={on === undefined ? undefined : on} disabled={off}>{icon}</button>
  const Sep = () => <span className="rt-sep" aria-hidden="true" />

  const tools = (<>
    {st?.table && (
      <div className="ae-tools rt-tbl" role="toolbar" aria-label="Chỉnh bảng" onMouseDown={(e) => e.preventDefault()}>
        <span className="rt-lbl">Bảng</span>
        {B('Thêm hàng bên dưới', () => c().addRowAfter().run(), <><Rows3 size={19} /><i>+</i></>)}
        {B('Xóa hàng', () => c().deleteRow().run(), <><Rows3 size={19} /><i>−</i></>)}
        {B('Thêm cột bên phải', () => c().addColumnAfter().run(), <><Columns3 size={19} /><i>+</i></>)}
        {B('Xóa cột', () => c().deleteColumn().run(), <><Columns3 size={19} /><i>−</i></>)}
        {B('Xóa cả bảng', () => c().deleteTable().run(), <Trash2 size={19} />)}
      </div>)}
    <div className="ae-tools rt-bar" role="toolbar" aria-label="Định dạng" onMouseDown={(e) => e.preventDefault()}>
      {B('Hoàn tác (Ctrl+Z)', () => c().undo().run(), <Undo2 size={20} />, undefined, !st?.undo)}
      {B('Làm lại (Ctrl+Y)', () => c().redo().run(), <Redo2 size={20} />, undefined, !st?.redo)}
      <Sep />
      {B('Chữ thường (bỏ tiêu đề)', () => c().setParagraph().run(), <Pilcrow size={20} />, !st?.h2 && !st?.h3 && !st?.ul && !st?.ol && !st?.quote)}
      {B('Tiêu đề lớn', () => c().toggleHeading({ level: 2 }).run(), <Heading2 size={20} />, st?.h2)}
      {B('Tiêu đề nhỏ', () => c().toggleHeading({ level: 3 }).run(), <Heading3 size={20} />, st?.h3)}
      <Sep />
      {B('Đậm (Ctrl+B)', () => c().toggleBold().run(), <Bold size={20} />, st?.bold)}
      {B('Nghiêng (Ctrl+I)', () => c().toggleItalic().run(), <Italic size={20} />, st?.italic)}
      {B('Gạch chân (Ctrl+U)', () => c().toggleUnderline().run(), <UnderlineIcon size={20} />, st?.underline)}
      <Sep />
      {B('Danh sách chấm', () => c().toggleBulletList().run(), <List size={20} />, st?.ul)}
      {B('Danh sách số', () => c().toggleOrderedList().run(), <ListOrdered size={20} />, st?.ol)}
      {B('Thụt vào (Tab)', () => { if (!c().sinkListItem('listItem').run()) c().sinkListItem('taskItem').run() }, <IndentIncrease size={20} />, undefined, !st?.sink)}
      {B('Lùi ra (Shift+Tab)', () => { if (!c().liftListItem('listItem').run()) c().liftListItem('taskItem').run() }, <IndentDecrease size={20} />, undefined, !st?.lift)}
      {B('Trích dẫn', () => c().toggleBlockquote().run(), <Quote size={20} />, st?.quote)}
      <Sep />
      {B('Chèn bảng', () => c().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(), <Table2 size={20} />, st?.table)}
      {B('Liên kết (Ctrl+K)', openLink, <Link2 size={20} />, st?.link)}
      {B('Chèn ảnh', () => fileIn.current?.click(), <ImagePlus size={20} />)}
      {B('Đường kẻ ngang', () => c().setHorizontalRule().run(), <Minus size={20} />)}
      <Sep />
      {B('Dán không định dạng (Ctrl+Shift+V)', () => void pastePlain(), <ClipboardType size={20} />)}
      {B('Xóa định dạng', () => c().unsetAllMarks().clearNodes().run(), <RemoveFormatting size={20} />)}
    </div>
    <input ref={fileIn} type="file" accept="image/*" multiple hidden aria-hidden="true" tabIndex={-1} onChange={(e) => { const f = Array.from(e.target.files || []); e.target.value = ''; void sendImages(f) }} />
    {linkSheet && (
      <Sheet title="Chèn liên kết" onClose={() => setLinkSheet(false)}>
        <input className="ae-in" type="url" inputMode="url" autoFocus value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') applyLink() }} aria-label="Địa chỉ liên kết" />
        <button type="button" className="ae-btn solid wide" onClick={() => applyLink()}>Chèn</button>
        {st?.link && <button type="button" className="ae-btn wide" onClick={() => applyLink(true)}>Gỡ liên kết</button>}
      </Sheet>)}
  </>)
  return (<>
    <EditorContent editor={editor} className={`rt-wrap${invalid ? ' bad' : ''}`} />
    {toolbarHost && createPortal(tools, toolbarHost)}
  </>)
})
export default RichEditor
