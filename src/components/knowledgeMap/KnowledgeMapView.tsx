// Bản đồ tri thức: thanh tín hiệu, tìm kiếm, bộ lọc, cảnh 3D (nạp lười) hoặc danh sách dự phòng, bảng chi tiết bên phải.
// Dùng cho trang /ban-do-tri-thuc và tab "Bản đồ" của Tri thức công ty.
// Danh sách là mặc định khi không có WebGL, trên điện thoại hoặc máy yếu; ở chế độ danh sách không tải thư viện 3D.
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import clsx from 'clsx'
import { AlertTriangle, ArrowLeft, Box, ChevronRight, CircleHelp, Clock, Crosshair, Layers, List, Maximize, Search, SlidersHorizontal, Tag as TagIcon, User, X } from 'lucide-react'
import { get } from '../../lib/api'
import { STATUS_LABEL, TYPE_LABEL } from '../../lib/format'
import {
  buildModel, DEFAULT_FILTERS, KIND_LABEL, LINK_LABEL, linkStats, moduleGraph, fetchGraph, lowPower, mockGraph, mockTea, prefersReducedMotion, webglOk,
  C, TYPE_COLOR, type Filters, type GItem, type Graph, type MapNode, type Model,
} from './model'
import type { SceneHandle } from './Scene3D'
import ModulePanel, { RelatedList, type MModule, type ModuleData } from './ModulePanel'
import ZoneList from './ZoneList'
import { ColPanel, Crumbs, CrumbPick, HelpLegend, LinksMenu, MoreMenu, type PickItem } from './ZoneControls'
import { ALL_KINDS, buildZoneModel, colKey, layoutZones, noColId, STRONG_KINDS, zoneStats, type Nav } from './zoneModel'
import { friendlyName } from '../../lib/friendlyName'

const Scene3D = lazy(() => import('./Scene3D'))

type Mode = '3d' | 'list'
const pct = (x: number) => `${Math.round(x * 100)}%`
const n0 = (x: number) => x.toLocaleString('vi-VN')

interface Hit { key: string; label: string; sub: string; kind: MapNode['kind'] }

