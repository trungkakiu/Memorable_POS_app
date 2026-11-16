// Bộ não tri thức theo PHÂN KHU: module -> kho -> phân khu (vùng chủ đề lớn, tính ở máy chủ, GET /knowledge-modules/map -> zones).
// Mục tiêu là dễ nhìn: mỗi phân khu là một "thùy" riêng, có khoảng trống giữa các thùy; dây nối khử rối theo mức xem:
//   toàn cảnh      : không vẽ liên kết từng module, chỉ vài BÓ dây gộp giữa các phân khu (độ dày theo số liên kết)
//   một phân khu   : chỉ liên kết mạnh bên trong vùng (tối đa MAX_ZONE_LINKS), liên kết ra ngoài gộp thành vài bó
//   một kho        : liên kết của kho đó
//   một module     : tối đa 6 liên kết của module, có nhãn loại liên kết
// Bố cục tính một lần, tất định (không phụ thuộc mức xem) nên chuyển mức xem không làm các chấm nhảy chỗ.
import { LINK_LABEL, type MapEdge, type MapNode, type MLinkLite, type ModuleLike, type Model } from './model'

type V3 = [number, number, number]
export interface ZoneGeo { id: number; label: string; size: number; color: string; center: V3; radius: number; cols: number[]; collections: number }
export interface ColGeo { id: number; zone: number; name: string; size: number; center: V3; radius: number }
export interface ZoneLayout {
  zones: ZoneGeo[]; cols: Map<number, ColGeo>; pos: Map<number, V3>
  zoneOf: Map<number, number>; colOf: Map<number, number>; radius: number
  /** Cặp vùng -> số liên kết, tổng độ mạnh (để vẽ bó dây) */
  pairs: { a: number; b: number; n: number; w: number }[]
  byZone: Map<number, ZoneGeo>
}
export interface Nav { zone: number | null; col: number | null }

export const MAX_ZONE_LINKS = 150
export const MAX_COL_LINKS = 120
export const MAX_BUNDLES_ALL = 9
export const MAX_BUNDLES_ZONE = 6
export const MAX_MODULE_LINKS = 6
/** Loại liên kết mạnh, bật sẵn; các loại còn lại người xem tự bật */
export const STRONG_KINDS = ['sequence', 'refers']
export const ALL_KINDS = ['sequence', 'refers', 'same_entity', 'similar', 'same_topic']
export const ZONE_COLORS = ['#6f63d8', '#4f86cf', '#9a6ccb', '#3f9bb0', '#8087dc', '#b574b8', '#5f9ac2', '#7a70b8', '#4aa39b']
/** Khóa nút của kho: kho thật theo mã; module chưa xếp kho trong một vùng thì mã âm riêng của vùng, nhưng khóa hiển thị chung là s-1 */
export const noColId = (zone: number) => -(zone + 1)
export const colKey = (id: number) => `s${id < 0 ? -1 : id}`

const rnd = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296 }
const GOLD = Math.PI * (3 - Math.sqrt(5))
const fib = (i: number, n: number): V3 => {
  const y = n <= 1 ? 0 : 1 - (i / (n - 1)) * 2
  const rr = Math.sqrt(Math.max(0, 1 - y * y))
  return [Math.cos(GOLD * i) * rr, y, Math.sin(GOLD * i) * rr]
}
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const len = (a: V3) => Math.hypot(a[0], a[1], a[2])

/**
 * Bố trí module trong MỘT kho theo luồng liên kết (thay cho vòng tròn ngẫu nhiên): xếp ban đầu theo chuỗi "Bước kế tiếp" trên đường xoắn ốc,
 * rồi chạy Fruchterman-Reingold nhỏ trên mặt phẳng nằm ngang (tất định, không dùng số ngẫu nhiên) để module nối với nhau nằm gần nhau, giảm dây chéo.
 * Trả vị trí tương đối so với tâm kho, vừa trong bán kính R.
 */
