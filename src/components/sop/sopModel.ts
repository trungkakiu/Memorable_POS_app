// Mô hình dữ liệu và bố cục sơ đồ của Quy trình (SOP). Hàm thuần, không gọi máy chủ.
import { useEffect, useState } from 'react'
import type { SopBranch, SopDetail, SopStep, SopTarget } from '../../lib/sopCompliance'

export type { SopBranch, SopDetail, SopStep, SopTarget }

export const blankSop = (): SopDetail => ({
  code: '', purpose: '', scope: '', completion: '', safety: '', roles: [], inputs: [], outputs: [], definitions: [],
  steps: [{ title: '', role: '', how: '', params: [] }, { title: '', role: '', how: '', params: [] }], branches: [], records: [], references: [],
})

const A = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : [])
const S = (v: unknown) => (v == null ? '' : String(v))

/** Chi tiết từ máy chủ -> dạng đầy đủ mọi trường (trường thiếu thành rỗng). */
export function sopFromApi(d: unknown): SopDetail {
  const x = (d || {}) as Record<string, unknown>
  return {
    code: S(x.code), purpose: S(x.purpose), scope: S(x.scope), completion: S(x.completion), safety: S(x.safety),
    roles: A(x.roles), inputs: A<string>(x.inputs), outputs: A<string>(x.outputs), definitions: A(x.definitions),
    steps: A<SopStep>(x.steps).map((s, i) => ({ ...s, no: i + 1, params: A(s.params) })), branches: A(x.branches), records: A(x.records), references: A(x.references),
  }
}

/** Bản gửi lên máy chủ: bỏ ô trống, đánh số lại bước. */
export function sopToBody(d: SopDetail) {
  return {
    code: d.code.trim(), purpose: d.purpose, scope: d.scope, completion: d.completion, safety: d.safety,
    roles: d.roles.filter((r) => r.key && r.name.trim()).map((r) => ({ key: r.key, name: r.name.trim() })),
    inputs: d.inputs.map((s) => s.trim()).filter(Boolean), outputs: d.outputs.map((s) => s.trim()).filter(Boolean),
    definitions: d.definitions.filter((x) => x.term.trim()),
    steps: d.steps.map((s, i) => ({
      no: i + 1, title: s.title.trim(), role: s.role, how: s.how.trim(),
      params: (s.params || []).filter((p) => p.name.trim()).map((p) => ({ name: p.name.trim(), target: p.target || undefined, unit: p.unit || undefined, tolerance: p.tolerance || undefined })),
      check: s.check ? { question: s.check.question || 'Đạt?', yes: s.check.yes, no: s.check.no } : undefined,
      warning: s.warning || undefined, form: s.form || undefined, minutes: s.minutes || undefined,
    })),
    branches: d.branches.map((b) => ({ key: b.key, title: b.title || '', how: b.how || '', back_to: b.back_to || undefined })),
    records: d.records.filter((r) => r.name.trim()), references: d.references.filter((r) => r.title.trim()),
  }
}

/** Vai cố định của hệ thống: quy trình chỉ CHỌN trong danh sách này (khớp services/sop/roles.js ở máy chủ) */
export const SOP_ROLES: { key: string; name: string; color: string }[] = [
  { key: 'reader_office', name: 'Người đọc (Văn phòng)', color: '#1d6fd1' },
  { key: 'field', name: 'Nông dân / Công nhân', color: '#0e8a6f' },
  { key: 'contributor', name: 'Người đóng góp', color: '#c2410c' },
  { key: 'moderator', name: 'Kiểm duyệt viên', color: '#6422c8' },
  { key: 'ceo', name: 'Giám đốc', color: '#a21caf' },
  { key: 'admin', name: 'Admin', color: '#4d7c0f' },
]
/** Tên ngắn (1–2 từ) để làm nhãn chip */
export const SHORT_ROLE: Record<string, string> = { reader_office: 'Văn phòng', field: 'Công nhân', contributor: 'Đóng góp', moderator: 'Kiểm duyệt', ceo: 'Giám đốc', admin: 'Admin' }
export const shortRole = (key: string, name: string) => SHORT_ROLE[key] || name
export const roleColor = (_d: Pick<SopDetail, 'roles'>, key: string) => SOP_ROLES.find((r) => r.key === key)?.color || '#98a2b3'
export const roleName = (d: Pick<SopDetail, 'roles'>, key: string) => d.roles.find((r) => r.key === key)?.name || 'Chưa chọn người làm'

export const makeRoleKey = (name: string, taken: string[]) => {
  const base = name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 20) || 'vai-tro'
  let k = base; let n = 2
  while (taken.includes(k)) k = `${base}-${n++}`
  return k
}

/** Tên nhánh xử lý hiện cho người dùng: "Không đạt: sấy lại…" (không hiện mã R1, R2) */
export const branchLabel = (b: { title?: string; how?: string }) => {
  const t = (b.title || '').trim()
  const generic = !t || /^xử lý( khi không đạt)?$/i.test(t)
  const how = (b.how || '').trim()
  const short = how.length > 48 ? `${how.slice(0, 46).replace(/\s\S*$/, '')}…` : how
  return `Không đạt: ${generic ? (short || 'xử lý') : t}`
}

