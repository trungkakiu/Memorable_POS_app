// Bộ não tri thức (three.js thuần), kiểu đơn giản: mỗi tài liệu là một chấm nhỏ, mỗi lĩnh vực là một nhóm chấm nằm gần nhau,
// trong nhóm mỗi chấm nối bằng đường thẳng mảnh tới vài chấm gần nhất, giữa các nhóm chỉ có ít đường nối ở những nhóm có quan hệ thật.
// Không quầng sáng, không nhánh, không hiệu ứng chạy. Một màu tím đậm (vài sắc độ), chỉ nhóm phụ thuộc một người có màu cảnh báo kèm chữ.
//   - chấm: MỘT lớp Points (shader tròn nét), đường nối: LineSegments theo nhóm (để làm nổi nhóm được chọn)
//   - chỉ vẽ lại khi có thay đổi (xoay, phóng, chọn): đỡ tốn pin; prefers-reduced-motion: camera nhảy thẳng, không quán tính
//   - chọn chấm bằng cách chiếu tâm chấm ra màn hình rồi lấy chấm gần con trỏ nhất
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js'
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js'
import { C, edgePoints, type MapNode, type Model } from './model'

export interface SceneHandle { focus: (idx: number | null) => void; reset: () => void; /** Vừa khung: camera tự lùi/tiến để thấy trọn vùng đang xem (không cắt nhãn) */ refit: (resetDir?: boolean, instant?: boolean) => void; getView: () => { p: [number, number, number]; t: [number, number, number] } | null; setView: (v: { p: [number, number, number]; t: [number, number, number] }) => void; /** Bay tới một vùng (tâm, bán kính); resetDir: nhìn theo hướng mặc định */ fit: (c: [number, number, number], r: number, resetDir?: boolean, ext?: { w: number; h: number }) => void }
interface Props {
  model: Model
  selected: number | null
  /** Chỉ số các chấm đang được đánh dấu (nguồn của module được chọn) */
  lit?: number[]
  onSelect: (idx: number | null) => void
  reducedMotion: boolean
  onFail: () => void
  onStats?: (s: { buildMs: number; nodes: number; edges: number }) => void
}

const BG = '#fbfdfc'
const BG_DARK = '#0f1511' // giao diện tối: nền tối cho cả khung 3D
const bgNow = () => (document.documentElement.getAttribute('data-theme') === 'dark' ? BG_DARK : BG)

const dotMaterial = (ring: boolean, soft = false) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false,
  uniforms: { uScale: { value: 600 }, uNear: { value: 1e9 } },
  vertexShader: 'attribute float size; attribute float aAlpha; attribute vec3 aColor; varying vec3 vC; varying float vA; uniform float uScale; uniform float uNear; void main(){ vC=aColor; vec4 mv=modelViewMatrix*vec4(position,1.0); vA=aAlpha*mix(1.0,0.5,smoothstep(uNear,uNear*1.9,-mv.z)); gl_PointSize=max(size*uScale/(-mv.z),2.5); gl_Position=projectionMatrix*mv; }',
  fragmentShader: `varying vec3 vC; varying float vA; void main(){ float r=length(gl_PointCoord-0.5)*2.0; if(r>1.0) discard; ${ring ? 'if(r<0.7) discard;' : ''} gl_FragColor=linearToOutputTexel(vec4(vC,vA*${soft ? 'exp(-r*r*3.2)' : '(1.0-smoothstep(0.88,1.0,r))'})); }`,
})
const dots = (pos: number[], size: number[], col: number[], alpha: number[], ring = false, soft = false) => {
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('size', new THREE.Float32BufferAttribute(size, 1))
  geo.setAttribute('aColor', new THREE.Float32BufferAttribute(col, 3))
  geo.setAttribute('aAlpha', new THREE.Float32BufferAttribute(alpha, 1))
  const mat = dotMaterial(ring, soft)
  const points = new THREE.Points(geo, mat)
  points.frustumCulled = false
  return { points, geo, mat }
}

interface Built {
  group: THREE.Group
  hi: THREE.LineSegments
  dotsPts: ReturnType<typeof dots>
  groupLines: Map<number, THREE.LineBasicMaterial>
  /** Liên kết module-module theo ba bậc độ mạnh (đậm dần): mỗi bậc một LineSegments, opacity gốc để làm mờ khi chọn */
  linkTiers: { mat: THREE.LineBasicMaterial; base: number }[]
  lit: ReturnType<typeof dots> | null
  mats: THREE.ShaderMaterial[]
  fat: LineMaterial[]
  dispose: () => void
}

const tmpC = new THREE.Color()
const tmpV = new THREE.Vector3()

