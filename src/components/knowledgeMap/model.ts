// Bản đồ tri thức: kiểu dữ liệu API (GET /knowledge/graph), dữ liệu giả lập (chỉ trong trình duyệt) và dựng mô hình vẽ.
// Bố cục tính một lần, xác định (không mô phỏng lực): lĩnh vực đặt trên mặt cầu, tài liệu xếp trong khối cầu của lĩnh vực,
// người giữ và thẻ đặt ở trọng tâm các tài liệu của họ đẩy ra ngoài. Vài nghìn nút dựng trong vài mili giây.
import { get } from '../../lib/api'

export interface GSpace {
  id: number; name: string; owner: { id: number; name: string | null } | null
  items: number; overdue: number; views: number; ask_fail: number
  top_holder: { id: number; name: string | null; items: number } | null; top_holder_share: number
  single_owner_risk: boolean; holders: number
}
export interface GItem {
  id: number; title: string; type: string; status: string; space_id: number; owner_id: number
  views: number; overdue: boolean; next_review_date: string | null; official: boolean; risk: string; restricted: boolean; level: number
  /** Có giá trị khi "tài liệu" thực ra là một module: mã tài liệu nguồn */
  moduleOf?: number
}
export interface GPerson { id: number; name: string | null; items: number }
export interface GTag { id: number; name: string; kind: string; items: number }
export interface MLinkLite { a: number; b: number; kind: string; weight: number }
export interface GModule { id: number | string; name: string; parent_id?: number | string | null; items?: number[] }
export interface Graph {
  generated_at: string
  totals: { spaces: number; items: number; shown_items: number; truncated: boolean; people: number; tags: number; overdue: number; single_owner_spaces: number; ask_fail: number }
  thresholds: { single_owner_share: number; single_owner_min_items: number; view_days: number; ask_days: number }
  spaces: GSpace[]; items: GItem[]; people: GPerson[]; tags: GTag[]; item_tags: [number, number][]
  modules: GModule[] | null
  /** Chế độ module: liên kết giữa các module (GET /knowledge-modules/map: links), đã lọc theo quyền xem cả hai đầu */
  moduleLinks?: MLinkLite[]
  cached?: boolean; took_ms?: number
}

export const fetchGraph = () => get<Graph>('/knowledge/graph')

// ---------------------------------------------------------------- dữ liệu giả lập (không ghi DB)
const rnd = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296 }
const WORDS = ['Quy trình', 'Hướng dẫn', 'Biểu mẫu', 'Kiểm tra', 'Bảo quản', 'Nhập kho', 'Xuất kho', 'Đóng gói', 'Sơ chế', 'Sấy', 'Pha chế', 'Vệ sinh', 'An toàn', 'Bán hàng', 'Chăm sóc khách', 'Kế toán', 'Tuyển dụng', 'Đào tạo', 'Thu mua', 'Vận chuyển']
const NAMES = ['An', 'Bình', 'Chi', 'Dũng', 'Giang', 'Hà', 'Hải', 'Hương', 'Khánh', 'Lan', 'Linh', 'Minh', 'Nam', 'Ngọc', 'Phúc', 'Quân', 'Sơn', 'Thảo', 'Trang', 'Tuấn', 'Vy', 'Yến']
const TYPES = ['document', 'document', 'document', 'article', 'runbook', 'prompt']

export function mockGraph(n: number): Graph {
  const r = rnd(42 + n)
  const nSpaces = Math.max(4, Math.min(40, Math.round(Math.sqrt(n) / 1.6)))
  const nPeople = Math.max(6, Math.round(n / 25))
  const nTags = Math.min(150, Math.max(10, Math.round(n / 20)))
  const people: GPerson[] = Array.from({ length: nPeople }, (_, i) => ({ id: 1000 + i, name: `Người ${NAMES[i % NAMES.length]} ${Math.floor(i / NAMES.length) + 1}`, items: 0 }))
  const tags: GTag[] = Array.from({ length: nTags }, (_, i) => ({ id: 5000 + i, name: `${WORDS[i % WORDS.length].toLowerCase()} ${Math.floor(i / WORDS.length) + 1}`, kind: 'topic', items: 0 }))
  const weights = Array.from({ length: nSpaces }, () => Math.pow(r(), 2) + 0.05)
  const wsum = weights.reduce((a, b) => a + b, 0)
  const items: GItem[] = []
  const itemTags: [number, number][] = []
  const today = new Date().toISOString().slice(0, 10)
  for (let i = 0; i < n; i += 1) {
    let x = r() * wsum
    let s = 0
    while (s < nSpaces - 1 && (x -= weights[s]) > 0) s += 1
    // vài lĩnh vực cố ý dồn về một người để thấy cảnh báo
    const owner = s % 5 === 0 ? people[s % nPeople] : people[Math.floor(r() * nPeople)]
    const overdue = r() < 0.08
    items.push({
      id: 100000 + i, title: `${WORDS[Math.floor(r() * WORDS.length)]} ${WORDS[Math.floor(r() * WORDS.length)].toLowerCase()} số ${i + 1}`,
      type: TYPES[Math.floor(r() * TYPES.length)], status: overdue ? 'overdue' : 'approved', space_id: 9000 + s, owner_id: owner.id,
      views: Math.floor(Math.pow(r(), 3) * 120), overdue, next_review_date: overdue ? '2026-01-01' : today, official: r() < 0.15, risk: 'R2', restricted: r() < 0.03, level: 1,
    })
    const k = Math.floor(r() * 3)
    for (let j = 0; j < k; j += 1) itemTags.push([100000 + i, 5000 + Math.floor(Math.pow(r(), 1.5) * nTags)])
  }
  const spaces: GSpace[] = Array.from({ length: nSpaces }, (_, s) => {
    const mine = items.filter((it) => it.space_id === 9000 + s)
    const by = new Map<number, number>()
    for (const it of mine) by.set(it.owner_id, (by.get(it.owner_id) || 0) + 1)
    const top = [...by.entries()].sort((a, b) => b[1] - a[1])[0]
    const share = mine.length && top ? top[1] / mine.length : 0
    return {
      id: 9000 + s, name: `Lĩnh vực ${WORDS[s % WORDS.length]}${s >= WORDS.length ? ` ${Math.floor(s / WORDS.length) + 1}` : ''}`,
      owner: { id: people[s % nPeople].id, name: people[s % nPeople].name }, items: mine.length, overdue: mine.filter((x) => x.overdue).length,
      views: mine.reduce((a, b) => a + b.views, 0), ask_fail: r() < 0.3 ? Math.floor(r() * 12) : 0,
      top_holder: top ? { id: top[0], name: people.find((p) => p.id === top[0])?.name ?? null, items: top[1] } : null,
      top_holder_share: Math.round(share * 100) / 100, single_owner_risk: mine.length >= 3 && share >= 0.7, holders: by.size,
    }
  })
  for (const p of people) p.items = items.filter((it) => it.owner_id === p.id).length
  const seen = new Set<string>()
  const uniqTags = itemTags.filter(([a, b]) => { const k = `${a}:${b}`; if (seen.has(k)) return false; seen.add(k); return true })
  for (const t of tags) t.items = uniqTags.filter(([, b]) => b === t.id).length
  return {
    generated_at: new Date().toISOString(),
    totals: { spaces: nSpaces, items: n, shown_items: n, truncated: false, people: nPeople, tags: nTags, overdue: items.filter((x) => x.overdue).length, single_owner_spaces: spaces.filter((s) => s.single_owner_risk).length, ask_fail: spaces.reduce((a, s) => a + s.ask_fail, 0) },
    thresholds: { single_owner_share: 0.7, single_owner_min_items: 3, view_days: 90, ask_days: 30 },
    spaces, items, people: people.filter((p) => p.items), tags: tags.filter((t) => t.items >= 2), item_tags: uniqTags, modules: null,
  }
}

