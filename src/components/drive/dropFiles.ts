// Đọc tệp và thư mục kéo từ máy tính vào, giữ cấu trúc thư mục con.
const MAX_FILES = 200
const MAX_TOTAL = 800 * 1024 * 1024 // cả thư mục được đọc vào bộ nhớ để xem trước và gửi đi
const JUNK = /^(desktop\.ini|thumbs\.db|\.ds_store)$/i

export interface Dropped { file: File; sub: string[] }
export interface DropResult { files: Dropped[]; overLimit: boolean; tooBig: boolean }

const readBatch = (r: FileSystemDirectoryReader) => new Promise<FileSystemEntry[]>((ok, no) => r.readEntries(ok, no))
const readFile = (e: FileSystemFileEntry) => new Promise<File>((ok, no) => e.file(ok, no))

/**
 * Phải gọi ngay trong sự kiện drop: danh sách items chỉ đọc được lúc đó.
 * Trình duyệt trả tối đa 100 mục mỗi lần readEntries nên phải đọc lặp đến khi rỗng.
 */
export function collectDropped(dt: DataTransfer): Promise<DropResult> {
  const roots = Array.from(dt.items || []).filter((i) => i.kind === 'file').map((i) => i.webkitGetAsEntry?.() ?? null)
  const plainFiles = Array.from(dt.files || [])
  return (async () => {
    const out: Dropped[] = []
    let overLimit = false
    let total = 0
    const add = (file: File, sub: string[]) => {
      if (JUNK.test(file.name)) return
      if (out.length >= MAX_FILES) { overLimit = true; return }
      out.push({ file, sub }); total += file.size
    }
    if (!roots.length || roots.some((r) => !r)) {
      plainFiles.forEach((f) => add(f, []))
      return { files: out, overLimit, tooBig: total > MAX_TOTAL }
    }
    const walk = async (entry: FileSystemEntry, sub: string[]) => {
      if (overLimit) return
      if (entry.isFile) { add(await readFile(entry as FileSystemFileEntry), sub); return }
      const reader = (entry as FileSystemDirectoryEntry).createReader()
      for (;;) {
        const batch = await readBatch(reader)
        if (!batch.length || overLimit) break
        for (const child of batch) await walk(child, [...sub, entry.name])
      }
    }
    for (const r of roots) await walk(r!, [])
    return { files: out, overLimit, tooBig: total > MAX_TOTAL }
  })()
}