export default function KnowledgeMapView({ demo = 0, compact = false, sample = false, full = false, debug = false }: { demo?: number; compact?: boolean; sample?: boolean; full?: boolean; debug?: boolean }) {
  const [real, setGraph] = useState<Graph | null>(null)
  // Dữ liệu mẫu công ty chè: chỉ trong trình duyệt, không ghi vào hệ thống
  const [sampleOn, setSampleOn] = useState(sample)
  const teaSample = useMemo(() => (sampleOn ? mockTea() : null), [sampleOn])
  const docs = teaSample ?? real
  const [error, setError] = useState('')
  const [loadMs, setLoadMs] = useState(0)
  const canGl = useMemo(webglOk, [])
  const narrow = typeof window !== 'undefined' && window.innerWidth < 640
  const weak = useMemo(lowPower, [])
  const [mode, setMode] = useState<Mode>(() => (!canGl || narrow || weak ? 'list' : '3d'))
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS)
  const [expanded, setExpanded] = useState<Set<number>>(new Set())
  const [selKey, setSelKey] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [stats, setStats] = useState<{ buildMs: number; nodes: number; edges: number } | null>(null)
  const reduced = useMemo(prefersReducedMotion, [])
  const sceneRef = useRef<SceneHandle>(null)
  // Kho kiến thức đã chia module (phiên Kho tri thức); lỗi hay chưa có thì bản đồ vẫn chạy
  const [mods, setMods] = useState<ModuleData | null | 'error'>(null)
  const [modsReady, setModsReady] = useState(false)
  const [modCol, setModCol] = useState<number | 'none' | null>(null)
  const [modId, setModId] = useState<number | null>(null)
  const [showFilters, setShowFilters] = useState(false) // bộ lọc thu gọn trong khung 3D
  const [searchOpen, setSearchOpen] = useState(false) // ô tìm trong khung 3D thu thành nút kính lúp
  const [showMods, setShowMods] = useState(false) // danh sách kho kiến thức nổi trong khung 3D

  useEffect(() => {
    let alive = true
    const t0 = performance.now()
    const p = demo > 0 ? Promise.resolve(mockGraph(demo)) : fetchGraph()
    p.then((g) => { if (alive) { setGraph(g); setLoadMs(Math.round(performance.now() - t0)) } })
      .catch((e) => { if (alive) setError(e?.message || 'Không tải được bản đồ') })
    return () => { alive = false }
  }, [demo])

  useEffect(() => {
    if (demo > 0) { setMods({ collections: [], modules: [], documents: [] }); setModsReady(true); return }
    let alive = true
    get<ModuleData>('/knowledge-modules/map', { limit: 2000 })
      .then((d) => { if (alive) setMods(d) }).catch(() => { if (alive) setMods('error') }).finally(() => { if (alive) setModsReady(true) })
    return () => { alive = false }
  }, [demo])

  // Phân loại theo module: mỗi chấm là một module do tài liệu phân mảnh ra, mỗi nhóm là một kho kiến thức. Chưa có module thì theo tài liệu.
  const [by, setBy] = useState<'module' | 'doc'>('module')
  const modGraph = useMemo(() => (docs && !sampleOn && mods && mods !== 'error' ? moduleGraph(docs, mods) : null), [docs, sampleOn, mods])
  const moduleView = mode === '3d' && by === 'module' && !!modGraph
  const lstats = useMemo(() => (modGraph ? linkStats(modGraph) : null), [modGraph])
  const graph = moduleView ? modGraph : docs
  const docTitle = useMemo(() => new Map((mods && mods !== 'error' ? mods.documents : []).map((d) => [d.id, d.title])), [mods])

  // Phân khu (vùng chủ đề lớn từ máy chủ): có thì vẽ và liệt kê theo Phân khu -> Kho -> Module; máy chủ cũ chưa có thì như trước
  const modsOk = mods && mods !== 'error' ? mods : null
  // Tổng số kho: lấy số thống nhất từ API (cùng số với trang Module kiến thức); máy chủ cũ chưa trả thì đếm từ danh sách kho trả về
  const collTotal = modsOk?.stats?.collections_total ?? modsOk?.collections.length ?? 0
  const zoneLayout = useMemo(() => (!sampleOn && modsOk ? layoutZones(modsOk) : null), [sampleOn, modsOk])
  const zoneMode = moduleView && !!zoneLayout && !!modsOk
  const zoneList = mode === 'list' && !sampleOn && !!zoneLayout && !!modsOk
  const [nav, setNav] = useState<Nav>({ zone: null, col: null })
  const [kinds, setKinds] = useState<Set<string>>(new Set(STRONG_KINDS))
  const pendingFit = useRef(false)
  const instantFit = useRef(true) // lần vừa khung đầu tiên (mới mở): nhảy thẳng, không bay
  const prevZoned = useRef<boolean | null>(null)
  // Nhớ chỗ đang xem khi rời chế độ phân khu (đổi "Theo tài liệu", sang Danh sách) để quay lại đúng đường dẫn và cảnh
  const saved = useRef<{ nav: Nav; selKey: string | null; view: ReturnType<NonNullable<typeof sceneRef.current>['getView']> } | null>(null)
  const pendingView = useRef<{ p: [number, number, number]; t: [number, number, number] } | null>(null)
  const navRef = useRef(nav); navRef.current = nav
  const selRef = useRef(selKey); selRef.current = selKey
  const keepPlace = () => { if (zoneModeRef.current) saved.current = { nav: navRef.current, selKey: selRef.current, view: sceneRef.current?.getView() ?? null } }

  const budget = narrow ? 800 : weak ? 1200 : 4000
  const built = useMemo(() => {
    if (!graph || zoneMode) return null
    const t0 = performance.now()
    const m = buildModel(graph, filters, budget, expanded)
    return { m, ms: Math.round(performance.now() - t0) }
  }, [graph, filters, budget, expanded, zoneMode])
  const selModId = zoneMode && selKey && selKey[0] === 'i' ? Number(selKey.slice(1)) : null
  const zbuilt = useMemo(() => {
    if (!zoneMode || !zoneLayout || !modsOk) return null
    const t0 = performance.now()
    const m = buildZoneModel(modsOk, zoneLayout, nav, selModId, kinds)
    return { m, ms: Math.round(performance.now() - t0) }
  }, [zoneMode, zoneLayout, modsOk, nav, selModId, kinds])
  const zstats = useMemo(() => (zoneLayout && modsOk ? zoneStats(modsOk, zoneLayout, kinds) : null), [zoneLayout, modsOk, kinds])
  const model: Model | null = zoneMode ? (zbuilt ? zbuilt.m : null) : built ? built.m : null
  const modelMs = zoneMode ? (zbuilt ? zbuilt.ms : 0) : built ? built.ms : 0

  // Nơ-ron sáng: nguồn của module được chọn, hoặc của mọi module trong kho được chọn
  const litIdx = useMemo(() => {
    if (!model || !mods || mods === 'error' || moduleView) return []
    const ids = new Set<number>()
    if (modId !== null) { const m = mods.modules.find((x) => x.id === modId); if (m) ids.add(m.item_id) }
    else if (modCol !== null) for (const m of mods.modules) if (modCol === 'none' ? m.collection_id === null : m.collection_id === modCol) ids.add(m.item_id)
    const out: number[] = []
    for (const id of ids) { const i = model.byKey.get(`i${id}`); if (i !== undefined) out.push(i) }
    return out
  }, [model, mods, modId, modCol, moduleView])

  const selIdx = model && selKey ? model.byKey.get(selKey) ?? null : null
  const selNode = model && selIdx !== null ? model.nodes[selIdx] : null

  // Điều hướng theo phân khu: mọi thay đổi mức xem đi qua đây để camera bay tới đúng chỗ sau khi mô hình dựng lại
  const navigate = useCallback((n: Nav, sel: string | null = null) => { pendingFit.current = true; setNav(n); setSelKey(sel) }, [])
  const zoneOfCol = useCallback((c: number | null, hint: number | null): number | null => {
    if (c === null) return hint
    if (c < 0) return hint ?? (modsOk?.modules.find((m) => m.collection_id === null)?.zone ?? null)
    return modsOk?.collections.find((x) => x.id === c)?.zone ?? hint
  }, [modsOk])
  const goZone = useCallback((z: number | null) => navigate({ zone: z, col: null }), [navigate])
  const goCol = useCallback((c: number, hint: number | null) => {
    const z = zoneOfCol(c, hint)
    if (z === null) return
    navigate({ zone: z, col: c < 0 ? noColId(z) : c })
  }, [navigate, zoneOfCol])
  const goModule = useCallback((id: number) => {
    const m = modsOk?.modules.find((x) => x.id === id)
    if (!m || m.zone === undefined) return
    const col = m.collection_id ?? noColId(m.zone)
    navigate({ zone: m.zone, col: nav.col !== null && nav.col === col ? col : null }, `i${id}`)
  }, [modsOk, navigate, nav.col])
  const goBack = useCallback(() => {
    if (selModId !== null) { const m = modsOk?.modules.find((x) => x.id === selModId); navigate({ zone: nav.zone ?? m?.zone ?? null, col: nav.col }, null); return }
    if (nav.col !== null) { navigate({ zone: nav.zone, col: null }); return }
    if (nav.zone !== null) navigate({ zone: null, col: null })
  }, [selModId, nav, navigate, modsOk])
  const goKey = useCallback((key: string) => {
    const id = Number(key.slice(1))
    if (key[0] === 'z') goZone(id)
    else if (key[0] === 's') goCol(id, nav.zone)
    else if (key[0] === 'i') goModule(id)
  }, [goZone, goCol, goModule, nav.zone])
  useEffect(() => { // vào chế độ phân khu: khôi phục chỗ đang xem trước đó (nếu còn hợp lệ), không thì nhìn toàn cảnh
    if (!zoneMode) return
    pendingFit.current = true
    const sv = saved.current
    const ok = sv && (sv.nav.zone === null || zoneLayout?.byZone.has(sv.nav.zone)) && (sv.nav.col === null || zoneLayout?.cols.has(sv.nav.col))
    if (sv && ok) { setNav(sv.nav); setSelKey(sv.selKey); pendingView.current = sv.view; instantFit.current = true }
    else { setNav({ zone: null, col: null }); pendingView.current = null }
    saved.current = null
  }, [zoneMode]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { // sau khi mô hình dựng lại: vừa khung vùng cần xem (hoặc khôi phục góc nhìn cũ)
    if (!model) return
    const z = !!model.zoned
    const flipped = prevZoned.current !== null && prevZoned.current !== z
    prevZoned.current = z
    if (!pendingFit.current && !(flipped && !z)) return
    pendingFit.current = false
    const inst = instantFit.current; instantFit.current = false
    const view = pendingView.current; pendingView.current = null
    requestAnimationFrame(() => { if (view && z) sceneRef.current?.setView(view); else sceneRef.current?.refit(!z || model.zoned!.level === 'all', inst) })
  }, [model])

  const select = useCallback((key: string | null, fly = true) => {
    if (zoneMode) { if (key) goKey(key); else setSelKey(null); return }
    setSelKey(key)
    if (key && fly) requestAnimationFrame(() => {
      // mô hình có thể vừa dựng lại (mở cụm): tìm chỉ số theo khóa ở lần vẽ sau
      requestAnimationFrame(() => sceneRef.current && modelRef.current && sceneRef.current.focus(modelRef.current.byKey.get(key) ?? null))
    })
  }, [zoneMode, goKey])
  const modelRef = useRef<Model | null>(null)
  modelRef.current = model
  const zoneLevel = model?.zoned?.level

  const backRef = useRef(goBack)
  backRef.current = goBack
  const zoneModeRef = useRef(zoneMode)
  zoneModeRef.current = zoneMode
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { if (zoneModeRef.current) backRef.current(); else setSelKey(null) } }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const pickModule = (m: MModule) => {
    setModId(m.id)
    if (zoneMode) { goModule(m.id); return }
    if (mode === 'list') return // danh sách (điện thoại): module liên quan hiện ngay dưới module, không mở khung chi tiết che màn hình
    const it = moduleView ? graph?.items.find((x) => x.id === m.id) : graph?.items.find((x) => x.id === m.item_id)
    if (it && model?.collapsed.has(it.space_id)) setExpanded((s) => new Set([...s, it.space_id]))
    select(moduleView ? `i${m.id}` : `i${m.item_id}`)
  }
  const pickCollection = (c: number | 'none' | null) => {
    setModCol(c); setModId(null)
    if (zoneMode) { if (c === null) goZone(null); else if (c === 'none') goCol(-1, nav.zone ?? zoneLayout?.zones[0]?.id ?? null); else goCol(c, nav.zone); return }
    if (moduleView) { if (c === null) setSelKey(null); else select(`s${c === 'none' ? -1 : c}`) } // bấm kho: làm nổi nhóm
  }

  // Nhảy tới: tài liệu trong cụm đang gom thì mở cụm; người, thẻ chưa bật lớp thì bật
  const jump = (h: Hit) => {
    if (!graph) return
    if (zoneMode) { setQ(''); if (h.kind === 'zone') goZone(Number(h.key.slice(1))); else if (h.kind === 'space') { const c = Number(h.key.slice(1)); goCol(c, nav.zone) } else if (h.kind === 'item') goModule(Number(h.key.slice(1))); return }
    if (h.kind === 'item') {
      const it = graph.items.find((x) => `i${x.id}` === h.key)
      if (it && model?.collapsed.has(it.space_id)) setExpanded((s) => new Set([...s, it.space_id]))
    }
    if (h.kind === 'person' && !filters.people) setFilters((f) => ({ ...f, people: true }))
    if (h.kind === 'tag' && !filters.tags) setFilters((f) => ({ ...f, tags: true }))
    setQ('')
    select(h.key)
  }

  const hits: Hit[] = useMemo(() => {
    const s = q.trim().toLowerCase()
    if (!graph || s.length < 2) return []
    const out: Hit[] = []
    const space = new Map(graph.spaces.map((x) => [x.id, x.name]))
    if (zoneMode && modsOk) for (const z of modsOk.zones || []) if (z.label.toLowerCase().includes(s)) out.push({ key: `z${z.id}`, label: z.label, sub: `Phân khu · ${n0(z.size)} module`, kind: 'zone' })
    for (const x of graph.spaces) if (x.name.toLowerCase().includes(s)) out.push({ key: `s${x.id}`, label: x.name, sub: zoneMode ? `Kho · ${n0(x.items)} module` : `Lĩnh vực · ${n0(x.items)} tài liệu`, kind: 'space' })
    const visibleItems = model ? new Set(model.items.map((i) => i.id)) : null
    for (const x of graph.items) {
      if (out.length > 30) break
      if (visibleItems && !visibleItems.has(x.id)) continue
      if (x.title.toLowerCase().includes(s)) out.push({ key: `i${x.id}`, label: x.title, sub: zoneMode ? `Module · ${space.get(x.space_id) || 'Chưa xếp kho'}` : `${TYPE_LABEL[x.type] || 'Tài liệu'} · ${space.get(x.space_id) || ''}`, kind: 'item' })
    }
    for (const x of graph.people) if ((x.name || '').toLowerCase().includes(s)) out.push({ key: `p${x.id}`, label: x.name || 'Người dùng', sub: `Người giữ · ${n0(x.items)} tài liệu`, kind: 'person' })
    for (const x of graph.tags) if (x.name.toLowerCase().includes(s)) out.push({ key: `t${x.id}`, label: `#${x.name}`, sub: `Thẻ · ${n0(x.items)} tài liệu`, kind: 'tag' })
    return out.slice(0, 8)
  }, [q, graph, model, zoneMode, modsOk])

  // Bảng kho bên phải nằm ngay dưới thanh điều khiển nổi, kể cả khi thanh đó xuống hai hàng
  const mainRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const root = mainRef.current
    const ovl = root?.querySelector('.km-ovl')
    if (!root || !ovl) return
    const set = () => root.style.setProperty('--km-ovl-h', `${Math.ceil(ovl.getBoundingClientRect().bottom - root.getBoundingClientRect().top + 8)}px`)
    set()
    const ro = new ResizeObserver(set)
    ro.observe(ovl)
    return () => ro.disconnect()
  }, [mode, zoneMode, model === null]) // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return <div className="km-empty"><AlertTriangle size={20} /> {error}</div>
  if (!graph || !model) return <div className="km-empty" role="status">Đang dựng bản đồ tri thức…</div>

  const t = graph.totals
  const types = [...new Set(graph.items.map((i) => i.type))]
  const setF = (patch: Partial<Filters>) => { setFilters((f) => ({ ...f, ...patch })); setSelKey(null) }
  const nFilters = filters.spaceIds.length + filters.types.length + (filters.status !== 'all' ? 1 : 0)
  const riskSpaces = graph.spaces.filter((s) => s.single_owner_risk)
  const gapSpaces = graph.spaces.filter((s) => s.ask_fail > 0).sort((a, b) => b.ask_fail - a.ask_fail)

  const toolbar = (
    <>
      <div className="km-signals" aria-label="Tóm tắt kho tri thức">
        <span className="km-sig">{(zoneMode || zoneList) && zstats
          ? <><b>{n0(zstats.zones)}</b> phân khu · <b>{n0(collTotal)}</b> kho · <b>{n0(modsOk?.stats?.modules ?? t.items)}</b> module · <b>{n0(modsOk?.stats?.links ?? lstats?.links ?? 0)}</b> liên kết · <b title="Tỉ lệ liên kết nối hai phân khu khác nhau">{String(zstats.crossPct).replace('.', ',')}%</b> chéo vùng</>
          : moduleView
            ? <><b>{n0(t.items)}</b> module · <b>{n0(lstats?.links ?? 0)}</b> liên kết · <b>{n0(t.spaces)}</b> kho kiến thức · <b title="Module chưa nối với module nào khác">{lstats ? lstats.isolatedPct : 0}%</b> chưa nối</>
            : <><b>{n0(t.items)}</b> tài liệu · <b>{n0(t.spaces)}</b> lĩnh vực · <b>{n0(t.people)}</b> người giữ</>}</span>
        <button className={clsx('km-sig warn', !riskSpaces.length && 'zero')} disabled={!riskSpaces.length} onClick={() => riskSpaces[0] && select(`s${riskSpaces[0].id}`)}
          title="Lĩnh vực có một người giữ từ 70% tài liệu trở lên">
          <User size={15} /><b>{t.single_owner_spaces}</b> lĩnh vực phụ thuộc một người
        </button>
        <button className={clsx('km-sig amber', filters.status === 'overdue' && 'on', !t.overdue && 'zero')} disabled={!t.overdue} onClick={() => setF({ status: filters.status === 'overdue' ? 'all' : 'overdue' })}
          aria-pressed={filters.status === 'overdue'}>
          <Clock size={15} /><b>{n0(t.overdue)}</b> tài liệu quá hạn kiểm tra lại
        </button>
        <button className={clsx('km-sig bad', !t.ask_fail && 'zero')} disabled={!gapSpaces.length} onClick={() => gapSpaces[0] && select(`s${gapSpaces[0].id}`)}
          title={`Số câu hỏi không tìm được tài liệu trả lời trong ${graph.thresholds.ask_days} ngày, theo lĩnh vực`}>
          <CircleHelp size={15} /><b>{n0(t.ask_fail)}</b> câu hỏi chưa có tài liệu ({graph.thresholds.ask_days} ngày)
        </button>
      </div>

      <div className="km-bar">
        <div className="km-search">
          <Search size={17} aria-hidden="true" />
          <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={zoneMode || zoneList ? 'Tìm phân khu, kho, module…' : 'Tìm lĩnh vực, tài liệu, người, thẻ…'} aria-label="Tìm trên bản đồ"
            onKeyDown={(e) => { if (e.key === 'Enter' && hits[0]) jump(hits[0]) }} />
          {hits.length > 0 && (
            <ul className="km-hits" role="listbox">
              {hits.map((h) => <li key={h.key}><button role="option" aria-selected={false} onClick={() => jump(h)}><span>{h.label}</span><small>{h.sub}</small></button></li>)}
            </ul>)}
        </div>
        {mode === '3d' && !zoneMode && <button className="btn outline km-ftoggle" aria-expanded={showFilters} onClick={() => setShowFilters((v) => !v)}><SlidersHorizontal size={15} />Bộ lọc{nFilters > 0 ? ` (${nFilters})` : ''}</button>}
        <div className={clsx('km-filters', (mode === '3d' && !showFilters) || zoneMode || zoneList ? 'closed' : '')}>
          <select className="select" aria-label="Lọc theo nhóm" value={filters.spaceIds[0] ?? ''} onChange={(e) => setF({ spaceIds: e.target.value ? [Number(e.target.value)] : [] })}>
            <option value="">Mọi nhóm</option>
            {graph.spaces.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.items})</option>)}
          </select>
          <select className="select" aria-label="Lọc theo loại" value={filters.types[0] ?? ''} onChange={(e) => setF({ types: e.target.value ? [e.target.value] : [] })}>
            <option value="">Mọi loại</option>
            {types.map((x) => <option key={x} value={x}>{TYPE_LABEL[x] || KIND_LABEL[x] || x}</option>)}
          </select>
          <select className="select" aria-label="Lọc theo trạng thái" value={filters.status} onChange={(e) => setF({ status: e.target.value as Filters['status'] })}>
            <option value="all">Mọi trạng thái</option>
            <option value="overdue">Quá hạn kiểm tra lại</option>
            <option value="official">Nguồn chính thống</option>
            {graph.items.some((i) => i.restricted) && <option value="restricted">Hạn chế</option>}
          </select>
          <div className="km-toggles">
            <label className="km-chk"><input type="checkbox" checked={filters.people} onChange={(e) => setF({ people: e.target.checked })} />Người giữ</label>
            <label className="km-chk"><input type="checkbox" checked={filters.tags} onChange={(e) => setF({ tags: e.target.checked })} />Thẻ chủ đề</label>
          </div>
        </div>
        <div className="km-actions">
          <div className="seg" role="group" aria-label="Cách xem">
            <button className={clsx(mode === '3d' && 'on')} disabled={!canGl} onClick={() => setMode('3d')} title={canGl ? 'Bản đồ 3D' : 'Máy này không hỗ trợ đồ họa 3D'}><Box size={15} />3D</button>
            <button className={clsx(mode === 'list' && 'on')} onClick={() => { keepPlace(); setMode('list') }}><List size={15} />Danh sách</button>
          </div>
          {mode === '3d' && modGraph && <div className="seg" role="group" aria-label="Phân loại theo"><button className={clsx(by === 'module' && 'on')} onClick={() => { setBy('module'); setSelKey(null) }}>Theo module</button><button className={clsx(by === 'doc' && 'on')} onClick={() => { keepPlace(); setBy('doc'); setSelKey(null) }}>Theo tài liệu</button></div>}
          {!sampleOn && demo === 0 && !zoneMode && <button className="btn outline" onClick={() => { setSampleOn(true); setSelKey(null) }} title="Dữ liệu mẫu chỉ có trong trình duyệt, không lưu vào hệ thống">Xem với dữ liệu mẫu</button>}
          {mode === '3d' && !zoneMode && <button className="btn outline" aria-expanded={showMods} onClick={() => setShowMods((v) => !v)}><Layers size={15} />Kho kiến thức</button>}
          {mode === '3d' && !zoneMode && <button className="btn outline" onClick={() => { setSelKey(null); sceneRef.current?.reset() }}><Crosshair size={15} />Về toàn cảnh</button>}
          {nFilters > 0 && <button className="btn ghost" onClick={() => setF({ spaceIds: [], types: [], status: 'all' })}>Bỏ lọc ({nFilters})</button>}
        </div>
      </div>

    </>
  )
  const zoneItems: PickItem[] = zoneLayout ? zoneLayout.zones.map((z) => ({ id: z.id, label: z.label, n: z.size, color: z.color })) : []
  const colItems = (z: number | null): PickItem[] => (z !== null && zoneLayout ? (zoneLayout.byZone.get(z)?.cols || []).map((c) => ({ id: c, label: zoneLayout.cols.get(c)!.name, n: zoneLayout.cols.get(c)!.size })) : [])
  const curZone = selModId !== null ? (modsOk?.modules.find((x) => x.id === selModId)?.zone ?? nav.zone) : nav.zone
  const searchEl = (
    <div className="km-search">
      <Search size={16} aria-hidden="true" />
      <input className="input" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm phân khu, kho, module…" aria-label="Tìm trên bản đồ"
        onBlur={() => { if (!q) setSearchOpen(false) }}
        onKeyDown={(e) => { if (e.key === 'Enter' && hits[0]) jump(hits[0]); if (e.key === 'Escape') { e.stopPropagation(); setQ(''); setSearchOpen(false) } }} />
      {hits.length > 0 && (
        <ul className="km-hits" role="listbox">
          {hits.map((h) => <li key={h.key}><button role="option" aria-selected={false} onClick={() => jump(h)}><span>{h.label}</span><small>{h.sub}</small></button></li>)}
        </ul>)}
    </div>)
  const zoneBar = zoneMode && zoneLayout && modsOk ? (() => {
    const M = selModId !== null ? modsOk.modules.find((x) => x.id === selModId) : null
    const crumbItems: { key: string; node: React.ReactNode }[] = [
      { key: 'title', node: <span className="km-crumb-title">Bộ não tri thức</span> },
      { key: 'all', node: curZone !== null || M ? <button className="km-crumb-link" onClick={() => goZone(null)}>Toàn cảnh</button> : <span className="km-crumb-cur">Toàn cảnh</span> },
    ]
    const Z = curZone !== null ? zoneLayout.byZone.get(curZone) : null
    crumbItems.push({ key: 'zone', node: <CrumbPick label={Z ? Z.label : 'Chọn phân khu'} dot={Z?.color} items={zoneItems} value={curZone} ariaLabel="Đổi phân khu" onPick={(id) => goZone(id)} /> })
    if (Z) crumbItems.push({ key: 'col', node: <CrumbPick label={nav.col !== null ? zoneLayout.cols.get(nav.col)?.name || 'Kho' : 'Tất cả kho'} items={colItems(curZone)} value={nav.col} ariaLabel="Đổi kho" onPick={(id) => goCol(id, curZone)} /> })
    if (M) crumbItems.push({ key: 'mod', node: <span className="km-crumb-cur" title={M.title}>{M.title}</span> })
    return (
      <>
        <div className="km-ovl">
          <div className="km-ovl-box km-ovl-l"><Crumbs back={goBack} canBack={curZone !== null || !!M} items={crumbItems} /></div>
          <div className="km-ovl-box km-ovl-r">
            {searchOpen || q ? searchEl : <button className="km-pop-btn km-ico" aria-label="Tìm trên bản đồ" onClick={() => setSearchOpen(true)}><Search size={17} /></button>}
            <LinksMenu all={ALL_KINDS} labels={LINK_LABEL} on={kinds} onToggle={(k, v) => setKinds((o) => { const n = new Set(o); if (v) n.add(k); else n.delete(k); return n })} />
            <div className="seg" role="group" aria-label="Cách xem">
              <button className="on" onClick={() => setMode('3d')}><Box size={15} />3D</button>
              <button onClick={() => { keepPlace(); setMode('list') }}><List size={15} />Danh sách</button>
            </div>
            <MoreMenu items={[{ label: 'Vừa khung', on: () => sceneRef.current?.refit(zoneLevel === 'all', false) }, { label: 'Danh sách', on: () => { keepPlace(); setMode('list') } }, { label: 'Theo tài liệu', on: () => { keepPlace(); setBy('doc'); setSelKey(null) } }, { label: 'Kho kiến thức', on: () => setShowMods((v) => !v) }, ...(!sampleOn && demo === 0 ? [{ label: 'Xem với dữ liệu mẫu', on: () => { setSampleOn(true); setSelKey(null) } }] : [])]} />
          </div>
        </div>
        {zstats && <p className="km-zstat">{n0(zstats.zones)} phân khu · {n0(collTotal)} kho · {n0(modsOk.stats?.modules ?? 0)} module · {n0(modsOk.stats?.links ?? 0)} liên kết · {String(zstats.crossPct).replace('.', ',')}% nối chéo vùng</p>}
      </>)
  })() : null
  const modulePanel = <ModulePanel data={sampleOn ? { collections: [], modules: [], documents: [] } : mods} state={modsReady ? 'ready' : 'loading'} collection={modCol} moduleId={modId} onCollection={pickCollection} onModule={pickModule} />

  return (
    <div className={clsx('km', compact && 'compact', full && 'km-full', mode === '3d' && 'km-3d', (zoneMode || zoneList) && 'zoned-on')}>
      {(demo > 0 || sampleOn) && <div className="km-demo" role="note">{sampleOn ? 'Đang xem dữ liệu mẫu của một công ty chè (12 lĩnh vực)' : `Dữ liệu giả lập ${n0(demo)} tài liệu`}, chỉ có trong trình duyệt này, không lưu vào hệ thống.{sampleOn && ' '}{sampleOn && <button className="km-link" onClick={() => setSampleOn(false)}> Quay về dữ liệu thật</button>}</div>}
      {mode === 'list' && toolbar}

      <div className={clsx('km-body', mode === 'list' && 'list', zoneMode && 'zoned')}>
        {mode === '3d' ? (
          <div className="km-main" ref={mainRef}>
            <Suspense fallback={<div className="km-empty" role="status">Đang tải bản đồ 3D…</div>}>
              <Scene3D ref={sceneRef} model={model} selected={selIdx} lit={litIdx} reducedMotion={reduced} onStats={setStats}
                onSelect={(i) => {
                  if (i === null) { setSelKey(null); return }
                  const nd = model.nodes[i]
                  if (!zoneMode) { setSelKey(nd.key); return }
                  if (nd.kind === 'zone' || (nd.kind === 'edge' && nd.key.startsWith('go'))) goZone(nd.id)
                  else if (nd.kind === 'space') goCol(nd.spaceId === -1 ? noColId(nav.zone ?? 0) : nd.id, nav.zone)
                  else if (nd.kind === 'item') { // toàn cảnh: chạm vào một chấm hay vùng của phân khu thì mở phân khu đó; đã vào phân khu thì mở module
                    const mz = modsOk?.modules.find((x) => x.id === nd.id)?.zone
                    if (model.zoned?.level === 'all' && mz !== undefined) goZone(mz); else goModule(nd.id)
                  }
                }}
                onFail={() => setMode('list')} />
              {!showMods && !zoneMode && <Legend collapsed={model.collapsed.size} modules={moduleView} links={!!lstats && lstats.links > 0} />}
              {zoneMode && <HelpLegend><ZoneLegend /></HelpLegend>}
              {zoneMode && <button className="km-fit" aria-label="Vừa khung" title="Vừa khung: thu phóng để thấy trọn vùng đang xem" onClick={() => sceneRef.current?.refit(zoneLevel === 'all', false)}><Maximize size={16} /><span>Vừa khung</span></button>}
            </Suspense>
            {!zoneMode && <div className="km-overlay">{toolbar}</div>}
            {zoneBar}
            {zoneMode && curZone !== null && selModId === null && <ColPanel key={curZone} title={zoneLayout?.byZone.get(curZone)?.label || 'Kho'} items={colItems(curZone)} value={nav.col} onPick={(id) => goCol(id, curZone)} initialOpen={!narrow} />}
            {showMods && <div className="km-modsheet">{modulePanel}</div>}
          </div>
        ) : (
          zoneList && modsOk ? <ZoneList data={modsOk} q={q} docTitle={docTitle} />
            : <ListView graph={graph} items={model.items} q={q} onPick={(key) => setSelKey(key)} selKey={selKey} />
        )}
        {selKey && !zoneList && <SidePanel graph={graph} docTitle={docTitle} node={selNode} nodeKey={selKey} demo={demo > 0} onClose={() => setSelKey(null)} onPick={(k) => select(k)}
          onExpand={(id) => { setExpanded((s) => new Set([...s, id])) }}
          onOnly={(id) => setF({ spaceIds: [id] })} />}
      </div>

      {mode === 'list' && !zoneList && modulePanel}

      <p className="km-meta">
        {t.truncated && <>Kho có {n0(t.items)} tài liệu, bản đồ vẽ {n0(t.shown_items)} tài liệu đáng chú ý nhất. </>}
        {model.collapsed.size > 0 && mode === '3d' && <>{model.collapsed.size} lĩnh vực lớn được gom thành cụm cho mượt, bấm vào cụm để mở. </>}
        {zoneMode && model.zoned && <span className="km-perf" hidden={!debug} data-level={model.zoned.level} data-lines={model.zoned.bundles + model.zoned.links}>Mức xem: {{ all: 'toàn cảnh', zone: 'phân khu', col: 'kho', module: 'module' }[model.zoned.level]} · {n0(model.zoned.bundles)} bó dây + {n0(model.zoned.links)} liên kết lẻ · </span>}
        <span className="km-perf" hidden={!debug}>Tải {n0(loadMs)} ms · dựng {n0(modelMs)} ms{stats && mode === '3d' ? ` · vẽ ${n0(stats.buildMs)} ms · ${n0(stats.nodes)} nút, ${n0(stats.edges)} đường nối` : ''}</span>
      </p>
    </div>)
}