// ---------------------------------------------------------------- dữ liệu mẫu: công ty chè (chỉ trong trình duyệt, không ghi DB)
const TEA_SPACES: { name: string; tags: string[]; topics: string[] }[] = [
  { name: 'Trồng trọt', tags: ['giống chè', 'phân bón', 'VietGAP', 'sâu bệnh', 'đất đồi'], topics: ['Kỹ thuật chăm sóc chè', 'Phòng trừ sâu bệnh', 'Bón phân theo mùa', 'Quy trình tưới', 'Chọn giống'] },
  { name: 'Thu hái', tags: ['búp chè', 'nhân công thời vụ', 'VietGAP', 'giống chè', 'mùa vụ'], topics: ['Tiêu chuẩn búp chè', 'Lịch thu hái', 'Phân công tổ hái', 'Vận chuyển nguyên liệu', 'Tính công hái'] },
  { name: 'Chế biến', tags: ['búp chè', 'sấy', 'vò chè', 'HACCP', 'công thức'], topics: ['Quy trình diệt men', 'Vò và sấy', 'Vận hành máy sao', 'Phân loại thành phẩm', 'Bảo dưỡng máy'] },
  { name: 'Đóng gói', tags: ['bao bì', 'nhãn mác', 'HACCP', 'hạn sử dụng', 'sấy'], topics: ['Quy cách đóng gói', 'Kiểm nhãn mác', 'Vận hành máy hút chân không', 'Hộp quà Tết', 'Mã lô'] },
  { name: 'Kiểm soát chất lượng', tags: ['HACCP', 'kiểm nghiệm', 'dư lượng', 'công thức', 'truy xuất'], topics: ['Lấy mẫu kiểm nghiệm', 'Tiêu chuẩn cảm quan', 'Xử lý lô lỗi', 'Phiếu kiểm nghiệm', 'Hiệu chuẩn thiết bị'] },
  { name: 'Kho vận', tags: ['nhập kho', 'xuất kho', 'hạn sử dụng', 'bao bì', 'vận chuyển'], topics: ['Nhập kho nguyên liệu', 'Xuất kho theo lô', 'Kiểm kê định kỳ', 'Điều kiện bảo quản', 'Giao hàng nội tỉnh'] },
  { name: 'Bán hàng', tags: ['đại lý', 'báo giá', 'vận chuyển', 'khách hàng', 'khuyến mại'], topics: ['Chính sách đại lý', 'Báo giá theo mùa', 'Xử lý đơn hàng', 'Chăm sóc khách quen', 'Đối soát công nợ'] },
  { name: 'Marketing', tags: ['khách hàng', 'khuyến mại', 'nhãn mác', 'thương hiệu', 'mạng xã hội'], topics: ['Kế hoạch ra mắt sản phẩm', 'Bộ nhận diện', 'Nội dung mạng xã hội', 'Chương trình Tết', 'Đánh giá chiến dịch'] },
  { name: 'Nhân sự', tags: ['nhân công thời vụ', 'đào tạo', 'lương thưởng', 'an toàn lao động', 'hợp đồng'], topics: ['Tuyển dụng thời vụ', 'Đào tạo người mới', 'Quy chế lương thưởng', 'Nội quy lao động', 'Hồ sơ nhân viên'] },
  { name: 'Tài chính', tags: ['lương thưởng', 'báo giá', 'công nợ', 'hợp đồng', 'ngân sách'], topics: ['Lập ngân sách năm', 'Đối chiếu công nợ', 'Thanh toán nhà cung cấp', 'Báo cáo thuế', 'Quản lý chi phí'] },
  { name: 'An toàn thực phẩm', tags: ['HACCP', 'dư lượng', 'an toàn lao động', 'kiểm nghiệm', 'vệ sinh'], topics: ['Vệ sinh xưởng', 'Kiểm soát dị vật', 'Hồ sơ HACCP', 'Xử lý sự cố ATTP', 'Đào tạo ATTP'] },
  { name: 'Truy xuất nguồn gốc', tags: ['truy xuất', 'mã lô', 'VietGAP', 'búp chè', 'nhãn mác'], topics: ['Gắn mã lô', 'Tra cứu nguồn gốc', 'Nhật ký vùng trồng', 'Hồ sơ nhà cung cấp', 'Thu hồi sản phẩm'] },
]
const PEOPLE = ['Chị Mai', 'Anh Hùng', 'Chị Lan', 'Anh Quang', 'Chị Thu', 'Anh Đức', 'Chị Hà', 'Anh Nam']