export const targetText = (d: SopDetail, t: SopTarget | undefined) => {
  if (t === undefined || t === '' || t === null) return '—'
  if (t === 'end') return 'Kết thúc'
  if (typeof t === 'string') { const b = d.branches.find((x) => x.key === t); return b ? branchLabel(b) : t }
  return `Bước ${t}`
}

export const totalMinutes = (d: SopDetail) => d.steps.reduce((a, s) => a + (Number(s.minutes) || 0), 0)

// ---------- Bố cục sơ đồ làn bơi (tất định) ----------
export interface FlowNode { id: string; kind: 'step' | 'check' | 'branch' | 'end'; lane: number; col: number; label: string; sub?: string; step?: number }
export interface FlowEdge { from: string; to: string; label?: string; tone?: 'yes' | 'no' | 'plain' | 'back' }
export interface FlowLayout { nodes: FlowNode[]; edges: FlowEdge[]; lanes: { key: string; name: string; color: string; kind: 'role' | 'branch' }[]; cols: number }

/** Mỗi bước một cột (điểm kiểm tra chiếm thêm một cột liền sau), mỗi vai trò một làn, nhánh xử lý ở làn cuối. */
export function flowLayout(d: SopDetail): FlowLayout {
  const lanes: FlowLayout['lanes'] = d.roles.map((r) => ({ key: r.key, name: r.name, color: roleColor(d, r.key), kind: 'role' as const }))
  const known = new Set(d.roles.map((r) => r.key))
  if (d.steps.some((s) => !known.has(s.role))) lanes.push({ key: '', name: 'Chưa chọn người làm', color: '#98a2b3', kind: 'role' })
  const branchLane = d.branches.length ? lanes.length : -1
  if (branchLane >= 0) lanes.push({ key: '__branch', name: 'Xử lý khi không đạt', color: '#d97706', kind: 'branch' })
  const laneOf = (role: string) => { const i = lanes.findIndex((l) => l.kind === 'role' && l.key === (known.has(role) ? role : '')); return i < 0 ? 0 : i }

  const nodes: FlowNode[] = []; const edges: FlowEdge[] = []
  let col = 0
  const stepCol: number[] = []
  d.steps.forEach((s, i) => {
    const no = i + 1
    stepCol[no] = col
    nodes.push({ id: `s${no}`, kind: 'step', lane: laneOf(s.role), col, label: s.title || `Bước ${no}`, sub: s.minutes ? `${s.minutes} phút` : undefined, step: no })
    col += 1
    if (s.check) { nodes.push({ id: `c${no}`, kind: 'check', lane: laneOf(s.role), col, label: s.check.question || 'Đạt?', step: no }); col += 1 }
  })
  nodes.push({ id: 'end', kind: 'end', lane: d.steps.length ? laneOf(d.steps[d.steps.length - 1].role) : 0, col, label: 'Hoàn thành' })

  const tgtId = (t: SopTarget | undefined): string | null => (t === 'end' ? 'end' : typeof t === 'number' ? `s${t}` : typeof t === 'string' && t ? `b${t}` : null)
  d.steps.forEach((s, i) => {
    const no = i + 1
    const here = s.check ? `c${no}` : `s${no}`
    if (s.check) {
      edges.push({ from: `s${no}`, to: `c${no}`, tone: 'plain' })
      const y = tgtId(s.check.yes); const n = tgtId(s.check.no)
      if (y) edges.push({ from: `c${no}`, to: y, label: 'Đạt', tone: 'yes' })
      if (n) edges.push({ from: `c${no}`, to: n, label: 'Không đạt', tone: 'no' })
    } else edges.push({ from: here, to: no < d.steps.length ? `s${no + 1}` : 'end', tone: 'plain' })
  })
  // nhánh xử lý nằm đúng cột của điểm kiểm tra dẫn tới nó (nhiều điểm thì lấy điểm đầu)
  d.branches.forEach((b) => {
    const from = d.steps.findIndex((s) => s.check && (s.check.no === b.key || s.check.yes === b.key))
    nodes.push({ id: `b${b.key}`, kind: 'branch', lane: branchLane, col: from >= 0 ? nodes.find((n) => n.id === `c${from + 1}`)?.col ?? 0 : 0, label: branchLabel(b), sub: b.how })
    if (b.back_to && b.back_to >= 1 && b.back_to <= d.steps.length) edges.push({ from: `b${b.key}`, to: `s${b.back_to}`, label: `Quay lại bước ${b.back_to}`, tone: 'back' })
  })
  void stepCol
  return { nodes, edges, lanes, cols: col + 1 }
}

/** true khi màn hình hẹp (điện thoại): sơ đồ chuyển sang luồng dọc */
export function useNarrow(px = 768) {
  const q = `(max-width: ${px - 1}px)`
  const [m, setM] = useState(() => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(q).matches : false))
  useEffect(() => {
    if (!window.matchMedia) return
    const mq = window.matchMedia(q); const on = () => setM(mq.matches)
    on(); mq.addEventListener('change', on); return () => mq.removeEventListener('change', on)
  }, [q])
  return m
}

export const SOP_TIPS = 'Quy trình gồm các bước có người phụ trách và thông số kiểm soát'