export function layoutCol(ids: number[], ls: MLinkLite[], R: number): Map<number, V3> {
  const n = ids.length
  const out = new Map<number, V3>()
  if (n === 1) { out.set(ids[0], [0, 0, 0]); return out }
  const idx = new Map(ids.map((id, i) => [id, i]))
  const E: { a: number; b: number; w: number }[] = []
  const seq: number[][] = ids.map(() => [])
  for (const l of ls) {
    const a = idx.get(l.a); const b = idx.get(l.b)
    if (a === undefined || b === undefined || a === b) continue
    E.push({ a, b, w: (l.kind === 'sequence' ? 1.6 : l.kind === 'refers' ? 1 : 0.5) * (0.5 + l.weight) })
    if (l.kind === 'sequence') { seq[a].push(b); seq[b].push(a) }
  }
  // thứ tự theo chuỗi: bắt đầu từ đầu mút chuỗi, đi theo "bước kế tiếp"
  const seen = new Array<boolean>(n).fill(false)
  const order: number[] = []
  const starts = [...Array(n).keys()].sort((x, y) => seq[x].length - seq[y].length || x - y)
  for (const st of starts) {
    if (seen[st]) continue
    const q = [st]; seen[st] = true
    while (q.length) { const u = q.shift() as number; order.push(u); for (const v of seq[u].sort((a, b) => a - b)) if (!seen[v]) { seen[v] = true; q.push(v) } }
  }
  const X = new Float64Array(n); const Z = new Float64Array(n)
  order.forEach((u, i) => { const r = Math.sqrt((i + 0.5) / n) * R * 0.9; const a = i * GOLD; X[u] = Math.cos(a) * r; Z[u] = Math.sin(a) * r })
  const k = (R * 1.5) / Math.sqrt(n)
  const iters = n > 150 ? 90 : 170
  const dx = new Float64Array(n); const dz = new Float64Array(n)
  for (let it = 0; it < iters; it += 1) {
    const temp = R * 0.25 * (1 - it / iters) + 0.02
    dx.fill(0); dz.fill(0)
    for (let i = 0; i < n; i += 1) for (let j = i + 1; j < n; j += 1) {
      let vx = X[i] - X[j]; let vz = Z[i] - Z[j]
      let d = Math.hypot(vx, vz)
      if (d < 0.01) { vx = 0.01 * ((i % 3) - 1 || 1); vz = 0.01 * ((j % 3) - 1 || -1); d = Math.hypot(vx, vz) }
      const f = (k * k) / d
      dx[i] += (vx / d) * f; dz[i] += (vz / d) * f; dx[j] -= (vx / d) * f; dz[j] -= (vz / d) * f
    }
    for (const e of E) {
      const vx = X[e.a] - X[e.b]; const vz = Z[e.a] - Z[e.b]
      const d = Math.hypot(vx, vz) || 0.01
      const f = (d * d * e.w) / k
      dx[e.a] -= (vx / d) * f; dz[e.a] -= (vz / d) * f; dx[e.b] += (vx / d) * f; dz[e.b] += (vz / d) * f
    }
    for (let i = 0; i < n; i += 1) {
      dx[i] -= X[i] * 0.35; dz[i] -= Z[i] * 0.35 // hút nhẹ về tâm để cụm gọn
      const d = Math.hypot(dx[i], dz[i]) || 0.01
      const m = Math.min(d, temp)
      X[i] += (dx[i] / d) * m; Z[i] += (dz[i] / d) * m
    }
  }
  let mx = 0.01
  for (let i = 0; i < n; i += 1) mx = Math.max(mx, Math.hypot(X[i], Z[i]))
  const sc = (R * 0.92) / mx
  // độ cao theo thứ tự trong chuỗi "bước kế tiếp" (bước sau cao hơn) cộng nhiễu tất định nhỏ: kho là một khối, không dẹt
  const rank = new Array<number>(n).fill(0); order.forEach((u, r) => { rank[u] = r })
  ids.forEach((id, i) => { out.set(id, [X[i] * sc, ((rank[i] / Math.max(1, n - 1)) - 0.5) * R * 0.75 + ((((id * 2654435761) >>> 0) % 1000) / 1000 - 0.5) * R * 0.2, Z[i] * sc]) })
  return out
}

/** Bán kính đám mây của một phân khu theo số module: r = 1,6·n^0,7 (vùng 107 module to khoảng 2,4 lần vùng 31), có tối thiểu và tối đa. */
export const cloudRadius = (modules: number) => Math.min(46, Math.max(7, 1.6 * Math.pow(Math.max(1, modules), 0.7)))