export function mockTea(): Graph {
  const r = rnd(2026)
  const today = new Date().toISOString().slice(0, 10)
  const tagId = new Map<string, number>()
  TEA_SPACES.forEach((s) => s.tags.forEach((t) => { if (!tagId.has(t)) tagId.set(t, 7000 + tagId.size) }))
  const people: GPerson[] = PEOPLE.map((n, i) => ({ id: 800 + i, name: n, items: 0 }))
  const items: GItem[] = []
  const itemTags: [number, number][] = []
  const spaces: GSpace[] = []
  let nid = 400000
  TEA_SPACES.forEach((sp, si) => {
    const n = 20 + Math.floor(r() * 61)
    const dominant = people[si % PEOPLE.length]
    const mine: GItem[] = []
    for (let k = 0; k < n; k += 1) {
      const overdue = r() < 0.07
      // vài lĩnh vực dồn về một người để thấy cảnh báo; còn lại chia đều
      const owner = si % 4 === 1 ? dominant : r() < 0.3 ? dominant : people[Math.floor(r() * PEOPLE.length)]
      const it: GItem = { id: nid, title: `${sp.topics[k % sp.topics.length]} (${Math.floor(k / sp.topics.length) + 1})`, type: r() < 0.7 ? 'document' : r() < 0.5 ? 'article' : 'runbook',
        status: overdue ? 'overdue' : 'approved', space_id: 9100 + si, owner_id: owner.id, views: Math.floor(Math.pow(r(), 3) * 90), overdue, next_review_date: overdue ? '2026-01-01' : today, official: r() < 0.15, risk: 'R2', restricted: false, level: 1 }
      mine.push(it)
      const picks = 1 + Math.floor(r() * 3)
      const seen = new Set<number>()
      for (let j = 0; j < picks; j += 1) { const t = tagId.get(sp.tags[Math.floor(Math.pow(r(), 1.3) * sp.tags.length)])!; if (!seen.has(t)) { seen.add(t); itemTags.push([nid, t]) } }
      nid += 1
    }
    items.push(...mine)
    const by = new Map<number, number>()
    for (const it of mine) by.set(it.owner_id, (by.get(it.owner_id) || 0) + 1)
    const top = [...by.entries()].sort((a, b) => b[1] - a[1])[0]
    const share = top ? top[1] / mine.length : 0
    spaces.push({ id: 9100 + si, name: sp.name, owner: { id: dominant.id, name: dominant.name }, items: mine.length, overdue: mine.filter((x) => x.overdue).length, views: mine.reduce((a, b) => a + b.views, 0),
      ask_fail: [3, 6, 10].includes(si) ? 2 + Math.floor(r() * 9) : 0, top_holder: top ? { id: top[0], name: people.find((p) => p.id === top[0])?.name ?? null, items: top[1] } : null,
      top_holder_share: Math.round(share * 100) / 100, single_owner_risk: share >= 0.7, holders: by.size })
  })
  for (const p of people) p.items = items.filter((it) => it.owner_id === p.id).length
  const tags: GTag[] = [...tagId.entries()].map(([name, id]) => ({ id, name, kind: 'topic', items: itemTags.filter(([, t]) => t === id).length }))
  return {
    generated_at: new Date().toISOString(),
    totals: { spaces: spaces.length, items: items.length, shown_items: items.length, truncated: false, people: people.length, tags: tags.length, overdue: items.filter((x) => x.overdue).length, single_owner_spaces: spaces.filter((s) => s.single_owner_risk).length, ask_fail: spaces.reduce((a, s) => a + s.ask_fail, 0) },
    thresholds: { single_owner_share: 0.7, single_owner_min_items: 3, view_days: 90, ask_days: 30 },
    spaces, items, people, tags, item_tags: itemTags, modules: null,
  }
}

// ---------------------------------------------------------------- phân loại theo module
export const KIND_LABEL: Record<string, string> = { procedure: 'Quy trình', policy: 'Quy định', spec: 'Thông số', faq: 'Hỏi đáp', concept: 'Khái niệm', other: 'Khác' }
export interface ModuleLike {
  collections: { id: number; name: string; status?: string }[]
  modules: { id: number; title: string; kind: string; collection_id: number | null; item_id: number; degree?: number; cluster?: number | null; zone?: number }[]
  /** Phân khu (vùng chủ đề lớn, tính ở máy chủ): GET /knowledge-modules/map -> zones */
  zones?: { id: number; label: string; collection_ids: number[]; size: number }[]
  links?: MLinkLite[]
  clusters?: { id: number; size: number; label: string; collection_id: number | null }[]
  stats?: { modules: number; links: number; isolated: number; isolated_pct: number; avg_degree: number; clusters: number }
  documents: { id: number; title: string; space_id: number }[]
}
const NO_COLLECTION = -1

/**
 * Đồ thị theo module: mỗi chấm là một module do tài liệu phân mảnh ra, mỗi nhóm là một kho kiến thức.
 * Hai kho nối với nhau khi có module cùng tài liệu nguồn (dựa trên dữ liệu thật, không bịa liên kết).
 */