function ZoneLegend() {
  return (
    <div className="km-legend-in">
      <ul>
        <li><i className="dot" />Một chấm là một module; cụm chấm là một kho; mảng màu là một phân khu</li>
        <li>Đám mây càng lớn, phân khu càng nhiều module</li>
        <li><i className="line thick" />Nét đậm gộp các liên kết giữa hai phân khu, số ở giữa là số liên kết</li>
      </ul>
      <small>Bấm tên phân khu để vào xem, tên kho để thu hẹp, chấm để xem module · Esc hoặc ← để ra</small>
    </div>)
}

function Legend({ collapsed, modules, links }: { collapsed: number; modules: boolean; links: boolean }) {
  const dot = (c: string) => <i style={{ background: c }} />
  return (
    <div className="km-legend">
      <ul>
        <li>{dot('#41985b')}{modules ? 'Một chấm là một module (phần kiến thức tách từ tài liệu)' : 'Một chấm là một tài liệu'}</li>
        {modules && links && <li><i className="line" />Đường nối là liên kết giữa hai module (bước kế tiếp, nhắc tới, cùng đối tượng, gần giống); càng đậm càng chặt</li>}
        {!modules && <li>{dot(C.spaceRisk)}Nhóm phụ thuộc một người (một người giữ từ 70% tài liệu)</li>}
        {collapsed > 0 && <li><i className="ring" />Nhóm đã gom, bấm để mở</li>}
      </ul>
      <small>Kéo để xoay · cuộn để phóng · bấm chấm xem thông tin, bấm tên nhóm để làm nổi nhóm</small>
    </div>)
}