function buildScene(model: Model): Built {
  const group = new THREE.Group()
  const dis: { dispose: () => void }[] = []
  const mats: THREE.ShaderMaterial[] = []
  const fat: LineMaterial[] = []
  const zoned = !!model.zoned

  const pos: number[] = []; const size: number[] = []; const col: number[] = []; const alpha: number[] = []
  for (const n of model.nodes) {
    const c = tmpC.set(n.color)
    pos.push(n.x, n.y, n.z); col.push(c.r, c.g, c.b); alpha.push(n.alpha ?? 1)
    size.push(n.kind === "item" ? n.size * 1.4 : n.size * 1.8)
  }
  const dp = dots(pos, size, col, alpha)
  dp.points.renderOrder = 1
  group.add(dp.points)
  mats.push(dp.mat)
  dis.push(dp.geo, dp.mat)

  // Đường nối trong nhóm: mỗi nhóm một LineSegments riêng để làm nổi nhóm được chọn
  const groupLines = new Map<number, THREE.LineBasicMaterial>()
  const near = new Map<number, number[]>()
  const other: Record<'owner' | 'tag' | 'axon', number[]> = { owner: [], tag: [], axon: [] }
  const tiers: number[][] = [[], [], []]
  const bundleTiers: { pts: number[]; w: number; op: number }[] = [{ pts: [], w: 1.4, op: 0.5 }, { pts: [], w: 2.6, op: 0.55 }, { pts: [], w: 4.2, op: 0.6 }]
  const hot: number[] = []
  if (model.zoned) {
    // Tinh vân: mỗi phân khu là một đám mây hạt mềm (MỘT lớp Points cho mọi vùng = một draw call). Dày ở lõi và quanh từng module, thưa dần ra rìa,
    // hình dạng theo vị trí thật của module nên không tròn đều. Tĩnh (không chuyển động) để giữ vẽ-khi-cần.
    let seed = 90210
    const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296 }
    const g = () => { const u = Math.max(1e-6, rnd()); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd()) }
    const mobile = typeof window !== 'undefined' && window.innerWidth < 640
    let per = mobile ? 3 : 8
    const cap = mobile ? 2500 : 7000
    const nItems = model.nodes.filter((n) => n.kind === 'item').length
    const colCount = new Map<number, number>()
    for (const n of model.nodes) if (n.kind === 'item' && n.spaceId !== undefined) colCount.set(n.spaceId, (colCount.get(n.spaceId) || 0) + 1)
    const sizeOf = (h: { radius: number }) => Math.max(1, Math.round(((h.radius - 4) / 2.2) ** 2)) // ước số module từ bán kính (chỉ để chia hạt)
    while (per > 1 && nItems * per + model.zoned.halos.length * 420 > cap) per -= 1
    const dp: number[] = []; const dsz: number[] = []; const dcol: number[] = []; const dal: number[] = []
    for (const h of model.zoned.halos) {
      const c = tmpC.set(h.color)
      const f = Math.min(1.4, h.focus)
      const put = (x: number, y: number, z: number, s: number, a: number) => { dp.push(x, y, z); dsz.push(s); dcol.push(c.r, c.g, c.b); dal.push(a) }
      const bulk = Math.round(Math.min(520, Math.max(90, sizeOf(h) * 3)) * (mobile ? 0.4 : 1)) // số hạt theo số module: mật độ gần như nhau giữa các vùng
      const k = h.radius / 22
      // thân mây: ít hạt to và rất mờ, tạo khối
      for (let i = 0; i < (mobile ? 14 : 30); i += 1) put(h.center[0] + g() * h.radius * 0.3, h.center[1] + g() * h.radius * 0.2, h.center[2] + g() * h.radius * 0.3, h.radius * (0.35 + rnd() * 0.3), 0.014 * f)
      // lõi dày và sáng hơn, thưa dần ra rìa
      for (let i = 0; i < bulk; i += 1) { const core = i < bulk * 0.4; const sg = core ? 0.22 : 0.42; put(h.center[0] + g() * h.radius * sg, h.center[1] + g() * h.radius * sg * 0.7, h.center[2] + g() * h.radius * sg, (core ? 3 : 2.2) * k + rnd() * 3 * k, (core ? 0.05 : 0.032) * f) }
      for (const n of model.nodes) {
        if (n.kind !== 'item' || n.color !== h.color) continue
        const sp = 1.4 + 0.35 * Math.sqrt(colCount.get(n.spaceId ?? -1) || 1) // kho nhiều module: bụi quanh kho dày và rộng hơn
        for (let k = 0; k < per; k += 1) put(n.x + g() * sp, n.y + g() * sp * 0.75, n.z + g() * sp, 0.7 + rnd() * 1.3, 0.06 * f)
      }
    }
    if (dp.length) {
      const neb = dots(dp, dsz, dcol, dal, false, true)
      neb.points.renderOrder = 0
      group.add(neb.points); mats.push(neb.mat); dis.push(neb.geo, neb.mat)
    }
  }
  const maxN = Math.max(1, ...model.edges.filter((e) => e.kind === 'bundle').map((e) => e.n || 1))
  for (const e of model.edges) {
    const A = model.nodes[e.a]; const B = model.nodes[e.b]
    if (e.kind === 'bundle') {
      const t = (e.n || 1) / maxN
      const tier = bundleTiers[t > 0.5 ? 2 : t > 0.15 ? 1 : 0]
      const pts = edgePoints(A, B, e.mid, 24)
      for (let i = 0; i < pts.length - 1; i += 1) tier.pts.push(...pts[i], ...pts[i + 1])
      continue
    }
    if (e.kind === 'link' && e.hot) { hot.push(A.x, A.y, A.z, B.x, B.y, B.z); continue }
    if (e.kind === 'link') { tiers[(e.w ?? 0) >= 0.7 ? 2 : (e.w ?? 0) >= 0.4 ? 1 : 0].push(A.x, A.y, A.z, B.x, B.y, B.z); continue }
    const arr = e.kind === 'near' ? (near.get(A.spaceId ?? -1) ?? near.set(A.spaceId ?? -1, []).get(A.spaceId ?? -1)!) : other[e.kind]
    arr.push(A.x, A.y, A.z, B.x, B.y, B.z)
  }
  const fatLines = (p: number[], color: string, opacity: number, width: number) => {
    if (!p.length) return
    const g = new LineSegmentsGeometry()
    g.setPositions(p)
    const m = new LineMaterial({ color: new THREE.Color(color).getHex(), linewidth: width, transparent: true, opacity, depthWrite: false })
    const l = new LineSegments2(g, m)
    l.renderOrder = 2
    group.add(l); dis.push(g, m); fat.push(m)
  }
  bundleTiers.forEach((t) => fatLines(t.pts, '#347949', t.op, t.w))
  fatLines(hot, '#1c4228', 0.95, 2.6)
  const lines = (p: number[], color: string, opacity: number) => {
    if (!p.length) return null
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
    const m = new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false })
    group.add(new THREE.LineSegments(g, m))
    dis.push(g, m)
    return m
  }
  for (const [sid, p] of near) { const m = lines(p, '#a5cfb2', 0.5); if (m) groupLines.set(sid, m) }
  lines(other.owner, C.edgeOwner, 0.5)
  lines(other.tag, C.edgeTag, 0.7)
  lines(other.axon, '#398650', 0.7) // giữa các nhóm: chỉ ít đường, ở những nhóm có quan hệ thật
  // Liên kết giữa module: đường mảnh, độ đậm theo độ mạnh (yếu rất nhạt, mạnh rõ)
  const linkTiers: { mat: THREE.LineBasicMaterial; base: number }[] = []
  const tierStyle: [string, number][] = zoned ? [['#b9d9c3', 0.26], ['#9ac9a8', 0.38], ['#466f52', 0.55]] : [['#c8e2d0', 0.12], ['#a9d0b5', 0.26], ['#347949', 0.55]]
  tiers.forEach((p, i) => { const m = lines(p, tierStyle[i][0], tierStyle[i][1]); if (m) linkTiers.push({ mat: m, base: tierStyle[i][1] }) })

  const hg = new THREE.BufferGeometry()
  const hm = new THREE.LineBasicMaterial({ color: '#3d6148', transparent: true, opacity: 0.95 })
  const hi = new THREE.LineSegments(hg, hm)
  hi.renderOrder = 2
  group.add(hi)
  dis.push(hg, hm)

  return { group, hi, dotsPts: dp, groupLines, linkTiers, lit: null, mats, fat, dispose: () => dis.forEach((d) => d.dispose()) }
}

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2)
interface Label { el: HTMLDivElement; idx: number; w: number; dyn?: boolean }
type Tween = null | { t0: number; dur: number; fromP: THREE.Vector3; toP: THREE.Vector3; fromT: THREE.Vector3; toT: THREE.Vector3 }
interface State {
  renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; controls: OrbitControls
  built: Built | null; model: Model | null; need: boolean; raf: number; tween: Tween
  labels: Label[]; hover: number | null; selected: number | null
  screen: Float32Array; screenOk: boolean; marker: ReturnType<typeof dots>; request: () => void
  /** true: camera đang ở khung tự vừa; người dùng kéo/phóng thì tắt, đổi kích thước khung thì vừa lại */
  autoFit: boolean; fitDir: boolean
}
const warnText = (n: MapNode) => (n.warn === 'owner' ? ' · phụ thuộc một người' : n.warn === 'gap' ? ' · thiếu tài liệu' : '')