export function moduleGraph(base: Graph, md: ModuleLike): Graph | null {
  if (!md.modules.length) return null
  const colName = new Map(md.collections.map((c) => [c.id, c.name]))
  const items: GItem[] = md.modules.map((m) => ({
    id: m.id, title: m.title, type: m.kind, status: 'approved', space_id: m.collection_id ?? NO_COLLECTION, owner_id: m.item_id, views: 0,
    overdue: false, next_review_date: null, official: false, risk: '', restricted: false, level: 1, moduleOf: m.item_id,
  }))
  const count = new Map<number, number>()
  for (const it of items) count.set(it.space_id, (count.get(it.space_id) || 0) + 1)
  const spaces: GSpace[] = [...count.entries()].map(([id, n]) => ({
    id, name: id === NO_COLLECTION ? 'Chưa xếp kho' : colName.get(id) || 'Kho kiến thức', owner: null, items: n, overdue: 0, views: 0, ask_fail: 0,
    top_holder: null, top_holder_share: 0, single_owner_risk: false, holders: 0,
  })).sort((a, b) => b.items - a.items)
  // thẻ giả lập = tài liệu nguồn: các kho có module cùng một tài liệu thì được nối
  const docIds = [...new Set(items.map((i) => i.moduleOf!))]
  const ids = new Set(items.map((i) => Number(i.id)))
  return {
    ...base,
    totals: { ...base.totals, spaces: spaces.length, items: items.length, shown_items: items.length, truncated: false, people: 0, tags: 0 },
    spaces, items, people: [], tags: docIds.map((id) => ({ id, name: '', kind: 'doc', items: 0 })), item_tags: items.map((i) => [i.id, i.moduleOf!] as [number, number]), modules: null,
    moduleLinks: md.links && md.links.length ? md.links.filter((l) => ids.has(l.a) && ids.has(l.b)) : undefined, // chưa có liên kết (máy chủ cũ, chưa chạy bù): vẽ như trước
  }
}

// ---------------------------------------------------------------- mô hình vẽ
export type NodeKind = 'space' | 'item' | 'person' | 'tag' | 'cluster' | 'zone' | 'edge'
export interface MapNode {
  key: string; kind: NodeKind; id: number; label: string
  x: number; y: number; z: number; size: number
  color: string; warn?: 'owner' | 'gap' | 'overdue' | null
  spaceId?: number
  /** Lĩnh vực: bán kính khối chứa tài liệu (vẽ quầng mờ) */
  zone?: number
  /** Chế độ phân khu: độ rõ của chấm (0-1), ưu tiên hiện nhãn, mờ nhãn */
  alpha?: number; prio?: number; dim?: boolean
}
/** `near`: sợi nối hai tài liệu gần nhau trong một cụm; `axon`: sợi trục giữa hai lĩnh vực (có điểm uốn `mid`, độ mạnh `w`) */
export interface MapEdge { a: number; b: number; kind: 'near' | 'axon' | 'owner' | 'tag' | 'link' | 'bundle'; mid?: [number, number, number]; w?: number; lk?: string; /** bó dây: số liên kết gộp; nét đậm (đang chọn) */ n?: number; hot?: boolean; from?: [number, number, number]; to?: [number, number, number] }

/** Thống kê liên kết của đồ thị module: số nút, số liên kết, % nút chưa nối với module nào. */
export function linkStats(g: Graph) {
  const links = g.moduleLinks || []
  const deg = new Map<number, number>()
  for (const l of links) { deg.set(l.a, (deg.get(l.a) || 0) + 1); deg.set(l.b, (deg.get(l.b) || 0) + 1) }
  const nodes = g.items.length
  const isolated = g.items.filter((i) => !deg.get(Number(i.id))).length
  return { nodes, links: links.length, isolated, isolatedPct: nodes ? Math.round((1000 * isolated) / nodes) / 10 : 0 }
}

export const LINK_LABEL: Record<string, string> = { sequence: 'Bước kế tiếp', refers: 'Nhắc tới', same_entity: 'Cùng đối tượng', similar: 'Nội dung gần giống', same_topic: 'Cùng chủ đề' }
const MAX_LINKS_DRAWN = 6000 // giới hạn nét vẽ: bỏ liên kết yếu nhất khi quá nhiều

/**
 * Xếp lại vị trí các chấm theo liên kết (mô phỏng lực nhỏ, tất định): các chấm đẩy nhau, liên kết kéo hai đầu lại gần theo độ mạnh,
 * mỗi chấm bị kéo nhẹ về tâm kho của nó nên các kho thành các "thùy", kho có nhiều liên kết chéo tự nằm gần nhau.
 */
function relaxByLinks(nodes: MapNode[], idx: number[], lobes: Map<number, number[]>, links: { a: number; b: number; w: number }[]) {
  const n = idx.length
  if (n < 3) return
  const px = new Float32Array(n); const py = new Float32Array(n); const pz = new Float32Array(n)
  idx.forEach((k, i) => { px[i] = nodes[k].x; py[i] = nodes[k].y; pz[i] = nodes[k].z })
  const local = new Map(idx.map((k, i) => [k, i]))
  const lob = lobes.size ? [...lobes.values()].map((m) => m.map((k) => local.get(k)!).filter((v) => v !== undefined)) : []
  const lobeOf = new Map<number, number>()
  lobes.forEach((m, k) => m.forEach((i) => lobeOf.set(i, k)))
  const L = links.map((l) => ({ a: local.get(l.a)!, b: local.get(l.b)!, w: l.w * (lobeOf.get(l.a) === lobeOf.get(l.b) ? 1 : 0.35) })).filter((l) => l.a !== undefined && l.b !== undefined)
  const iters = n > 1500 ? 14 : n > 800 ? 26 : 44
  const fx = new Float32Array(n); const fy = new Float32Array(n); const fz = new Float32Array(n)
  const R2 = 14 * 14
  for (let it = 0; it < iters; it += 1) {
    const cool = 1 - it / iters
    fx.fill(0); fy.fill(0); fz.fill(0)
    for (let i = 0; i < n; i += 1) for (let j = i + 1; j < n; j += 1) { // đẩy nhau (chỉ khi gần)
      const dx = px[i] - px[j]; const dy = py[i] - py[j]; const dz = pz[i] - pz[j]
      const d2 = dx * dx + dy * dy + dz * dz
      if (d2 > R2) continue
      const d = Math.sqrt(d2) || 0.01
      const f = (1.6 / (d2 + 1.5)) * (1 / d)
      fx[i] += dx * f; fy[i] += dy * f; fz[i] += dz * f; fx[j] -= dx * f; fy[j] -= dy * f; fz[j] -= dz * f
    }
    for (const l of L) { // liên kết kéo lại gần: mạnh thì ngắn
      const dx = px[l.b] - px[l.a]; const dy = py[l.b] - py[l.a]; const dz = pz[l.b] - pz[l.a]
      const d = Math.hypot(dx, dy, dz) || 0.01
      const rest = 1.6 + (1 - l.w) * 4
      const f = (0.05 * l.w * (d - rest)) / d
      fx[l.a] += dx * f; fy[l.a] += dy * f; fz[l.a] += dz * f; fx[l.b] -= dx * f; fy[l.b] -= dy * f; fz[l.b] -= dz * f
    }
    for (const m of lob) { // kéo nhẹ về tâm kho
      if (m.length < 2) continue
      let cx = 0; let cy = 0; let cz = 0
      for (const i of m) { cx += px[i]; cy += py[i]; cz += pz[i] }
      cx /= m.length; cy /= m.length; cz /= m.length
      for (const i of m) { fx[i] += (cx - px[i]) * 0.09; fy[i] += (cy - py[i]) * 0.09; fz[i] += (cz - pz[i]) * 0.09 }
    }
    const step = 0.35 + 1.4 * cool
    for (let i = 0; i < n; i += 1) {
      fx[i] -= px[i] * 0.004; fy[i] -= py[i] * 0.004; fz[i] -= pz[i] * 0.004
      const m = Math.hypot(fx[i], fy[i], fz[i])
      const k = m > step ? step / m : 1
      px[i] += fx[i] * k; py[i] += fy[i] * k; pz[i] += fz[i] * k
    }
  }
  idx.forEach((k, i) => { nodes[k].x = px[i]; nodes[k].y = py[i]; nodes[k].z = pz[i] })
}