// ---------------------------------------------------------------- danh sách dự phòng (điện thoại, máy yếu, không WebGL)
function ListView({ graph, items, q, onPick, selKey }: { graph: Graph; items: GItem[]; q: string; onPick: (key: string) => void; selKey: string | null }) {
  // Ít lĩnh vực thì mở sẵn cả, nhiều thì để người xem chọn
  const [open, setOpen] = useState<Set<number>>(() => new Set(graph.spaces.length <= 3 ? graph.spaces.map((x) => x.id) : []))
  const [more, setMore] = useState<Record<number, number>>({})
  const s = q.trim().toLowerCase()
  const bySpace = useMemo(() => {
    const m = new Map<number, GItem[]>()
    for (const it of items) { const a = m.get(it.space_id); if (a) a.push(it); else m.set(it.space_id, [it]) }
    for (const a of m.values()) a.sort((x, y) => Number(y.overdue) - Number(x.overdue) || y.views - x.views)
    return m
  }, [items])
  const maxItems = Math.max(1, ...graph.spaces.map((x) => x.items))
  // Lĩnh vực cần chú ý lên trước
  const spaces = [...graph.spaces]
    .filter((x) => bySpace.has(x.id) || x.ask_fail > 0)
    .sort((a, b) => (Number(b.single_owner_risk) + (b.ask_fail ? 1 : 0)) - (Number(a.single_owner_risk) + (a.ask_fail ? 1 : 0)) || b.items - a.items)
  return (
    <div className="km-list">
      {spaces.map((sp) => {
        const list = (bySpace.get(sp.id) || []).filter((it) => !s || it.title.toLowerCase().includes(s))
        if (s && !list.length && !sp.name.toLowerCase().includes(s)) return null
        const isOpen = open.has(sp.id) || (!!s && list.length > 0)
        const limit = more[sp.id] || 30
        return (
          <section key={sp.id} className={clsx('km-card', selKey === `s${sp.id}` && 'on')}>
            <button className="km-card-head" aria-expanded={isOpen} onClick={() => setOpen((o) => { const n = new Set(o); if (n.has(sp.id)) n.delete(sp.id); else n.add(sp.id); return n })}>
              <span className="km-card-title">{sp.name}</span>
              <span className="km-bar2" aria-hidden="true"><i style={{ width: `${Math.max(2, (sp.items / maxItems) * 100)}%` }} /></span>
              <span className="km-card-n">{n0(sp.items)} tài liệu</span>
            </button>
            <div className="km-badges">
              {sp.single_owner_risk && sp.top_holder && <span className="km-b warn"><User size={13} />{sp.top_holder.name || 'Một người'} giữ {pct(sp.top_holder_share)}</span>}
              {sp.overdue > 0 && <span className="km-b amber"><Clock size={13} />{sp.overdue} quá hạn</span>}
              {sp.ask_fail > 0 && <span className="km-b bad"><CircleHelp size={13} />{sp.ask_fail} câu hỏi chưa có tài liệu</span>}
              <button className="km-b link" onClick={() => onPick(`s${sp.id}`)}>Chi tiết</button>
            </div>
            {isOpen && (
              <ul className="km-rows">
                {list.slice(0, limit).map((it) => (
                  <li key={it.id}>
                    <Link to={`/items/${it.id}`}>
                      <i style={{ background: it.overdue ? C.itemOverdue : it.official ? C.itemOfficial : C.item }} aria-hidden="true" />
                      <span className="t">{it.title}</span>
                      <small>{TYPE_LABEL[it.type] || 'Tài liệu'}{it.overdue ? ' · quá hạn' : ''}{it.views ? ` · ${it.views} lượt xem` : ''}</small>
                    </Link>
                  </li>))}
                {list.length > limit && <li><button className="btn ghost" onClick={() => setMore((m) => ({ ...m, [sp.id]: limit + 60 }))}>Xem thêm {Math.min(60, list.length - limit)} tài liệu</button></li>}
                {!list.length && <li className="km-none">Chưa có tài liệu nào trong lĩnh vực này.</li>}
              </ul>)}
          </section>)
      })}
    </div>)
}