export const Scene3D = forwardRef<SceneHandle, Props>(function Scene3D({ model, selected, lit, onSelect, reducedMotion, onFail, onStats }, ref) {
  const hostRef = useRef<HTMLDivElement>(null)
  const labelsRef = useRef<HTMLDivElement>(null)
  const tipRef = useRef<HTMLDivElement>(null)
  const st = useRef<State | null>(null)
  const refitRef = useRef<(resetDir?: boolean, instant?: boolean) => void>(() => undefined)
  const cb = useRef({ onSelect, onFail, onStats, reducedMotion })
  cb.current = { onSelect, onFail, onStats, reducedMotion }

  useEffect(() => {
    const host = hostRef.current!
    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' })
    } catch { cb.current.onFail(); return }
    renderer.setPixelRatio(Math.min(window.innerWidth < 640 ? 1 : 1.5, window.devicePixelRatio || 1)) // điện thoại 1, máy tính tối đa 1,5: giảm số điểm ảnh phải vẽ
    renderer.setClearColor(bgNow(), 1)
    const themeMo = new MutationObserver(() => { renderer.setClearColor(bgNow(), 1); request() })
    themeMo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    host.appendChild(renderer.domElement)
    renderer.domElement.setAttribute('aria-hidden', 'true')
    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(50, 1, 0.5, 5000)
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = !cb.current.reducedMotion
    controls.dampingFactor = 0.1
    controls.screenSpacePanning = true
    const marker = dots([0, 0, 0], [0], [0.36, 0.29, 0.66], [1], true)
    marker.points.visible = false
    marker.points.renderOrder = 5
    scene.add(marker.points)
    const s: State = { renderer, scene, camera, controls, built: null, model: null, need: true, raf: 0, tween: null, labels: [], hover: null, selected: null, screen: new Float32Array(0), screenOk: false, marker, request: () => undefined, autoFit: false, fitDir: false }
    st.current = s

    const scaleOf = () => renderer.getDrawingBufferSize(new THREE.Vector2()).y / (2 * Math.tan((camera.fov * Math.PI) / 360))
    const setScale = () => {
      const k = scaleOf()
      s.built?.mats.forEach((m) => { m.uniforms.uScale.value = k })
      s.built?.fat.forEach((m) => m.resolution.set(renderer.domElement.clientWidth, renderer.domElement.clientHeight))
      if (s.built?.lit) s.built.lit.mat.uniforms.uScale.value = k
      marker.mat.uniforms.uScale.value = k
    }
    const project = () => {
      const m = s.model
      if (!m) return
      if (s.screen.length !== m.nodes.length * 3) s.screen = new Float32Array(m.nodes.length * 3)
      const w = renderer.domElement.clientWidth; const h = renderer.domElement.clientHeight
      const fovScale = h / (2 * Math.tan((camera.fov * Math.PI) / 360))
      m.nodes.forEach((n, i) => {
        tmpV.set(n.x, n.y, n.z)
        const dist = tmpV.distanceTo(camera.position)
        tmpV.project(camera)
        const front = tmpV.z < 1
        s.screen[i * 3] = front ? (tmpV.x + 1) * 0.5 * w : -9999
        s.screen[i * 3 + 1] = front ? (1 - tmpV.y) * 0.5 * h : -9999
        s.screen[i * 3 + 2] = Math.max(3, (n.size * fovScale) / Math.max(dist, 0.01))
      })
      s.screenOk = true
    }
    const placeLabels = () => {
      const w = renderer.domElement.clientWidth; const h = renderer.domElement.clientHeight
      const placed: [number, number, number, number][] = []
      for (const l of s.labels) {
        const rawX = s.screen[l.idx * 3]; const y = s.screen[l.idx * 3 + 1] - s.screen[l.idx * 3 + 2] - 6
        let show = !(rawX < -50 || y < -50 || rawX > w + 50 || y > h + 50)
        // Nhãn nằm sát mép thì kéo vào trong khung thay vì bị cắt cụt
        const half = Math.min(l.w, w - 8) / 2
        const x = Math.min(Math.max(rawX, half + 4), w - half - 4)
        if (show) {
          const box: [number, number, number, number] = [x - l.w / 2 - 4, y - 32, x + l.w / 2 + 4, y + 6]
          if (l.idx !== s.selected && placed.some((p) => box[0] < p[2] && box[2] > p[0] && box[1] < p[3] && box[3] > p[1])) show = false
          else placed.push(box)
        }
        l.el.style.display = show ? '' : 'none'
        if (show) l.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`
      }
      const tip = tipRef.current
      const ti = s.hover
      if (tip) {
        if (ti === null || !s.model) tip.style.display = 'none'
        else {
          tip.style.display = ''
          tip.textContent = s.model.nodes[ti].label
          tip.style.transform = `translate(${s.screen[ti * 3].toFixed(1)}px, ${(s.screen[ti * 3 + 1] + s.screen[ti * 3 + 2] + 8).toFixed(1)}px) translate(-50%, 0)`
        }
      }
    }
    const frame = () => {
      s.raf = 0
      ;(host as unknown as { __frames: number }).__frames = ((host as unknown as { __frames?: number }).__frames || 0) + 1
      let more = false
      if (s.tween) {
        const t = Math.min(1, (performance.now() - s.tween.t0) / s.tween.dur)
        const k = ease(t)
        camera.position.lerpVectors(s.tween.fromP, s.tween.toP, k)
        controls.target.lerpVectors(s.tween.fromT, s.tween.toT, k)
        if (t >= 1) s.tween = null
        more = true
      }
      if (controls.update()) more = true
      { const dn = camera.position.distanceTo(controls.target) * 0.9; s.built?.mats.forEach((m) => { m.uniforms.uNear.value = dn }); if (s.built?.lit) s.built.lit.mat.uniforms.uNear.value = dn } // hạt ở xa mờ dần: thấy chiều sâu
      renderer.render(scene, camera)
      project()
      placeLabels()
      if (more || s.need) { s.need = false; s.raf = requestAnimationFrame(frame) }
    }
    const request = () => { if (!s.raf) s.raf = requestAnimationFrame(frame) }
    // Đo độ rối (dùng khi kiểm thử): số cặp đường cắt nhau trên mặt phẳng chiếu màn hình (liên kết thẳng + bó cong lấy mẫu)
    ;(host as unknown as { __cross: () => { segs: number; cross: number } }).__cross = () => {
      const m = s.model; if (!m) return { segs: 0, cross: 0 }
      const w = renderer.domElement.clientWidth; const h = renderer.domElement.clientHeight
      const P = (x: number, y: number, z: number): [number, number] => { tmpV.set(x, y, z).project(camera); return [(tmpV.x + 1) * 0.5 * w, (1 - tmpV.y) * 0.5 * h] }
      const segs: { a: [number, number]; b: [number, number]; e: number }[] = []
      m.edges.forEach((e, ei) => {
        if (e.kind !== 'link' && e.kind !== 'bundle') return
        const pts = edgePoints(m.nodes[e.a], m.nodes[e.b], e.mid, e.kind === 'bundle' ? 12 : 1)
        for (let i = 0; i < pts.length - 1; i += 1) segs.push({ a: P(...pts[i]), b: P(...pts[i + 1]), e: ei })
      })
      const ccw = (a: [number, number], b: [number, number], c: [number, number]) => (c[1] - a[1]) * (b[0] - a[0]) > (b[1] - a[1]) * (c[0] - a[0])
      let cross = 0
      for (let i = 0; i < segs.length; i += 1) for (let j = i + 1; j < segs.length; j += 1) {
        if (segs[i].e === segs[j].e) continue
        const A = segs[i], B = segs[j]
        if (ccw(A.a, B.a, B.b) !== ccw(A.b, B.a, B.b) && ccw(A.a, A.b, B.a) !== ccw(A.a, A.b, B.b)) cross += 1
      }
      return { segs: segs.length, cross }
    }
    s.request = request
    controls.addEventListener('change', request)
    controls.addEventListener('start', () => { s.autoFit = false; s.tween = null })

    const resize = () => {
      const w = host.clientWidth || 1; const h = host.clientHeight || 1
      renderer.setSize(w, h)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      setScale()
      if (s.autoFit && s.model) refitRef.current(s.fitDir, true)
      request()
    }
    const ro = new ResizeObserver(resize)
    ro.observe(host)
    resize()

    // Bấm vào khoảng trống trong khối (quầng mờ) của một phân khu cũng tính là chọn phân khu đó: vùng bấm là cả vùng, không chỉ vài chấm nhỏ
    const pickHalo = (x: number, y: number): number | null => {
      const m = s.model
      if (!m?.zoned) return null
      const h = renderer.domElement.clientHeight
      const fovScale = h / (2 * Math.tan((camera.fov * Math.PI) / 360))
      let best: number | null = null; let bestZ = Infinity
      for (const ha of m.zoned.halos) {
        tmpV.set(ha.center[0], ha.center[1], ha.center[2])
        const dist = tmpV.distanceTo(camera.position)
        tmpV.project(camera)
        if (tmpV.z >= 1) continue
        const sx = (tmpV.x + 1) * 0.5 * renderer.domElement.clientWidth; const sy = (1 - tmpV.y) * 0.5 * h
        const rpx = (ha.radius * fovScale) / Math.max(dist, 0.01)
        const d = Math.hypot(sx - x, (sy - y) / 0.85)
        if (d <= rpx * 0.95 && dist < bestZ) { const k = m.byKey.get(`z${ha.id}`); if (k !== undefined) { best = k; bestZ = dist } }
      }
      return best
    }
    const pick = (ev: PointerEvent): number | null => {
      if (!s.model || !s.screenOk) return null
      // Giao diện có thể dùng CSS zoom: tọa độ chuột theo khung đã phóng, còn tọa độ chấm theo kích thước CSS của canvas
      const r = renderer.domElement.getBoundingClientRect()
      const k = renderer.domElement.clientWidth / (r.width || 1)
      const x = (ev.clientX - r.left) * k; const y = (ev.clientY - r.top) * k
      const slack = ev.pointerType === 'touch' ? 22 : 10
      let best: number | null = null
      let bestD = Infinity
      for (let i = 0; i < s.model.nodes.length; i += 1) {
        const dx = s.screen[i * 3] - x; const dy = s.screen[i * 3 + 1] - y
        const rad = Math.max(slack, s.screen[i * 3 + 2])
        const d2 = dx * dx + dy * dy
        if (d2 > rad * rad) continue
        const kind = s.model.nodes[i].kind
        if (kind === 'edge' && !s.model.nodes[i].key.startsWith('go')) continue
        const score = d2 / (rad * rad) + (kind === 'cluster' || kind === 'space' ? 0.4 : kind === 'zone' ? -0.6 : 0)
        if (score < bestD) { bestD = score; best = i }
      }
      if (best === null && s.model.zoned) best = pickHalo(x, y)
      return best
    }
    let down: { x: number; y: number } | null = null
    let hoverRaf = 0
    const onMove = (ev: PointerEvent) => {
      if (ev.pointerType === 'touch' || down || hoverRaf) return
      hoverRaf = requestAnimationFrame(() => {
        hoverRaf = 0
        const h = pick(ev)
        if (h !== s.hover) { s.hover = h; renderer.domElement.style.cursor = h === null ? 'grab' : 'pointer'; request() }
      })
    }
    const onDown = (ev: PointerEvent) => { down = { x: ev.clientX, y: ev.clientY } }
    const onUp = (ev: PointerEvent) => {
      if (down && Math.hypot(ev.clientX - down.x, ev.clientY - down.y) < 6) cb.current.onSelect(pick(ev))
      down = null
    }
    const onLeave = () => { s.hover = null; request() }
    const el = renderer.domElement
    el.style.cursor = 'grab'
    el.addEventListener('pointermove', onMove)
    el.addEventListener('pointerdown', onDown)
    el.addEventListener('pointerup', onUp)
    el.addEventListener('pointerleave', onLeave)
    const lost = (e: Event) => { e.preventDefault(); cb.current.onFail() }
    el.addEventListener('webglcontextlost', lost)

    return () => {
      ro.disconnect()
      if (s.raf) cancelAnimationFrame(s.raf)
      if (hoverRaf) cancelAnimationFrame(hoverRaf)
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('pointerup', onUp)
      el.removeEventListener('pointerleave', onLeave)
      el.removeEventListener('webglcontextlost', lost)
      controls.dispose()
      s.built?.dispose()
      marker.geo.dispose()
      marker.mat.dispose()
      renderer.dispose()
      el.remove()
      st.current = null
    }
  }, [])

  const request = () => st.current?.request()
  const scaleOf = (s: State) => s.renderer.getDrawingBufferSize(new THREE.Vector2()).y / (2 * Math.tan((s.camera.fov * Math.PI) / 360))

  const cameraFor = (m: Model) => {
    // Nhìn từ trên xuống một chút để thấy cả khối; màn hình dọc (điện thoại) thì lùi ra
    const aspect = st.current?.camera.aspect || 1
    const d = (m.radius * (m.zoned ? 1.25 : 1.8)) / Math.min(1, Math.max(0.35, aspect))
    return { p: new THREE.Vector3(0.12, 0.95, 0.5).normalize().multiplyScalar(d), t: new THREE.Vector3(0, 0, 0) }
  }
  const flyTo = (p: THREE.Vector3, t: THREE.Vector3) => {
    const s = st.current
    if (!s) return
    if (cb.current.reducedMotion) { s.camera.position.copy(p); s.controls.target.copy(t); s.tween = null }
    else s.tween = { t0: performance.now(), dur: 700, fromP: s.camera.position.clone(), toP: p, fromT: s.controls.target.clone(), toT: t }
    request()
  }

  const firstFit = useRef(true)
  /** Các điểm cần thấy trọn: chấm đang rõ, nhãn vùng/kho đang hiện; kèm nửa bề rộng nhãn (px) để không cắt chữ */
  const fitPoints = (s: State, m: Model) => {
    const wOf = new Map(s.labels.filter((l) => !l.dyn).map((l) => [l.idx, l.w]))
    const pts: { p: THREE.Vector3; hw: number; up: number; down: number }[] = []
    const lvl = m.zoned?.level
    m.nodes.forEach((n, i) => {
      const lw = wOf.get(i)
      if (n.kind === 'edge') return // đầu dây, số trên dây: không quyết định khung
      if (n.kind === 'item') {
        if (m.zoned && lvl !== 'all' && (n.alpha ?? 1) < (lvl === 'zone' ? 0.5 : 0.9)) return
        pts.push({ p: new THREE.Vector3(n.x, n.y, n.z), hw: 3, up: 3, down: 3 }); return
      }
      if (lw === undefined) return
      if (m.zoned && lvl !== 'all' && n.dim) return
      pts.push({ p: new THREE.Vector3(n.x, n.y, n.z), hw: Math.min(lw / 2 + 4, 56), up: 34, down: 4 }) // chiều ngang nhãn tối đa 56px: nhãn sát mép được kéo vào trong khung (placeLabels) nên không cần chừa trọn bề rộng
    })
    // toàn cảnh: thân đám mây cũng phải nằm trong khung
    if (lvl === 'all' && m.zoned) for (const h of m.zoned.halos) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) pts.push({ p: new THREE.Vector3(h.center[0] + dx * h.radius * 0.6, h.center[1], h.center[2] + dz * h.radius * 0.6), hw: 0, up: 0, down: 0 })
    return pts
  }
  const refit = (resetDir: boolean, instant: boolean) => {
    const s = st.current
    const m = s?.model
    const host = hostRef.current
    if (!s || !m || !host || !host.isConnected) return // đã rời trang: không vừa khung nữa
    const W = host.clientWidth || 1; const H = host.clientHeight || 1
    // vùng an toàn: tránh thanh điều khiển nổi (trên), bảng kho (phải hoặc đáy), nút chú giải (đáy)
    const hr = host.getBoundingClientRect()
    const zoom = hr.width ? W / hr.width : 1
    let top = 10; let bottom = 10; let right = 10; const left = 10
    const root = host.parentElement
    root?.querySelectorAll<HTMLElement>('.km-ovl-box, .km-overlay .km-bar, .km-overlay .km-signals').forEach((e) => { const r = e.getBoundingClientRect(); if (r.width && r.bottom - hr.top < H * 0.5) top = Math.max(top, (r.bottom - hr.top) * zoom + 8) })
    root?.querySelectorAll<HTMLElement>('.km-colpanel, .km-help-btn').forEach((e) => {
      const r = e.getBoundingClientRect(); if (!r.width) return
      if (e.classList.contains('km-colpanel') && r.width < W * 0.7) right = Math.max(right, (hr.right - r.left) * zoom + 8)
      else bottom = Math.max(bottom, (hr.bottom - r.top) * zoom + 8)
    })
    const pts = fitPoints(s, m)
    if (!pts.length) return
    // Hướng nhìn: khi vừa khung toàn cảnh, thử cả hai hướng (khối dài nằm ngang hoặc xoay 90 độ quanh trục đứng) và chọn hướng cho bản đồ to hơn
    const dirA = new THREE.Vector3(0.15, 0.65, 0.75).normalize(); const dirB = new THREE.Vector3(0.75, 0.65, -0.15).normalize() // nhìn chéo khoảng 40 độ từ trên xuống
    const cur = s.camera.position.clone().sub(s.controls.target).normalize()
    const cam = new THREE.PerspectiveCamera(s.camera.fov, W / H, 0.5, 1e6)
    const box = new THREE.Box3(); pts.forEach((q) => box.expandByPoint(q.p))
    const v = new THREE.Vector3()
    const aw = W - left - right; const ah = H - top - bottom
    const solve = (dir: THREE.Vector3) => {
      const target = box.getCenter(new THREE.Vector3())
      const measure = (d: number) => {
        cam.position.copy(target).addScaledVector(dir, d); cam.up.set(0, 1, 0); cam.lookAt(target); cam.updateMatrixWorld(); cam.updateProjectionMatrix()
        let x0 = Infinity; let x1 = -Infinity; let y0 = Infinity; let y1 = -Infinity
        for (const q of pts) {
          v.copy(q.p).project(cam)
          if (v.z > 1) return null
          const px = (v.x + 1) * 0.5 * W; const py = (1 - v.y) * 0.5 * H
          x0 = Math.min(x0, px - q.hw); x1 = Math.max(x1, px + q.hw); y0 = Math.min(y0, py - q.up); y1 = Math.max(y1, py + q.down)
        }
        return { x0, x1, y0, y1 }
      }
      let dist = 100
      for (let pass = 0; pass < 4; pass += 1) {
        let lo = 1; let hi = 1e5
        for (let it = 0; it < 40; it += 1) { // d nhỏ nhất mà mọi điểm còn nằm trong vùng an toàn
          const mid = (lo + hi) / 2; const e = measure(mid)
          if (e && e.x1 - e.x0 <= aw && e.y1 - e.y0 <= ah) hi = mid; else lo = mid
        }
        dist = hi
        const e = measure(dist)
        if (!e) break
        const dx = (left + aw / 2) - (e.x0 + e.x1) / 2; const dy = (top + ah / 2) - (e.y0 + e.y1) / 2
        const unit = (2 * dist * Math.tan((s.camera.fov * Math.PI) / 360)) / H
        const right3 = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0); const up3 = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1)
        target.addScaledVector(right3, -dx * unit).addScaledVector(up3, dy * unit)
      }
      return { dist: dist * 1.02, target, dir }
    }
    const cands: THREE.Vector3[] = [dirA, dirB]
    if (resetDir) for (const el of [40, 62]) for (let az = 0; az < 180; az += 30) { const e = (el * Math.PI) / 180; const a2 = (az * Math.PI) / 180; cands.push(new THREE.Vector3(Math.cos(e) * Math.sin(a2), Math.sin(e), Math.cos(e) * Math.cos(a2))) }
    const best = resetDir ? cands.map(solve).sort((a, b) => a.dist - b.dist)[0] : solve(cur)
    s.fitDir = resetDir
    const target = best.target
    const p = target.clone().addScaledVector(best.dir, best.dist)
    if (instant || cb.current.reducedMotion) { s.camera.position.copy(p); s.controls.target.copy(target); s.tween = null; s.controls.update() }
    else flyTo(p, target)
    s.autoFit = true
    request()
  }
  refitRef.current = (d, i) => refit(!!d, !!i)

  // Dựng lại khi mô hình đổi (lọc, bật lớp, gom cụm)
  useEffect(() => {
    const s = st.current
    if (!s) return
    const t0 = performance.now()
    const first = !s.model
    s.built?.dispose()
    if (s.built) s.scene.remove(s.built.group)
    const built = buildScene(model)
    s.scene.add(built.group)
    s.built = built
    s.model = model
    ;(hostRef.current as unknown as { __zones?: unknown }).__zones = model.zoned ? model.zoned.halos.map((h) => ({ id: h.id, r: Math.round(h.radius * 10) / 10 })) : undefined // phục vụ kiểm thử
    s.hover = null
    s.screenOk = false
    s.camera.far = Math.max(2000, model.radius * 12)
    s.camera.updateProjectionMatrix()
    const k = scaleOf(s)
    built.mats.forEach((m) => { m.uniforms.uScale.value = k })
    built.fat.forEach((m) => m.resolution.set(s.renderer.domElement.clientWidth, s.renderer.domElement.clientHeight))
    const box = labelsRef.current!
    box.textContent = ''
    s.labels = []
    // Tên nhóm đặt cạnh nhóm; nhóm cần chú ý (phụ thuộc một người) có thêm chữ giải thích
    const narrowLbl = window.innerWidth < 640
    const isCount = (n: MapNode) => n.kind === 'edge' && /^\d+$/.test(n.label)
    const order = model.nodes.map((n, i) => ({ n, i })).filter(({ n }) => n.kind === 'space' || n.kind === 'cluster' || n.kind === 'zone' || (n.kind === 'edge' && !!n.label))
      .sort((a, b) => (b.n.prio || 0) - (a.n.prio || 0) || Number(!!b.n.warn) - Number(!!a.n.warn))
    for (const { n, i } of order) {
      const el = document.createElement('div')
      el.className = `km-label${n.warn ? ` warn-${n.warn}` : ''}${n.kind === 'cluster' ? ' cluster' : ''}${n.kind === 'zone' ? ' zone' : ''}${n.kind === 'space' && model.zoned ? ' col' : ''}${n.kind === 'edge' ? (isCount(n) ? ' bundle' : ' edge') : ''}${n.dim ? ' dim' : ''}`
      const text = isCount(n) ? n.label : n.label + warnText(n)
      el.textContent = narrowLbl && n.kind === 'zone' ? text.replace(/ · \d+$/, '') : text // điện thoại: bỏ số module ở nhãn vùng cho đỡ chật
      if (n.kind === 'zone' && !narrowLbl) el.style.fontSize = `${(12.5 + Math.min(3.5, Math.max(0, (n.size - 4) * 0.45))).toFixed(1)}px` // vùng lớn nhãn to hơn chút
      box.appendChild(el)
      s.labels.push({ el, idx: i, w: Math.max(24, el.offsetWidth || Math.min(n.kind === 'zone' ? 340 : 260, text.length * (n.kind === 'zone' ? 9 : 7) + 18)) })
    }
    if (first) { const c = cameraFor(model); s.camera.position.copy(c.p); s.controls.target.copy(c.t); firstFit.current = true; refitRef.current(true, true) }
    s.need = true
    request()
    cb.current.onStats?.({ buildMs: Math.round(performance.now() - t0), nodes: model.nodes.length, edges: model.edges.length })
  }, [model]) // eslint-disable-line react-hooks/exhaustive-deps

  // Nút đang chọn: làm nổi nhóm (các nhóm khác mờ đi), đường nối của chấm, vòng đánh dấu, tên các chấm nổi bật của nhóm
  useEffect(() => {
    const s = st.current
    if (!s || !s.built) return
    s.selected = selected
    const n = selected !== null ? model.nodes[selected] : null
    const sid = n?.spaceId
    const zoned = !!model.zoned
    const aa = s.built.dotsPts.geo.getAttribute('aAlpha') as THREE.BufferAttribute
    // nút nối trực tiếp với nút được chọn (liên kết module) luôn rõ, kể cả ở kho khác
    const nb = new Map<number, number>()
    if (selected !== null) for (const e of model.edges) { if (e.kind !== 'link') continue; if (e.a === selected) nb.set(e.b, e.w ?? 0); else if (e.b === selected) nb.set(e.a, e.w ?? 0) }
    if (!zoned) model.nodes.forEach((x, i) => aa.setX(i, !n || (sid !== undefined && x.spaceId === sid) || i === selected || nb.has(i) ? 1 : x.spaceId === undefined ? 0.5 : 0.14))
    aa.needsUpdate = true
    if (!zoned) for (const t of s.built.linkTiers) t.mat.opacity = n ? t.base * 0.35 : t.base
    for (const [id, m] of s.built.groupLines) m.opacity = !n || sid === undefined ? 0.45 : id === sid ? 0.9 : 0.07
    const pos: number[] = []
    if (selected !== null && !zoned) {
      for (const e of model.edges) {
        if (e.a !== selected && e.b !== selected) continue
        const pts = edgePoints(model.nodes[e.a], model.nodes[e.b], e.mid)
        for (let i = 0; i < pts.length - 1; i += 1) pos.push(...pts[i], ...pts[i + 1])
      }
    }
    const g = s.built.hi.geometry
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3))
    g.computeBoundingSphere()
    s.marker.points.visible = !!n
    if (n) {
      const pa = s.marker.geo.getAttribute('position') as THREE.BufferAttribute; pa.setXYZ(0, n.x, n.y, n.z); pa.needsUpdate = true
      const sa = s.marker.geo.getAttribute('size') as THREE.BufferAttribute; sa.setX(0, Math.max(4, n.size * 4.5)); sa.needsUpdate = true
      s.marker.mat.uniforms.uScale.value = scaleOf(s)
    }
    s.labels = s.labels.filter((l) => { if (l.dyn) l.el.remove(); return !l.dyn })
    for (const l of s.labels) l.el.classList.toggle('on', l.idx === selected)
    if (n && (sid !== undefined || zoned)) {
      const kids = zoned && n.kind !== 'item' ? [] : nb.size ? [...nb.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([i]) => ({ i })) // có liên kết: gọi tên các module nối với chấm này
        : model.nodes.map((x, i) => ({ x, i })).filter(({ x }) => x.kind === 'item' && x.spaceId === sid).sort((a, b) => b.x.size - a.x.size).slice(0, 10)
      const ids = new Set(kids.map((kid) => kid.i))
      if (n.kind === 'item') ids.add(selected!)
      for (const i of ids) {
        const el = document.createElement('div')
        const t = model.nodes[i].label
        el.className = `km-label item${i === selected ? ' on' : ''}`
        el.textContent = t.length > 34 ? `${t.slice(0, 33)}…` : t
        labelsRef.current!.appendChild(el)
        s.labels.push({ el, idx: i, w: Math.max(24, el.offsetWidth || Math.min(240, Math.min(t.length, 34) * 6.6 + 18)), dyn: true })
      }
    }
    request()
  }, [selected, model]) // eslint-disable-line react-hooks/exhaustive-deps

  // Chấm được đánh dấu: nguồn của module được chọn (vòng tròn rỗng)
  useEffect(() => {
    const s = st.current
    if (!s || !s.built) return
    const b = s.built
    if (b.lit) { b.group.remove(b.lit.points); b.lit.geo.dispose(); b.lit.mat.dispose(); b.lit = null }
    const idx = (lit || []).filter((i) => model.nodes[i])
    if (idx.length) {
      const gp = dots(idx.flatMap((i) => [model.nodes[i].x, model.nodes[i].y, model.nodes[i].z]), idx.map((i) => Math.max(3.5, model.nodes[i].size * 4)), idx.flatMap(() => [0.36, 0.29, 0.66]), idx.map(() => 1), true)
      gp.points.renderOrder = 4
      b.group.add(gp.points)
      b.lit = gp
      gp.mat.uniforms.uScale.value = scaleOf(s)
    }
    request()
  }, [lit, model]) // eslint-disable-line react-hooks/exhaustive-deps

  useImperativeHandle(ref, () => ({
    focus: (idx) => {
      const s = st.current
      if (!s || idx === null) return
      const n: MapNode | undefined = model.nodes[idx]
      if (!n) return
      // Bay tới nhóm của chấm: đứng ngoài nhóm, nhìn vào tâm nhóm
      const sid = n.spaceId
      const mates = sid === undefined ? [n] : model.nodes.filter((x) => x.spaceId === sid)
      const cen = new THREE.Vector3()
      mates.forEach((x) => cen.add(new THREE.Vector3(x.x, x.y, x.z)))
      cen.divideScalar(mates.length)
      let rad = 0
      mates.forEach((x) => { rad = Math.max(rad, cen.distanceTo(new THREE.Vector3(x.x, x.y, x.z))) })
      const t = n.kind === 'item' ? new THREE.Vector3(n.x, n.y, n.z) : cen
      const out = cen.lengthSq() > 1 ? cen.clone().normalize() : s.camera.position.clone().sub(s.controls.target).normalize()
      flyTo(cen.clone().addScaledVector(out, rad * 2.2 + 12).add(n.kind === 'item' ? t.clone().sub(cen).multiplyScalar(0.5) : new THREE.Vector3()), t)
    },
    reset: () => { refit(true, false) },
    refit: (resetDir, instant) => refit(!!resetDir, !!instant),
    // fit: giữ chữ ký cũ; camera tự vừa theo các chấm và nhãn thực tế, không dùng tâm/bán kính ước lượng
    fit: (_c, _r, resetDir) => refit(!!resetDir, false),
    getView: () => { const s = st.current; return s ? { p: s.camera.position.toArray() as [number, number, number], t: s.controls.target.toArray() as [number, number, number] } : null },
    setView: (v) => { const s = st.current; if (!s) return; s.camera.position.set(...v.p); s.controls.target.set(...v.t); s.tween = null; s.autoFit = false; s.controls.update(); request() },
  }), [model]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="km-scene" ref={hostRef}>
      <div className="km-labels" ref={labelsRef} aria-hidden="true" />
      <div className="km-tip" ref={tipRef} aria-hidden="true" style={{ display: 'none' }} />
    </div>)
})

export default Scene3D