/** Các điểm trên đường cong bậc hai của một sợi trục (hoặc đoạn thẳng nếu không có điểm uốn). */
export function edgePoints(a: MapNode, b: MapNode, mid: [number, number, number] | undefined, n = 20): [number, number, number][] {
  if (!mid) return [[a.x, a.y, a.z], [b.x, b.y, b.z]]
  const out: [number, number, number][] = []
  for (let i = 0; i <= n; i += 1) {
    const t = i / n; const u = 1 - t
    out.push([u * u * a.x + 2 * u * t * mid[0] + t * t * b.x, u * u * a.y + 2 * u * t * mid[1] + t * t * b.y, u * u * a.z + 2 * u * t * mid[2] + t * t * b.z])
  }
  return out
}
export interface Filters { spaceIds: number[]; types: string[]; status: 'all' | 'overdue' | 'official' | 'restricted'; people: boolean; tags: boolean; colorBy: 'type' | 'status' }
export const DEFAULT_FILTERS: Filters = { spaceIds: [], types: [], status: 'all', people: false, tags: false, colorBy: 'status' }

// Đơn sắc tím theo hệ thống; chỉ tín hiệu cần chú ý mới dùng màu khác (hổ phách: quá hạn, đỏ đất: phụ thuộc một người / thiếu tài liệu)
export const C = {
  space: '#2e6b3f', spaceRisk: '#d9825b', gap: '#d9825b',
  item: '#a0ccad', itemOfficial: '#1f5130', itemOverdue: '#d97706', itemRestricted: '#183721',
  person: '#475569', tag: '#c1deca', edge: '#cae2d1', edgeTag: '#e1efe5', edgeOwner: '#cbd5e1',
}
export const TYPE_COLOR: Record<string, string> = { document: '#97c7a5', article: '#1f5130', prompt: '#c5e0cd', runbook: '#1d4429' }

export const itemColor = (it: GItem, by: Filters['colorBy']) => {
  if (by === 'type') return TYPE_COLOR[it.type] || C.item
  if (it.overdue) return C.itemOverdue
  if (it.restricted) return C.itemRestricted
  if (it.official) return C.itemOfficial
  return C.item
}

export interface Model {
  nodes: MapNode[]; edges: MapEdge[]
  byKey: Map<string, number>
  items: GItem[] // tài liệu sau lọc
  collapsed: Set<number> // lĩnh vực đang gom thành một cụm
  radius: number
  /** Chế độ phân khu (xem zoneModel.ts): quầng từng vùng, điểm nhìn của camera, số liệu để đo */
  zoned?: { halos: { id: number; center: [number, number, number]; radius: number; color: string; focus: number }[]; fit: { c: [number, number, number]; r: number; ext?: { w: number; h: number } }; level: 'all' | 'zone' | 'col' | 'module'; bundles: number; links: number }
}

const GOLD = Math.PI * (3 - Math.sqrt(5))
/** Điểm thứ i trong n điểm phân bố đều trên mặt cầu đơn vị. */
const fib = (i: number, n: number): [number, number, number] => {
  const y = n <= 1 ? 0 : 1 - (i / (n - 1)) * 2
  const rr = Math.sqrt(Math.max(0, 1 - y * y))
  const t = GOLD * i
  return [Math.cos(t) * rr, y, Math.sin(t) * rr]
}
const ballRadius = (n: number) => 4 + 2.4 * Math.cbrt(Math.max(1, n))

export function filterItems(g: Graph, f: Filters): GItem[] {
  return g.items.filter((it) =>
    (!f.spaceIds.length || f.spaceIds.includes(it.space_id)) &&
    (!f.types.length || f.types.includes(it.type)) &&
    (f.status === 'all' || (f.status === 'overdue' && it.overdue) || (f.status === 'official' && it.official) || (f.status === 'restricted' && it.restricted)))
}

/**
 * Dựng nút và cạnh. `budget`: số tài liệu tối đa vẽ riêng từng nút; quá thì gom lĩnh vực lớn nhất thành cụm (trừ lĩnh vực đang mở).
 */