/** Bố cục ba tầng: kho xếp gọn trong vùng, vùng tách nhau trong một khối dẹt như các thùy não; module là cụm tròn quanh tâm kho. */
export function layoutZones(md: ModuleLike): ZoneLayout | null {
  const zs = md.zones
  if (!zs || !zs.length || md.modules.some((m) => m.zone === undefined)) return null
  const colName = new Map(md.collections.map((c) => [c.id, c.name]))
  const zoneOf = new Map(md.modules.map((m) => [m.id, m.zone as number]))
  const colOf = new Map(md.modules.map((m) => [m.id, m.collection_id ?? noColId(m.zone as number)]))
  // module theo (vùng, kho)
  const members = new Map<number, number[]>()
  for (const m of md.modules) { const k = colOf.get(m.id)!; const a = members.get(k); if (a) a.push(m.id); else members.set(k, [m.id]) }
  // trọng số kho-kho (để kho nối nhiều nằm gần nhau trong vùng)
  const cw = new Map<string, number>()
  const zw = new Map<string, { n: number; w: number }>()
  for (const l of md.links || []) {
    const ca = colOf.get(l.a); const cb = colOf.get(l.b); const za = zoneOf.get(l.a); const zb = zoneOf.get(l.b)
    if (ca === undefined || cb === undefined || za === undefined || zb === undefined) continue
    if (ca !== cb) { const k = `${Math.min(ca, cb)}:${Math.max(ca, cb)}`; cw.set(k, (cw.get(k) || 0) + l.weight) }
    if (za !== zb) { const k = `${Math.min(za, zb)}:${Math.max(za, zb)}`; const o = zw.get(k) || { n: 0, w: 0 }; o.n += 1; o.w += l.weight; zw.set(k, o) }
  }

  const cols = new Map<number, ColGeo>()
  const zones: ZoneGeo[] = []
  const rc = (n: number) => 1 + 1.75 * Math.cbrt(n)
  zs.forEach((z, zi) => {
    const mine = [...members.entries()].filter(([c]) => zoneOf.get(members.get(c)![0]) === z.id).sort((a, b) => b[1].length - a[1].length || a[0] - b[0])
    const rs = mine.map(([, ids]) => rc(ids.length))
    const guess = 1.15 * Math.cbrt(rs.reduce((a, r) => a + r ** 3, 0)) * 1.25
    const p: V3[] = mine.map((_, i) => { const u = fib(i, mine.length); return [u[0] * guess, u[1] * guess * 0.8, u[2] * guess] })
    for (let it = 0; it < 220; it += 1) {
      for (let i = 0; i < p.length; i += 1) for (let j = i + 1; j < p.length; j += 1) {
        const dx = p[j][0] - p[i][0]; const dy = (p[j][1] - p[i][1]) * 1.15; const dz = p[j][2] - p[i][2]
        const d = Math.hypot(dx, dy, dz) || 0.01
        const need = (rs[i] + rs[j]) * 1.3 + 3
        const w = cw.get(`${Math.min(mine[i][0], mine[j][0])}:${Math.max(mine[i][0], mine[j][0])}`) || 0
        const f = d < need ? (need - d) * 0.5 : w ? -Math.min(0.06, 0.012 * w) * (d - need) : 0
        const k = f / d
        p[i][0] -= dx * k; p[i][1] -= (dy / 1.15) * k; p[i][2] -= dz * k
        p[j][0] += dx * k; p[j][1] += (dy / 1.15) * k; p[j][2] += dz * k
      }
      for (const q of p) { q[0] *= 0.985; q[1] *= 0.99; q[2] *= 0.985 }
    }
    let radius = 4
    mine.forEach(([c], i) => { radius = Math.max(radius, len(p[i]) + rs[i]) })
    radius = Math.max(radius, cloudRadius(z.size)) // vùng nhiều module có đám mây to hơn; khoảng cách giữa các vùng tự giãn theo bán kính này
    const colIds = mine.map(([c], i) => {
      const first = md.modules.find((m) => colOf.get(m.id) === c)
      cols.set(c, { id: c, zone: z.id, name: c < 0 ? 'Chưa xếp kho' : colName.get(c) || (first ? 'Kho kiến thức' : ''), size: mine[i][1].length, center: p[i], radius: rs[i] })
      return c
    })
    zones.push({ id: z.id, label: z.label, size: z.size, color: ZONE_COLORS[zi % ZONE_COLORS.length], center: [0, 0, 0], radius, cols: colIds, collections: colIds.filter((c) => c > 0).length })
  })

  // Vùng: khối dẹt, vùng nối nhiều thì gần nhau nhưng luôn có khoảng trống giữa các thùy
  const R = zones.map((z) => z.radius)
  const S = Math.sqrt(R.reduce((a, r) => a + r * r, 0)) * 1.25
  const P: V3[] = zones.map((_, i) => { const u = fib(i, zones.length); return [u[0] * S * 1.7, u[1] * S * 0.12, u[2] * S * 0.65] })
  const zi = new Map(zones.map((z, i) => [z.id, i]))
  const maxN = Math.max(1, ...[...zw.values()].map((v) => v.n))
  for (let it = 0; it < 500; it += 1) {
    for (let i = 0; i < P.length; i += 1) for (let j = i + 1; j < P.length; j += 1) {
      const dx = P[j][0] - P[i][0]; const dy = P[j][1] - P[i][1]; const dz = P[j][2] - P[i][2]
      const d = Math.hypot(dx, dy, dz) || 0.01
      const need = (R[i] + R[j]) * 1.15 + 24
      const v = zw.get(`${Math.min(zones[i].id, zones[j].id)}:${Math.max(zones[i].id, zones[j].id)}`)
      const f = d < need ? (need - d) * 0.6 : v ? -0.012 * Math.min(1, v.n / maxN + 0.1) * (d - need) : 0
      const k = f / d
      P[i][0] -= dx * k; P[i][1] -= dy * k; P[i][2] -= dz * k
      P[j][0] += dx * k; P[j][1] += dy * k; P[j][2] += dz * k
    }
    for (const q of P) { q[0] *= 0.9995; q[1] *= 0.85; q[2] *= 0.9995 }
  }
  const cen = P.reduce((a, q) => add(a, q), [0, 0, 0] as V3).map((x) => x / P.length) as V3
  // các vùng ở độ cao khác nhau (tất định theo thứ tự), không cùng một mặt phẳng
  zones.forEach((z, i) => { z.center = [P[i][0] - cen[0], P[i][1] - cen[1] + (((i * 5) % 7) - 3) / 3 * z.radius * 0.45, P[i][2] - cen[2]] })
  void zi

  // Vị trí module: cụm tròn quanh tâm kho (tâm kho tính theo tâm vùng), đủ chỗ, không chồng
  const pos = new Map<number, V3>()
  const byZone = new Map(zones.map((z) => [z.id, z]))
  for (const c of cols.values()) {
    const z = byZone.get(c.zone)!
    c.center = add(z.center, c.center)
  }
  const linksByCol = new Map<number, MLinkLite[]>()
  for (const l of md.links || []) { const ca = colOf.get(l.a); if (ca !== undefined && ca === colOf.get(l.b)) { const a = linksByCol.get(ca); if (a) a.push(l); else linksByCol.set(ca, [l]) } }
  for (const [cid, ids] of members) {
    const c = cols.get(cid)!
    const sorted = [...ids].sort((a, b) => a - b)
    const rel = layoutCol(sorted, linksByCol.get(cid) || [], c.radius)
    for (const id of sorted) { const o = rel.get(id)!; pos.set(id, [c.center[0] + o[0], c.center[1] + o[1], c.center[2] + o[2]]) }
  }
  const radius = Math.max(20, ...zones.map((z) => len(z.center) + z.radius))
  const pairs = [...zw.entries()].map(([k, v]) => { const [a, b] = k.split(':').map(Number); return { a, b, n: v.n, w: v.w } }).sort((x, y) => y.n - x.n || y.w - x.w || x.a - y.a || x.b - y.b)
  return { zones, cols, pos, zoneOf, colOf, radius, pairs, byZone }
}

