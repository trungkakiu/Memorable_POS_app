// Làm sạch câu trả lời trước khi vẽ: một trường thiếu hoặc khác khuôn (vd máy chủ trả `web: true` thay vì đối tượng, nguồn nằm ở cấp trên cùng)
// không bao giờ được làm sập cả trang. Dùng cho câu trả lời mới và cho tin cũ đã lưu trong localStorage.
import type { Ans, Msg, WebInfo, WebCitation, WebVerification } from '../store/chat'

const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : [])

/** Độ tin cậy suy ra từ danh sách nguồn khi máy chủ không gửi `verification`. */
function deriveVerification(cs: WebCitation[]): WebVerification {
  const n = cs.length; const official = cs.filter((c) => c?.tier === 'official').length
  const score = n ? Math.round((official / n) * 100) : 0
  return { score, level: n && official === n ? 'high' : official ? 'medium' : 'low', official, notes: [] }
}

export function safeWeb(a: Ans): WebInfo | undefined {
  const raw = (a as { web?: unknown }).web
  if (!raw) return undefined
  const w = (typeof raw === 'object' ? raw : {}) as Partial<WebInfo>
  const top = a as unknown as { citations?: unknown; suggestions?: unknown }
  const citations = arr<WebCitation>(w.citations).length ? arr<WebCitation>(w.citations) : arr<WebCitation>(top.citations)
  const v = w.verification as Partial<WebVerification> | undefined
  const verification: WebVerification = v && typeof v === 'object' && v.level ? { score: 0, notes: [], ...v, level: v.level } as WebVerification : deriveVerification(citations)
  return { ...w, citations, verification, suggestions: arr<string>(w.suggestions).length ? arr<string>(w.suggestions) : arr<string>(top.suggestions) }
}

export function safeAns(a: Ans | undefined): Ans | undefined {
  if (!a || typeof a !== 'object') return a
  const web = safeWeb(a)
  return { ...a, sources: arr(a.sources), ...(web ? { web } : {}) } as Ans
}

export const safeMsg = (m: Msg): Msg => (m && m.ans ? { ...m, text: m.text ?? '', ans: safeAns(m.ans) } : m)
