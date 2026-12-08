// Xem slide PowerPoint ngay trên trình duyệt: tệp không rời khỏi máy.
// Thư viện vẽ slide khá nặng nên chỉ tải khi có tệp .pptx. Vẽ lỗi thì `onFail` để hiện bản chữ thay thế.
import { useEffect, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'

// Biểu đồ không đặt tiêu đề: thư viện tự điền chữ mặc định tiếng Trung ("Tiêu đề biểu đồ"), phải bỏ đi
const CHART_DEFAULT_TITLE = '图表标题'
function dropDefaultChartTitles(root: HTMLElement) {
  root.querySelectorAll('svg text').forEach((t) => { if (t.textContent?.trim() === CHART_DEFAULT_TITLE) t.remove() })
}

const SCROLLBAR = 18

// Nhiều công cụ xuất .pptx khai trong [Content_Types].xml cả những phần không có trong tệp.
// PowerPoint bỏ qua nhưng thư viện thì không đọc được cả tệp, nên bỏ các khai báo đó trước khi vẽ.
async function dropMissingParts(bytes: Uint8Array): Promise<ArrayBuffer> {
  const copy = () => bytes.slice().buffer as ArrayBuffer // thư viện có thể giữ tham chiếu lâu hơn vòng đời của `bytes`
  const { default: JSZip } = await import('jszip')
  const zip = await JSZip.loadAsync(bytes)
  const types = zip.file('[Content_Types].xml')
  if (!types) return copy()
  const xml = await types.async('string')
  const fixed = xml.replace(/<Override\b[^>]*\/>/g, (tag) => {
    const part = /PartName="\/?([^"]+)"/.exec(tag)?.[1]
    return part && !zip.file(part) ? '' : tag
  })
  if (fixed === xml) return copy()
  zip.file('[Content_Types].xml', fixed)
  return zip.generateAsync({ type: 'arraybuffer' })
}

export default function SlideDeck({ bytes, height, onFail }: { bytes: Uint8Array; height: number | string; onFail: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const host = useRef<HTMLDivElement>(null)
  const [busy, setBusy] = useState(true)
  useEffect(() => {
    const el = host.current
    if (!el || !box.current) return
    let alive = true
    let viewer: { destroy?: () => void } | null = null
    const observer = new MutationObserver(() => dropDefaultChartTitles(el)) // biểu đồ được vẽ sau và có thể vẽ lại
    setBusy(true)
    ;(async () => {
      try {
        const { init } = await import('pptx-preview')
        if (!alive) return
        el.innerHTML = ''
        // Dùng offsetWidth/clientHeight vì chúng không bị ảnh hưởng bởi CSS zoom của giao diện quản trị.
        // Khung của thư viện cao bằng cả vùng xem nên cuộn được qua tất cả slide.
        // Chừa chỗ cho thanh cuộn dọc để slide không tràn ngang.
        const width = Math.max(320, box.current!.clientWidth - SCROLLBAR)
        const v = init(el, { width, height: Math.max(240, box.current!.clientHeight), mode: 'list' })
        viewer = v as unknown as { destroy?: () => void }
        observer.observe(el, { childList: true, subtree: true })
        const deck = await v.preview(await dropMissingParts(bytes)) as { slides?: unknown[] }
        // Thư viện tự nuốt lỗi đọc tệp và trả 0 slide, chỉ để lại khung đen: coi như không xem được
        if (!deck?.slides?.length) throw new Error('no slides')
        dropDefaultChartTitles(el)
        if (alive) setBusy(false)
      } catch {
        if (alive) onFail()
      }
    })()
    return () => {
      alive = false
      observer.disconnect()
      try { viewer?.destroy?.() } catch { /* đã đóng */ }
      el.innerHTML = ''
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bytes])
  return (
    <div ref={box} className="slide-deck" style={{ height }}>
      {busy && <div className="slide-deck-busy"><Loader2 size={18} className="animate-spin" />Đang mở bản trình chiếu...</div>}
      <div ref={host} className="slide-deck-host" />
    </div>)
}