// ---------------------------------------------------------------- bảng chi tiết
function SidePanel({ graph, docTitle, node, nodeKey, demo, onClose, onPick, onExpand, onOnly }: {
  graph: Graph; docTitle: Map<number, string>; node: MapNode | null; nodeKey: string; demo: boolean
  onClose: () => void; onPick: (key: string) => void; onExpand: (spaceId: number) => void; onOnly: (spaceId: number) => void
}) {
  const kind = nodeKey[0]
  const id = Number(nodeKey.slice(1))
  const [summary, setSummary] = useState<string | null>(null)
  useEffect(() => {
    setSummary(null)
    if (kind !== 'i' || demo || graph.items.find((x) => x.id === id)?.moduleOf !== undefined) return // module thì không có tóm tắt riêng
    let alive = true
    // Tóm tắt lấy riêng khi bấm, qua API xem tài liệu (đã kiểm quyền); bản đồ không gửi nội dung
    get<{ summary?: string | null }>(`/items/${id}`).then((r) => { if (alive) setSummary(r?.summary || '') }).catch(() => { if (alive) setSummary('') })
    return () => { alive = false }
  }, [nodeKey]) // eslint-disable-line react-hooks/exhaustive-deps

  const modMode = graph.items.some((x) => x.moduleOf !== undefined)
  const spaceName = (sid: number) => graph.spaces.find((s) => s.id === sid)?.name || 'Lĩnh vực'
  const personName = (pid: number) => graph.people.find((p) => p.id === pid)?.name || 'Người dùng'
  let body = null
  if (kind === 'i') {
    const it = graph.items.find((x) => x.id === id)
    if (it && it.moduleOf !== undefined) body = (
      <>
        <p className="km-kind">Module · {KIND_LABEL[it.type] || 'Khác'}</p>
        <h3>{it.title}</h3>
        <dl>
          <dt>Kho kiến thức</dt><dd><button className="km-link" onClick={() => onPick(`s${it.space_id}`)}>{spaceName(it.space_id)}</button></dd>
          <dt>Tài liệu nguồn</dt><dd>{docTitle.get(it.moduleOf) || 'Tài liệu nguồn'}</dd>
        </dl>
        <h4 className="km-rel-h">Liên quan</h4>
        <RelatedList moduleId={id} onPick={(mid) => onPick(`i${mid}`)} />
        <Link className="btn primary km-open" to={`/items/${it.moduleOf}`}>Mở tài liệu nguồn</Link>
      </>)
    else if (it) body = (
      <>
        <p className="km-kind">{TYPE_LABEL[it.type] || 'Tài liệu'} · {STATUS_LABEL[it.status] || it.status}</p>
        <h3>{it.title}</h3>
        <div className="km-badges">
          {it.overdue && <span className="km-b amber"><Clock size={13} />Quá hạn kiểm tra lại{it.next_review_date ? ` (hạn ${it.next_review_date.split('-').reverse().join('/')})` : ''}</span>}
          {it.official && <span className="km-b">Nguồn chính thống</span>}
          {it.restricted && <span className="km-b dark">Hạn chế</span>}
        </div>
        {summary === null && !demo ? <p className="km-sum muted">Đang lấy tóm tắt…</p> : summary ? <p className="km-sum">{summary.length > 280 ? `${summary.slice(0, 280)}…` : summary}</p> : null}
        <dl>
          <dt>Lĩnh vực</dt><dd><button className="km-link" onClick={() => onPick(`s${it.space_id}`)}>{spaceName(it.space_id)}</button></dd>
          <dt>Người phụ trách</dt><dd>{personName(it.owner_id)}</dd>
          <dt>Lượt xem {graph.thresholds.view_days} ngày</dt><dd>{n0(it.views)}</dd>
        </dl>
        {!demo && <Link className="btn primary km-open" to={`/items/${it.id}`}>Mở tài liệu</Link>}
      </>)
  } else if (kind === 's') {
    const s = graph.spaces.find((x) => x.id === id)
    if (s) body = (
      <>
        <p className="km-kind">{graph.items.some((x) => x.moduleOf !== undefined) ? 'Kho kiến thức' : 'Lĩnh vực'}{node?.kind === 'cluster' ? ' · đang gom thành cụm' : ''}</p>
        <h3>{s.name}</h3>
        {s.single_owner_risk && s.top_holder && (
          <p className="km-alert warn"><AlertTriangle size={16} /><span><b>Phụ thuộc một người:</b> {s.top_holder.name || 'một người'} giữ {s.top_holder.items}/{s.items} tài liệu ({pct(s.top_holder_share)}). Nếu người này nghỉ, lĩnh vực này dễ mất kinh nghiệm.</span></p>)}
        {s.ask_fail > 0 && (
          <p className="km-alert bad"><CircleHelp size={16} /><span><b>Thiếu tài liệu:</b> {s.ask_fail} câu hỏi trong {graph.thresholds.ask_days} ngày qua chưa tìm được tài liệu trả lời.</span></p>)}
        {modMode ? <dl><dt>Số module</dt><dd>{n0(s.items)}</dd></dl> : (
          <dl>
            <dt>Tài liệu</dt><dd>{n0(s.items)}</dd>
            <dt>Số người giữ</dt><dd>{n0(s.holders)}</dd>
            {s.top_holder && <><dt>Giữ nhiều nhất</dt><dd>{s.top_holder.name || 'Người dùng'} ({pct(s.top_holder_share)})</dd></>}
            <dt>Quá hạn kiểm tra lại</dt><dd>{n0(s.overdue)}</dd>
            <dt>Lượt xem {graph.thresholds.view_days} ngày</dt><dd>{n0(s.views)}</dd>
            {s.owner && <><dt>Phụ trách lĩnh vực</dt><dd>{friendlyName(s.owner.name) || 'Người dùng'}</dd></>}
          </dl>)}
        <div className="km-btns">
          {node?.kind === 'cluster' && <button className="btn primary" onClick={() => onExpand(s.id)}>Mở cụm</button>}
          <button className="btn outline" onClick={() => onOnly(s.id)}>{modMode ? 'Chỉ xem kho này' : 'Chỉ xem lĩnh vực này'}</button>
          {!demo && !modMode && <Link className="btn outline" to={`/kho-tri-thuc?kho=all&xem=ds&space_id=${s.id}`}>Danh sách tài liệu</Link>}
        </div>
      </>)
  } else if (kind === 'p') {
    const p = graph.people.find((x) => x.id === id)
    const spaces = graph.spaces.filter((s) => s.top_holder?.id === id)
    if (p) body = (
      <>
        <p className="km-kind">Người giữ tài liệu</p>
        <h3>{p.name || 'Người dùng'}</h3>
        <dl>
          <dt>Tài liệu đang giữ</dt><dd>{n0(p.items)}</dd>
          {spaces.length > 0 && <><dt>Giữ nhiều nhất ở</dt><dd>{spaces.map((s) => s.name).join(', ')}</dd></>}
        </dl>
        {!demo && <Link className="btn outline km-open" to={`/kho-tri-thuc?kho=all&xem=ds&owner_id=${p.id}`}>Tài liệu người này giữ</Link>}
      </>)
  } else if (kind === 't') {
    const tg = graph.tags.find((x) => x.id === id)
    if (tg) body = (
      <>
        <p className="km-kind">Thẻ chủ đề</p>
        <h3><TagIcon size={16} /> {tg.name}</h3>
        <p className="km-sum">Các tài liệu cùng thẻ được coi là liên quan với nhau.</p>
        <dl><dt>Tài liệu mang thẻ</dt><dd>{n0(tg.items)}</dd></dl>
        {!demo && <Link className="btn outline km-open" to={`/kho-tri-thuc?kho=all&xem=ds&tag=${tg.id}`}>Xem các tài liệu này</Link>}
      </>)
  }
  return (
    <aside className="km-panel" aria-label="Chi tiết">
      <button className="km-close" onClick={onClose} aria-label="Đóng"><X size={18} /></button>
      {body || <p className="km-sum muted">Mục này không còn trên bản đồ (đã bị lọc).</p>}
    </aside>)
}

