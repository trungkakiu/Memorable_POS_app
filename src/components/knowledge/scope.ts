// 3 kho tổng của kho tri thức: Quy trình · Nghiệp vụ · Tài liệu văn bản (máy chủ: services/knowledge/scope.js)
export type Scope = 'process' | 'business' | 'document'
export const SCOPES: Scope[] = ['process', 'business', 'document']
export const SCOPE_LABEL: Record<Scope, string> = { process: 'Quy trình', business: 'Nghiệp vụ', document: 'Tài liệu văn bản' }
export const isScope = (s: unknown): s is Scope => s === 'process' || s === 'business' || s === 'document'

/** Dòng "Tìm trong: …" dưới câu trả lời: route do máy chủ trả trong retrieval.route */
export interface AskRoute { scopes?: Scope[]; scope_labels?: string[]; collections?: { id: number; name: string }[]; confidence?: string; widened?: boolean; searched?: 'all' | 'scoped' }
export function routeLine(r?: AskRoute | null): string | null {
  if (!r) return null
  if (r.widened || r.searched === 'all' || !r.scopes?.length) return r.widened ? 'Tìm trong toàn bộ kho' : null
  const where = r.scope_labels?.length ? r.scope_labels.join(' + ') : r.scopes.map((s) => SCOPE_LABEL[s]).join(' + ')
  const col = r.collections?.[0]?.name
  return `Tìm trong: ${where}${col && r.scopes.length === 1 ? ` › ${col}` : ''}`
}