export function buildModel(g: Graph, f: Filters, budget: number, expanded: Set<number>): Model {
  const items = filterItems(g, f)
  const bySpace = new Map<number, GItem[]>()
  for (const it of items) { const a = bySpace.get(it.space_id); if (a) a.push(it); else bySpace.set(it.space_id, [it]) }
  const spaces = g.spaces.filter((s) => (!f.spaceIds.length || f.spaceIds.includes(s.id)) && (bySpace.has(s.id) || s.ask_fail > 0))

  // Gom cụm: lĩnh vực lớn nhất trước, tới khi số tài liệu vẽ riêng còn trong ngân sách
  const collapsed = new Set<number>()
  let drawn = items.length
  const bigFirst = [...spaces].sort((a, b) => (bySpace.get(b.id)?.length || 0) - (bySpace.get(a.id)?.length || 0))
  for (const s of bigFirst) {
    if (drawn <= budget) break
    if (expanded.has(s.id)) continue
    const n = bySpace.get(s.id)?.length || 0
    if (n > 30) { collapsed.add(s.id); drawn -= n }
  }

  // ---- Bố cục tự nhiên: mỗi nhóm là một vùng điểm méo, dẹt hoặc dài (không phải hình cầu); các nhóm xếp trong một khối dài, dẹt
  const counts = spaces.map((s) => bySpace.get(s.id)?.length || 0)
  const rg = counts.map((n) => 4 + 2.6 * Math.cbrt(Math.max(1, n)))
  const R = spaces.length <= 1 ? 0 : Math.max(18, rg.reduce((a, b) => a + b, 0) / 2.2)
  const jr = rnd(97)
  const pos = spaces.map((_, i) => { const u = fib(i, spaces.length); return [u[0] * R * 1.5 + (jr() - 0.5) * R * 0.25, u[1] * R * 0.6 + (jr() - 0.5) * R * 0.15, u[2] * R + (jr() - 0.5) * R * 0.25] as [number, number, number] })
  for (let iter = 0; iter < 40; iter += 1) {
    let moved = false
    for (let i = 0; i < pos.length; i += 1) for (let j = i + 1; j < pos.length; j += 1) {
      const dx = pos[j][0] - pos[i][0]; const dy = pos[j][1] - pos[i][1]; const dz = pos[j][2] - pos[i][2]
      const d = Math.hypot(dx, dy, dz) || 0.01
      const need = (rg[i] + rg[j]) * 1.1 + 3
      if (d < need) {
        const push = (need - d) / 2 / d
        pos[i][0] -= dx * push; pos[i][1] -= dy * push; pos[i][2] -= dz * push
        pos[j][0] += dx * push; pos[j][1] += dy * push; pos[j][2] += dz * push
        moved = true
      }
    }
    if (!moved) break
  }
  // Chế độ module: kho nối với nhau nhiều (nhiều liên kết chéo) thì kéo lại gần, các "thùy" của bộ não nằm sát nhau theo quan hệ thật
  if (g.moduleLinks && spaces.length > 2) {
    const sIdx = new Map(spaces.map((s, i) => [s.id, i]))
    const spaceOfItem = new Map(items.map((it) => [Number(it.id), it.space_id]))
    const W = new Map<number, number>()
    for (const l of g.moduleLinks) {
      const a = sIdx.get(spaceOfItem.get(l.a) as number); const b = sIdx.get(spaceOfItem.get(l.b) as number)
      if (a === undefined || b === undefined || a === b) continue
      const k = Math.min(a, b) * 10000 + Math.max(a, b)
      W.set(k, (W.get(k) || 0) + l.weight)
    }
    for (let iter = 0; iter < 160; iter += 1) {
      const f = pos.map(() => [0, 0, 0])
      for (let i = 0; i < pos.length; i += 1) for (let j = i + 1; j < pos.length; j += 1) {
        const dx = pos[j][0] - pos[i][0]; const dy = pos[j][1] - pos[i][1]; const dz = pos[j][2] - pos[i][2]
        const d = Math.hypot(dx, dy, dz) || 0.01
        const need = (rg[i] + rg[j]) * 0.95 + 2
        const w = W.get(i * 10000 + j) || 0
        const push = d < need ? (need - d) * 0.5 : w ? -0.045 * Math.min(1, w / 8) * (d - need) : 0 // gần quá thì đẩy ra, có liên kết thì kéo lại
        f[i][0] -= (dx / d) * push; f[i][1] -= (dy / d) * push; f[i][2] -= (dz / d) * push
        f[j][0] += (dx / d) * push; f[j][1] += (dy / d) * push; f[j][2] += (dz / d) * push
      }
      for (let i = 0; i < pos.length; i += 1) for (let c = 0; c < 3; c += 1) pos[i][c] += f[i][c] - pos[i][c] * 0.004
    }
  }
  // hình dạng riêng của từng nhóm: ba bán trục lệch nhau (dài/dẹt), xoay ngẫu nhiên, viền gợn
  const shapes = spaces.map((s) => {
    const r = rnd(s.id * 131 + 7)
    const a = 0.55 + r() * 0.95; const b = 0.55 + r() * 0.95; const c = 0.55 + r() * 0.95
    const k = Math.cbrt(1 / (a * b * c))
    return { ax: a * k, ay: b * k, az: c * k, yaw: r() * Math.PI, pitch: (r() - 0.5) * 1.4, ph: [r() * 6.28, r() * 6.28, r() * 6.28] }
  })
  const SHADES = ['#41985b', '#a2cdaf', '#7f9bd6', '#a5c5af', '#8fb0c9', '#aad1b6'] // sắc tím xanh dịu, mỗi nhóm một sắc

  const nodes: MapNode[] = []
  const edges: MapEdge[] = []
  const byKey = new Map<string, number>()
  const add = (n: MapNode) => { byKey.set(n.key, nodes.length); nodes.push(n); return nodes.length - 1 }
  const itemPos = new Map<number, [number, number, number]>()

  spaces.forEach((s, si) => {
    const [cx, cy, cz] = pos[si]
    const sh = shapes[si]
    const list = bySpace.get(s.id) || []
    const warn = s.single_owner_risk ? 'owner' : s.ask_fail > 0 && s.items < 3 ? 'gap' : null
    const isCluster = collapsed.has(s.id)
    add({ key: `s${s.id}`, kind: isCluster ? 'cluster' : 'space', id: s.id, label: s.name, x: cx, y: cy, z: cz, size: isCluster ? 2 + Math.cbrt(list.length) * 0.6 : 1.4, color: warn === 'owner' ? C.spaceRisk : warn === 'gap' ? C.gap : '#3d6148', warn, spaceId: s.id })
    const shade = warn === 'owner' ? C.spaceRisk : SHADES[si % SHADES.length]
    const members: number[] = []
    const cy_ = Math.cos(sh.yaw); const sy_ = Math.sin(sh.yaw); const cp = Math.cos(sh.pitch); const sp = Math.sin(sh.pitch)
    list.forEach((it) => {
      const r = rnd(it.id * 7919 + 13)
      const z = r() * 2 - 1; const t = r() * 6.2832; const q = Math.sqrt(1 - z * z)
      const u0 = q * Math.cos(t); const u1 = q * Math.sin(t); const u2 = z
      const depth = Math.pow(r(), 0.5)
      const w = 1 + 0.3 * Math.sin(2.1 * u0 + sh.ph[0]) * Math.cos(1.7 * u1 + sh.ph[1]) + 0.2 * Math.sin(3 * u2 + sh.ph[2])
      let x = u0 * sh.ax * rg[si] * depth * w; let y = u1 * sh.ay * rg[si] * depth * w; let zz = u2 * sh.az * rg[si] * depth * w
      const x1 = x * cy_ + zz * sy_; zz = -x * sy_ + zz * cy_; x = x1 // xoay quanh trục đứng
      const y1 = y * cp - zz * sp; zz = y * sp + zz * cp; y = y1 // nghiêng
      const p: [number, number, number] = [cx + x, cy + y, cz + zz]
      itemPos.set(it.id, p)
      if (isCluster) return
      members.push(add({ key: `i${it.id}`, kind: 'item', id: it.id, label: it.title, x: p[0], y: p[1], z: p[2], size: g.moduleLinks ? 0.42 : 0.55 + Math.min(0.7, Math.sqrt(it.views) * 0.07), color: shade, warn: it.overdue ? 'overdue' : null, spaceId: s.id }))
    })
    // Trong nhóm: mỗi điểm nối bằng đường thẳng mảnh tới 2 điểm gần nhất (nhóm quá lớn thì chỉ xét một đoạn lân cận)
    // Chế độ module có liên kết thật thì không vẽ đường "gần nhau" giả: chỉ vẽ liên kết từ dữ liệu
    const seenPair = new Set<number>()
    const cap = members.length > 320 ? 24 : members.length
    for (let m = 0; m < (g.moduleLinks ? 0 : members.length); m += 1) {
      const A = nodes[members[m]]
      const cand: [number, number][] = []
      const lo = members.length > 320 ? Math.max(0, m - cap) : 0
      const hi = members.length > 320 ? Math.min(members.length, m + cap) : members.length
      for (let qd = lo; qd < hi; qd += 1) {
        if (qd === m) continue
        const B = nodes[members[qd]]
        cand.push([(A.x - B.x) ** 2 + (A.y - B.y) ** 2 + (A.z - B.z) ** 2, qd])
      }
      cand.sort((x2, y2) => x2[0] - y2[0])
      for (const [, qd] of cand.slice(0, 2)) {
        const key = Math.min(m, qd) * 100000 + Math.max(m, qd)
        if (seenPair.has(key)) continue
        seenPair.add(key)
        edges.push({ a: members[m], b: members[qd], kind: 'near' })
      }
    }
  })

  // Liên kết giữa module (từ dữ liệu, không bịa): xếp lại vị trí theo liên kết rồi vẽ; quá nhiều thì bỏ liên kết yếu nhất
  if (g.moduleLinks) {
    const drawn = [...g.moduleLinks].sort((x, y) => y.weight - x.weight).slice(0, MAX_LINKS_DRAWN)
      .map((l) => ({ a: byKey.get(`i${l.a}`), b: byKey.get(`i${l.b}`), w: l.weight, k: l.kind }))
      .filter((l): l is { a: number; b: number; w: number; k: string } => l.a !== undefined && l.b !== undefined)
    const lobes = new Map<number, number[]>()
    const idx: number[] = []
    nodes.forEach((nd, i) => { if (nd.kind === 'item') { idx.push(i); const a = lobes.get(nd.spaceId ?? -1) || []; a.push(i); lobes.set(nd.spaceId ?? -1, a) } })
    relaxByLinks(nodes, idx, lobes, drawn)
    nodes.forEach((nd, i) => { // tên kho đặt ở tâm các chấm của kho
      if (nd.kind !== 'space') return
      const m = lobes.get(nd.id) || []
      if (!m.length) return
      nd.x = m.reduce((a, k) => a + nodes[k].x, 0) / m.length; nd.y = m.reduce((a, k) => a + nodes[k].y, 0) / m.length; nd.z = m.reduce((a, k) => a + nodes[k].z, 0) / m.length
      void i
    })
    for (const l of drawn) edges.push({ a: l.a, b: l.b, kind: 'link', w: l.w, lk: l.k })
  }

  // Sợi trục giữa các lĩnh vực: chỉ nối những cặp có nhiều thẻ chung (mạnh nhất, tối đa 2 sợi mỗi lĩnh vực)
  if (!g.moduleLinks) {
    const spaceOfItem = new Map(items.map((it) => [it.id, it.space_id]))
    const perTag = new Map<number, Map<number, number>>()
    for (const [iid, tid] of g.item_tags) {
      const sp = spaceOfItem.get(iid)
      if (sp === undefined) continue
      let m = perTag.get(tid)
      if (!m) { m = new Map(); perTag.set(tid, m) }
      m.set(sp, (m.get(sp) || 0) + 1)
    }
    const pair = new Map<string, number>()
    for (const m of perTag.values()) {
      const ks = [...m.entries()]
      for (let i = 0; i < ks.length; i += 1) for (let j = i + 1; j < ks.length; j += 1) {
        const a = Math.min(ks[i][0], ks[j][0]); const b = Math.max(ks[i][0], ks[j][0])
        pair.set(`${a}:${b}`, (pair.get(`${a}:${b}`) || 0) + Math.min(ks[i][1], ks[j][1]))
      }
    }
    // cùng người giữ: hai lĩnh vực cùng một người giữ nhiều tài liệu thì có liên quan
    const perOwner = new Map<number, Map<number, number>>()
    for (const it of items) { let m = perOwner.get(it.owner_id); if (!m) { m = new Map(); perOwner.set(it.owner_id, m) } m.set(it.space_id, (m.get(it.space_id) || 0) + 1) }
    for (const m of perOwner.values()) {
      const ks = [...m.entries()].filter(([, c]) => c >= 3)
      for (let i = 0; i < ks.length; i += 1) for (let j = i + 1; j < ks.length; j += 1) {
        const a = Math.min(ks[i][0], ks[j][0]); const b = Math.max(ks[i][0], ks[j][0])
        pair.set(`${a}:${b}`, (pair.get(`${a}:${b}`) || 0) + Math.min(ks[i][1], ks[j][1]) * 0.4)
      }
    }
    const bySp = new Map<number, [number, number, number][]>()
    for (const [k, w] of pair) {
      const [a, b] = k.split(':').map(Number)
      if (w < 2 || !byKey.has(`s${a}`) || !byKey.has(`s${b}`)) continue
      for (const [x, y] of [[a, b], [b, a]]) { const l = bySp.get(x) || []; l.push([y, w, x]); bySp.set(x, l) }
    }
    const chosen = new Set<string>()
    for (const l of bySp.values()) for (const [y, , x] of l.sort((p, q) => q[1] - p[1]).slice(0, 1)) chosen.add(`${Math.min(x, y)}:${Math.max(x, y)}`)
    for (const k of chosen) {
      const [a, b] = k.split(':').map(Number)
      const ia = byKey.get(`s${a}`)!; const ib = byKey.get(`s${b}`)!
      const A = nodes[ia]; const B = nodes[ib]
      const mx = (A.x + B.x) / 2; const my = (A.y + B.y) / 2; const mz = (A.z + B.z) / 2
      const d = Math.hypot(A.x - B.x, A.y - B.y, A.z - B.z)
      const ml = Math.hypot(mx, my, mz)
      const [ox, oy, oz] = ml > 1 ? [mx / ml, my / ml, mz / ml] : [0, 1, 0]
      edges.push({ a: ia, b: ib, kind: 'axon', w: pair.get(k) || 1 })
    }
  }

  // Người giữ và thẻ: ở trọng tâm các tài liệu của họ, đẩy ra ngoài một chút để không lẫn vào khối
  // Đặt trên vỏ ngoài khối tài liệu, theo hướng trọng tâm (để nằm gần các lĩnh vực mình nối tới); trọng tâm ở gốc thì rải đều
  let shell = 0
  for (const p of itemPos.values()) shell = Math.max(shell, Math.hypot(p[0], p[1], p[2]))
  let outerSeq = 0
  const placeOuter = (pts: [number, number, number][], push: number): [number, number, number] => {
    let x = 0; let y = 0; let z = 0
    for (const p of pts) { x += p[0]; y += p[1]; z += p[2] }
    x /= pts.length || 1; y /= pts.length || 1; z /= pts.length || 1
    let d = Math.hypot(x, y, z)
    if (d < shell * 0.25) { const u = fib(outerSeq % 64, 64); outerSeq += 7; x = u[0]; y = u[1]; z = u[2]; d = 1 }
    const r = Math.max(d + push, shell + push)
    return [(x / d) * r, (y / d) * r, (z / d) * r]
  }
  if (f.people) {
    const mine = new Map<number, GItem[]>()
    for (const it of items) { const a = mine.get(it.owner_id); if (a) a.push(it); else mine.set(it.owner_id, [it]) }
    for (const p of g.people) {
      const list = mine.get(p.id)
      if (!list || !list.length) continue
      const at = placeOuter(list.map((it) => itemPos.get(it.id)!).filter(Boolean), 12)
      const pIdx = add({ key: `p${p.id}`, kind: 'person', id: p.id, label: p.name || 'Người dùng', x: at[0], y: at[1], z: at[2], size: 0.9 + Math.cbrt(list.length) * 0.35, color: C.person })
      // người giữ nối tới lĩnh vực (gom) hoặc từng tài liệu
      const seen = new Set<number>()
      for (const it of list) {
        const t = collapsed.has(it.space_id) ? byKey.get(`s${it.space_id}`) : byKey.get(`i${it.id}`)
        if (t === undefined || seen.has(t)) continue
        seen.add(t)
        edges.push({ a: pIdx, b: t, kind: 'owner' })
      }
    }
  }
  if (f.tags) {
    const itemById = new Map(items.map((it) => [it.id, it]))
    const shown = itemById
    const byTag = new Map<number, number[]>()
    for (const [iid, tid] of g.item_tags) if (shown.has(iid)) { const a = byTag.get(tid); if (a) a.push(iid); else byTag.set(tid, [iid]) }
    for (const t of g.tags) {
      const list = byTag.get(t.id)
      if (!list || list.length < 2) continue
      const at = placeOuter(list.map((id) => itemPos.get(id)!).filter(Boolean), 6)
      const tIdx = add({ key: `t${t.id}`, kind: 'tag', id: t.id, label: `#${t.name}`, x: at[0], y: at[1], z: at[2], size: 0.5 + Math.cbrt(list.length) * 0.22, color: C.tag })
      const seen = new Set<number>()
      for (const iid of list) {
        const it = itemById.get(iid)
        const target = it && collapsed.has(it.space_id) ? byKey.get(`s${it.space_id}`) : byKey.get(`i${iid}`)
        if (target === undefined || seen.has(target)) continue
        seen.add(target)
        edges.push({ a: tIdx, b: target, kind: 'tag' })
      }
    }
  }
  const radius = Math.max(20, ...nodes.map((n) => Math.hypot(n.x, n.y, n.z) + n.size))
  return { nodes, edges, byKey, items, collapsed, radius }
}

/** Máy có nên dùng chế độ danh sách mặc định: không WebGL, màn hình hẹp, hoặc máy yếu. */
export function webglOk(): boolean {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch { return false }
}
export function lowPower(): boolean {
  const nav = navigator as Navigator & { deviceMemory?: number }
  return (nav.hardwareConcurrency || 4) <= 2 || (nav.deviceMemory || 4) <= 2
}
export const prefersReducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