/** Điểm trên mặt khối của vùng, theo hướng tới `toward` (đầu bó dây tách khỏi nhãn ở giữa vùng). */
const onSurface = (c: V3, r: number, toward: V3): V3 => {
  const d: V3 = [toward[0] - c[0], toward[1] - c[1], toward[2] - c[2]]
  const l = len(d) || 1
  return [c[0] + (d[0] / l) * r * 0.85, c[1] + (d[1] / l) * r * 0.85, c[2] + (d[2] / l) * r * 0.85]
}
/** Điểm uốn của bó dây: kéo về phía tâm khối để các bó đi chung một "đường trục", không chéo qua giữa các vùng. */
const bendPoint = (a: V3, b: V3, pull: number): V3 => [((a[0] + b[0]) / 2) * pull, ((a[1] + b[1]) / 2) * pull, ((a[2] + b[2]) / 2) * pull]
const bez = (a: V3, m: V3, b: V3, t: number): V3 => { const u = 1 - t; return [u * u * a[0] + 2 * u * t * m[0] + t * t * b[0], u * u * a[1] + 2 * u * t * m[1] + t * t * b[1], u * u * a[2] + 2 * u * t * m[2] + t * t * b[2]] }
/** Uốn bó dây vòng qua các vùng khác: nếu đường cong chui vào khối của vùng nào (ngoài hai đầu), đẩy điểm uốn ra xa tâm vùng đó. */
export function steerAround(a: V3, b: V3, start: V3, obstacles: { c: V3; r: number }[], flat = false): V3 {
  let m = start
  for (let it = 0; it < 14; it += 1) {
    let worst = 0; let push: V3 = [0, 0, 0]
    for (let k = 1; k < 12; k += 1) {
      const p = bez(a, m, b, k / 12)
      for (const o of obstacles) {
        const d: V3 = [p[0] - o.c[0], (p[1] - o.c[1]) / 0.8, p[2] - o.c[2]]
        const dl = len(d)
        const pen = o.r * 0.95 - dl
        if (pen > worst) { worst = pen; const l = dl || 1; push = [d[0] / l, flat ? 0 : d[1] / l * 0.8, d[2] / l] }
      }
    }
    if (worst <= 0) break
    m = [m[0] + push[0] * worst * 1.6, m[1] + push[1] * worst * 1.6, m[2] + push[2] * worst * 1.6]
  }
  return m
}

export interface ZoneBuild { model: Model; links: number; bundles: number }

/** Dựng mô hình vẽ theo mức xem. `sel`: module đang chọn; `kinds`: loại liên kết đang bật. */
export function buildZoneModel(md: ModuleLike, L: ZoneLayout, nav: Nav, sel: number | null, kinds: Set<string>): Model {
  const nodes: MapNode[] = []
  const edges: MapEdge[] = []
  const byKey = new Map<string, number>()
  const push = (n: MapNode) => { byKey.set(n.key, nodes.length); nodes.push(n); return nodes.length - 1 }
  const links = md.links || []
  const zoneOf = L.zoneOf; const colOf = L.colOf
  const selMod = sel !== null ? md.modules.find((m) => m.id === sel) : undefined
  const zoneId = selMod ? (selMod.zone as number) : nav.zone
  const colId = selMod ? (colOf.get(selMod.id) as number) : nav.col
  const level: 'all' | 'zone' | 'col' | 'module' = selMod ? 'module' : colId !== null && colId !== undefined ? 'col' : zoneId !== null ? 'zone' : 'all'

  // ---- chấm module
  const mod = new Map<number, number>()
  for (const m of md.modules) {
    const z = zoneOf.get(m.id)!; const c = colOf.get(m.id)!
    const p = L.pos.get(m.id)!
    const zg = L.byZone.get(z)!
    let alpha = 0.95; let size = 0.58
    if (level === 'zone') { alpha = z === zoneId ? 1 : 0.1; size = z === zoneId ? 0.5 : 0.32 }
    else if (level === 'col') { alpha = z === zoneId ? (c === colId ? 1 : 0.3) : 0.07; size = c === colId ? 0.58 : 0.4 }
    else if (level === 'module') { alpha = z === zoneId ? 0.35 : 0.08; size = 0.4 }
    mod.set(m.id, push({ key: `i${m.id}`, kind: 'item', id: m.id, label: m.title, x: p[0], y: p[1], z: p[2], size, color: zg.color, spaceId: c < 0 ? -1 : c, alpha }))
  }
  // module đang chọn và module nối với nó luôn rõ
  const nbOfSel: { l: MLinkLite; other: number }[] = []
  if (selMod) {
    for (const l of links) { if (l.a === selMod.id) nbOfSel.push({ l, other: l.b }); else if (l.b === selMod.id) nbOfSel.push({ l, other: l.a }) }
    nbOfSel.sort((x, y) => y.l.weight - x.l.weight || x.other - y.other)
    nbOfSel.length = Math.min(nbOfSel.length, MAX_MODULE_LINKS)
    for (const { other } of nbOfSel) { const n = nodes[mod.get(other)!]; n.alpha = 1; n.size = 0.6 }
    const n = nodes[mod.get(selMod.id)!]; n.alpha = 1; n.size = 0.8
  }

  // ---- nhãn vùng (luôn có): vùng đang mở rõ, vùng khác mờ
  for (const z of L.zones) {
    const focus = level === 'all' || z.id === zoneId
    push({ key: `z${z.id}`, kind: 'zone', id: z.id, label: `${z.label} · ${z.size}`, x: z.center[0], y: z.center[1], z: z.center[2] - z.radius * 0.8, size: Math.max(2.4, z.radius * 0.28), color: z.color, alpha: 0, prio: focus ? 100 : 60, dim: !focus })
  }
  // ---- nhãn kho: chỉ khi đã mở một vùng
  if (zoneId !== null) {
    for (const cid of L.byZone.get(zoneId)?.cols || []) {
      const c = L.cols.get(cid)!
      if (c.size < 2 && cid !== colId) continue
      push({ key: colKey(cid), kind: 'space', id: cid < 0 ? -1 : cid, label: `${c.name} · ${c.size}`, x: c.center[0], y: c.center[1], z: c.center[2] - c.radius * 1.02, size: 0.6, color: '#5b4aa8', alpha: 0, spaceId: cid < 0 ? -1 : cid, prio: cid === colId ? 90 : 20 + c.size, dim: colId !== null && cid !== colId })
    }
  }

  // ---- dây
  const bundles: { a: number; b: number; n: number; w: number; from: V3; to: V3 }[] = []
  const addBundle = (za: V3, ra: number, zb: V3, rb: number, n: number, w: number, nameA: number | string, nameB: number | string, obst: { c: V3; r: number }[], label = true, flat = false) => {
    // flat: bó giữa hai kho cùng phân khu, nằm sát mặt phẳng các cụm, chỉ uốn nhẹ sang bên (≤ 15% độ dài)
    const dd: V3 = [zb[0] - za[0], 0, zb[2] - za[2]]; const L2 = Math.hypot(dd[0], dd[2]) || 1
    let mid: V3 = flat ? [(za[0] + zb[0]) / 2 - (dd[2] / L2) * 0.15 * L2, (za[1] + zb[1]) / 2, (za[2] + zb[2]) / 2 + (dd[0] / L2) * 0.15 * L2] : bendPoint(za, zb, 0.55)
    let a = onSurface(za, ra, mid); let b = onSurface(zb, rb, mid)
    // tránh chui qua tâm các vùng khác (không tính hai đầu)
    mid = steerAround(a, b, mid, obst, flat)
    a = onSurface(za, ra, mid); b = onSurface(zb, rb, mid)
    const ia = push({ key: `ba${nameA}-${nameB}`, kind: 'edge', id: 0, label: '', x: a[0], y: a[1], z: a[2], size: 0, color: '#fff', alpha: 0 })
    const ib = push({ key: `bb${nameA}-${nameB}`, kind: 'edge', id: 0, label: '', x: b[0], y: b[1], z: b[2], size: 0, color: '#fff', alpha: 0 })
    push({ key: `bc${nameA}-${nameB}`, kind: 'edge', id: 0, label: label ? `${n}` : '', x: 0.25 * a[0] + 0.5 * mid[0] + 0.25 * b[0], y: 0.25 * a[1] + 0.5 * mid[1] + 0.25 * b[1], z: 0.25 * a[2] + 0.5 * mid[2] + 0.25 * b[2], size: 0, color: '#fff', alpha: 0, prio: 40 })
    edges.push({ a: ia, b: ib, kind: 'bundle', mid, n, w })
    bundles.push({ a: ia, b: ib, n, w, from: a, to: b })
  }
  const zoneObst = (skip: number[]) => L.zones.filter((z) => !skip.includes(z.id)).map((z) => ({ c: z.center, r: z.radius }))
  const zonePairsOf = (z: number | null) => L.pairs.filter((p) => z === null || p.a === z || p.b === z)
  let nLinks = 0
  if (level === 'all') {
    // chỉ các bó mạnh nhất, vùng nào cũng giữ ít nhất bó mạnh nhất của nó
    const pick = new Set<string>()
    const top = zonePairsOf(null).filter((p) => p.n >= 3)
    top.slice(0, MAX_BUNDLES_ALL).forEach((p) => pick.add(`${p.a}:${p.b}`))
    for (const z of L.zones) { const best = top.find((p) => p.a === z.id || p.b === z.id); if (best) pick.add(`${best.a}:${best.b}`) }
    for (const p of top) {
      if (!pick.has(`${p.a}:${p.b}`)) continue
      const A = L.byZone.get(p.a)!; const B = L.byZone.get(p.b)!
      addBundle(A.center, A.radius, B.center, B.radius, p.n, p.w, p.a, p.b, zoneObst([p.a, p.b]))
    }
  } else if (level === 'zone' || level === 'col') {
    const Z = L.byZone.get(zoneId as number)!
    // liên kết trong vùng: chỉ loại đang bật, mạnh nhất trước, kho đã chọn thì chỉ liên kết của kho đó
    const inZone = links.filter((l) => zoneOf.get(l.a) === zoneId && zoneOf.get(l.b) === zoneId && kinds.has(l.kind))
    // trong cùng một kho: vẽ từng dây (loại mạnh, mảnh, mờ); kho đã chọn thì chỉ dây của kho đó
    const same = inZone.filter((l) => colOf.get(l.a) === colOf.get(l.b) && (level === 'zone' || colOf.get(l.a) === colId))
    same.sort((x, y) => y.weight - x.weight || Math.min(x.a, x.b) - Math.min(y.a, y.b) || Math.max(x.a, x.b) - Math.max(y.a, y.b))
    const cap = level === 'col' ? MAX_COL_LINKS : MAX_ZONE_LINKS
    for (const l of same.slice(0, cap)) { edges.push({ a: mod.get(l.a)!, b: mod.get(l.b)!, kind: 'link', w: l.weight, lk: l.kind }); nLinks += 1 }
    // giữa hai kho khác nhau: KHÔNG vẽ từng dây module, gộp thành MỘT bó cong giữa tâm hai kho, có số đếm
    const cp = new Map<string, { a: number; b: number; n: number; w: number }>()
    for (const l of inZone) {
      const ca = colOf.get(l.a) as number; const cb = colOf.get(l.b) as number
      if (ca === cb || (level === 'col' && ca !== colId && cb !== colId)) continue
      const a = Math.min(ca, cb); const b = Math.max(ca, cb); const k = `${a}:${b}`
      const o = cp.get(k) || { a, b, n: 0, w: 0 }; o.n += 1; o.w += l.weight; cp.set(k, o)
    }
    const colObst = (skip: number[]) => (L.byZone.get(zoneId as number)?.cols || []).filter((c) => !skip.includes(c)).map((c) => L.cols.get(c)!).map((c) => ({ c: c.center, r: c.radius }))
    const maxCol = level === 'col' ? 8 : 10
    const perCol = new Map<number, number>()
    let drawn = 0
    for (const p of [...cp.values()].sort((x, y) => y.n - x.n || x.a - y.a || x.b - y.b)) {
      // chỉ bó có từ 2 liên kết; mỗi kho tối đa 3 bó mạnh nhất (kho đang chọn thì không giới hạn)
      if (p.n < 2 || drawn >= maxCol) continue
      if (level === 'zone' && ((perCol.get(p.a) || 0) >= 3 || (perCol.get(p.b) || 0) >= 3)) continue
      const A = L.cols.get(p.a); const B = L.cols.get(p.b)
      if (!A || !B) continue
      perCol.set(p.a, (perCol.get(p.a) || 0) + 1); perCol.set(p.b, (perCol.get(p.b) || 0) + 1); drawn += 1
      addBundle(A.center, A.radius, B.center, B.radius, p.n, p.w, `c${p.a}`, `c${p.b}`, colObst([p.a, p.b]), true, true)
    }
    // liên kết ra ngoài vùng: gộp theo vùng đối diện
    const out = new Map<number, { n: number; w: number }>()
    for (const l of links) {
      const za = zoneOf.get(l.a); const zb = zoneOf.get(l.b)
      if (za === zb) continue
      if (za !== zoneId && zb !== zoneId) continue
      if (level === 'col' && colOf.get(l.a) !== colId && colOf.get(l.b) !== colId) continue
      const other = za === zoneId ? (zb as number) : (za as number)
      const o = out.get(other) || { n: 0, w: 0 }; o.n += 1; o.w += l.weight; out.set(other, o)
    }
    const from = level === 'col' ? (L.cols.get(colId as number)!.center) : Z.center
    const fromR = level === 'col' ? (L.cols.get(colId as number)!.radius) : Z.radius
    // Sang phân khu khác: không kéo dây dài ra ngoài khung, chỉ một nhãn nhỏ ở rìa đám mây hướng về vùng kia ("→ Tên vùng · N"), bấm để sang vùng đó
    for (const [other, o] of [...out.entries()].sort((x, y) => y[1].n - x[1].n || x[0] - y[0]).slice(0, MAX_BUNDLES_ZONE)) {
      const O = L.byZone.get(other)!
      const d: V3 = [O.center[0] - from[0], 0, O.center[2] - from[2]]
      const l = Math.hypot(d[0], d[2]) || 1
      push({ key: `go${other}`, kind: 'edge', id: other, label: `→ ${O.label} · ${o.n}`, x: from[0] + (d[0] / l) * fromR * 1.05, y: from[1], z: from[2] + (d[2] / l) * fromR * 1.05, size: 1.2, color: '#fff', alpha: 0, prio: 55 })
    }
  } else if (selMod) {
    for (const { l, other } of nbOfSel) {
      const a = mod.get(l.a)!; const b = mod.get(l.b)!
      edges.push({ a, b, kind: 'link', w: l.weight, lk: l.kind, hot: true }); nLinks += 1
      const A = nodes[a]; const B = nodes[b]
      push({ key: `e${l.a}-${l.b}`, kind: 'edge', id: 0, label: LINK_LABEL[l.kind] || l.kind, x: (A.x + B.x) / 2, y: (A.y + B.y) / 2, z: (A.z + B.z) / 2, size: 0, color: '#fff', alpha: 0, prio: 70 })
    }
  }

  const fit = level === 'all' ? { c: [0, 0, 0] as V3, r: L.radius, ext: { w: L.radius * 1.0, h: L.radius * 0.66 } }
    : level === 'zone' ? { c: L.byZone.get(zoneId as number)!.center, r: L.byZone.get(zoneId as number)!.radius * 1.0 }
      : level === 'col' ? { c: (L.cols.get(colId as number) as ColGeo).center, r: Math.max(6, (L.cols.get(colId as number) as ColGeo).radius * 1.6) }
        : { c: nodes[mod.get(selMod!.id)!] ? ([nodes[mod.get(selMod!.id)!].x, nodes[mod.get(selMod!.id)!].y, nodes[mod.get(selMod!.id)!].z] as V3) : L.byZone.get(zoneId as number)!.center, r: Math.max(13, ...nbOfSel.map((x) => { const A = nodes[mod.get(selMod!.id)!]; const B = nodes[mod.get(x.other)!]; return Math.hypot(A.x - B.x, A.y - B.y, A.z - B.z) * 1.0 })) }
  const halos = L.zones.map((z) => ({ id: z.id, center: z.center, radius: z.radius, color: z.color, focus: level === 'all' ? 1 : z.id === zoneId ? 1.6 : 0.4 }))
  const items = md.modules.map((m) => ({ id: m.id, title: m.title, type: m.kind, status: 'approved', space_id: m.collection_id ?? -1, owner_id: m.item_id, views: 0, overdue: false, next_review_date: null, official: false, risk: '', restricted: false, level: 1, moduleOf: m.item_id }))
  return { nodes, edges, byKey, items, collapsed: new Set<number>(), radius: L.radius, zoned: { halos, fit, level, bundles: bundles.length, links: nLinks } }
}

/** Thống kê để đo độ rối: số đường vẽ theo mức xem và tỉ lệ liên kết nối hai vùng khác nhau. */
export function zoneStats(md: ModuleLike, L: ZoneLayout, kinds: Set<string>) {
  const links = md.links || []
  const cross = links.filter((l) => L.zoneOf.get(l.a) !== L.zoneOf.get(l.b)).length
  const overview = buildZoneModel(md, L, { zone: null, col: null }, null, kinds).zoned!
  const perZone = L.zones.map((z) => ({ id: z.id, label: z.label, size: z.size, ...buildZoneModel(md, L, { zone: z.id, col: null }, null, kinds).zoned! }))
  return { zones: L.zones.length, crossPct: links.length ? Math.round((1000 * cross) / links.length) / 10 : 0, overviewLines: overview.bundles + overview.links, zoneLines: perZone.map((z) => ({ id: z.id, label: z.label, size: z.size, lines: z.bundles + z.links })) }
}
