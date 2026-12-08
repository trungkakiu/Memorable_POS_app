// Trang Cài đặt của quản trị (route /admin-settings), bố cục kiểu Cài đặt Windows: cột trái là danh mục, bên phải là nội dung.
// Danh mục ghi trên URL (?muc=ai, ?khoa=... để nhảy tới một dòng). Lưu theo từng danh mục, chỉ gửi khóa đã đổi, mỗi khóa một lệnh PUT như API có sẵn.
import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import clsx from 'clsx'
import { Bell, ChevronRight, Ellipsis, KeyRound, Plus, Search as SearchIcon, ShieldCheck, Sparkles, UploadCloud, Wrench } from 'lucide-react'
import { ApiError, put, useGet } from '../lib/api'
import { Empty, Field, Modal, PageHeader, SearchBox } from '../components/ui'
import { ErrorBox, Loading } from '../components/shared'
import { toast } from '../store/ui'
import { AiStatusLine, type AiStatus } from '../components/settings/AiStatusLine'
import { NotifyInfo, SecurityInfo } from '../components/settings/InfoPanels'
import { Maintenance } from '../components/settings/Maintenance'
import { AiProviders } from '../components/settings/AiProviders'
import { TtsSettings } from '../components/settings/TtsSettings'
import { Channels } from '../components/settings/Channels'
import { SettingRow } from '../components/settings/SettingRow'
import { HelpTip } from '../components/settings/HelpTip'
import { useLeaveGuard, type NextPath } from '../components/settings/useLeaveGuard'
import { CATEGORIES, buildDefs, canon, effective, searchAll, toSend, validate, type CatId, type SettingDef, type SettingRowData } from '../components/settings/registry'
import PageGoal from '../components/admin/PageGoal'

const ICONS: Record<CatId, ReactNode> = {
  ai: <Sparkles size={17} />, 'tro-ly-ai': <KeyRound size={17} />, 'tim-kiem': <SearchIcon size={17} />, 'tai-len': <UploadCloud size={17} />, 'thong-bao': <Bell size={17} />,
  'bao-mat': <ShieldCheck size={17} />, 'bao-tri': <Wrench size={17} />, khac: <Ellipsis size={17} />,
}
const catOf = (v: string | null): CatId => (CATEGORIES.some((c) => c.id === v) ? (v as CatId) : 'ai')
const catLabel = (id: CatId) => CATEGORIES.find((c) => c.id === id)?.label ?? ''

const saveErrText = (e: unknown) => {
  if (e instanceof ApiError) {
    if (e.status === 0) return 'Không kết nối được máy chủ, chưa lưu.'
    if (e.status === 401) return 'Phiên đăng nhập đã hết, chưa lưu.'
    if (e.status === 403) return 'Bạn không có quyền đổi cài đặt này.'
    if (e.status === 400 || e.status === 422) return 'Máy chủ không nhận giá trị này.'
    return `Máy chủ báo lỗi (mã ${e.status}), chưa lưu.`
  }
  return 'Có lỗi, chưa lưu.'
}

export default function Settings() {
  const { data, loading, error, reload } = useGet<SettingRowData[]>('/admin/settings')
  const status = useGet<AiStatus>('/ai/status')
  const [sp, setSp] = useSearchParams()
  const location = useLocation()
  const muc = catOf(sp.get('muc'))
  const khoa = sp.get('khoa')
  const [q, setQ] = useState('')
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [saveErrors, setSaveErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const [flash, setFlash] = useState<string | null>(null)
  const [adding, setAdding] = useState<{ key: string; value: string; description: string; error: string } | null>(null)

  const rows = data || []
  const rawOf = useMemo(() => new Map(rows.map((r) => [r.key_name, r])), [data])
  const defs = useMemo(() => buildDefs(rows, status.data?.features || []), [data, status.data])
  const defOf = useMemo(() => new Map(defs.map((d) => [d.key, d])), [defs])
  const shown = useMemo(() => defs.filter((d) => d.cat === muc && !d.managed), [defs, muc])
  const groups = useMemo(() => Array.from(new Set(shown.map((d) => d.group))), [shown])
  const hits = useMemo(() => searchAll(defs, q), [defs, q])
  const cat = CATEGORIES.find((c) => c.id === muc)!

  const dirtyKeys = Object.keys(drafts)
  const invalid = dirtyKeys.filter((k) => { const d = defOf.get(k); return d ? !!validate(d, drafts[k]) : false })

  function change(def: SettingDef, v: string) {
    const savedValue = effective(def, rawOf.get(def.key)?.value)
    setSaveErrors((e) => { if (!e[def.key]) return e; const n = { ...e }; delete n[def.key]; return n })
    setDrafts((old) => {
      const n = { ...old }
      const same = def.secret ? v === '' : canon(def, v) === canon(def, savedValue)
      if (same) delete n[def.key]; else n[def.key] = v
      return n
    })
  }

  async function save(): Promise<boolean> {
    if (invalid.length) { document.getElementById(`st-${invalid[0]}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }); return false }
    const list = Object.entries(drafts)
    if (!list.length) return true
    setSaving(true)
    const failed: Record<string, string> = {}
    let ok = 0
    for (const [key, value] of list) {
      const def = defOf.get(key)
      if (!def) continue
      try {
        await put(`/admin/settings/${encodeURIComponent(key)}`, { value: toSend(def, value), description: rawOf.get(key)?.description || undefined })
        ok++
      } catch (e) { failed[key] = saveErrText(e) }
    }
    await reload()
    void status.reload()
    setRefreshKey((n) => n + 1)
    setDrafts(Object.fromEntries(list.filter(([k]) => failed[k])))
    setSaveErrors(failed)
    setSaving(false)
    const nFail = Object.keys(failed).length
    if (nFail) toast.warn(ok ? `Đã lưu ${ok} thay đổi, còn ${nFail} chưa lưu được.` : `Chưa lưu được ${nFail} thay đổi.`)
    else toast.ok(`Đã lưu ${ok} thay đổi. Có hiệu lực ngay.`)
    return nFail === 0
  }
  function discard() { setDrafts({}); setSaveErrors({}) }

  // ---- Rời danh mục hoặc trang khi chưa lưu
  const [leaving, setLeaving] = useState(false)
  const leaveResolve = useRef<((ok: boolean) => void) | null>(null)
  const askLeave = useCallback(() => new Promise<boolean>((resolve) => {
    leaveResolve.current?.(false)
    leaveResolve.current = resolve
    setLeaving(true)
  }), [])
  const endLeave = (ok: boolean) => { setLeaving(false); leaveResolve.current?.(ok); leaveResolve.current = null }
  const shouldAsk = (next: NextPath) => next.pathname !== location.pathname || catOf(new URLSearchParams(next.search).get('muc')) !== muc
  useLeaveGuard(dirtyKeys.length > 0, shouldAsk, askLeave)

  const go = (id: CatId, key?: string) => setSp(key ? { muc: id, khoa: key } : { muc: id })

  // Nhảy tới dòng theo ?khoa=, đổi danh mục thì về đầu trang
  const lastTarget = useRef<string | null>(null)
  useEffect(() => {
    if (q.trim() || !data) return
    const target = khoa && (defOf.get(khoa)?.cat === muc || muc === 'bao-tri') ? khoa : null
    const stamp = `${location.key}:${target}`
    if (lastTarget.current === stamp) return
    lastTarget.current = stamp
    if (target) {
      window.setTimeout(() => document.getElementById(`st-${target}`)?.scrollIntoView({ block: 'center' }), 40)
      setFlash(target)
      const t = window.setTimeout(() => setFlash(null), 1800)
      return () => window.clearTimeout(t)
    }
    document.querySelector('.app-main')?.scrollTo({ top: 0 })
  }, [khoa, muc, location.key, q, data, defOf])

  async function addKey() {
    if (!adding) return
    const key = adding.key.trim()
    if (!/^[a-z0-9_.]{1,100}$/.test(key)) return setAdding({ ...adding, error: 'Tên khóa chỉ gồm chữ thường không dấu, số, dấu gạch dưới hoặc dấu chấm, tối đa 100 ký tự.' })
    if (adding.value === '') return setAdding({ ...adding, error: 'Hãy nhập giá trị.' })
    setSaving(true)
    try {
      await put(`/admin/settings/${encodeURIComponent(key)}`, { value: adding.value, description: adding.description.trim() || undefined })
      await reload()
      setAdding(null)
      toast.ok('Đã lưu khóa')
    } catch (e) { setAdding({ ...adding, error: saveErrText(e) }) } finally { setSaving(false) }
  }

  const searching = q.trim() !== ''
  return (
    <div className="st-page">
      <PageHeader title="Cài đặt" subtitle="Chỉ quản trị viên. Lưu xong có hiệu lực ngay cho toàn hệ thống." />
      <PageGoal id="cai-dat" />
      <ErrorBox error={error} onRetry={reload} />
      <div className="st-layout">
        <nav className="st-nav" aria-label="Danh mục cài đặt">
          <div className="st-nav-search"><SearchBox value={q} onChange={setQ} placeholder="Tìm cài đặt" /></div>
          <div className="st-nav-list">
            {CATEGORIES.map((c) => (
              <button key={c.id} type="button" className={clsx(muc === c.id && !searching && 'on')} aria-current={muc === c.id && !searching ? 'page' : undefined} onClick={() => { setQ(''); if (muc !== c.id || khoa) go(c.id) }}>
                {ICONS[c.id]}<span>{c.label}</span>
              </button>))}
          </div>
          <label className="st-nav-select">
            <span>Danh mục</span>
            <select className="select" value={muc} onChange={(e) => { setQ(''); go(e.target.value as CatId) }}>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select>
          </label>
        </nav>

        <div className="st-body">
          {searching ? (
            <section className="st-results" aria-label="Kết quả tìm cài đặt">
              <p className="st-results-count">{hits.length ? `${hits.length} kết quả` : ''}</p>
              {hits.length === 0 && <Empty text="Không thấy cài đặt nào khớp." />}
              {hits.map((h) => (
                <button key={h.key} type="button" className="st-hit" onClick={() => { setQ(''); go(h.cat, h.key) }}>
                  <span className="st-hit-path">{catLabel(h.cat)}<ChevronRight size={12} />{h.group}</span>
                  <span className="st-hit-title">{h.title}</span>
                  <span className="st-hit-help">{h.short ?? h.help}</span>
                </button>))}
            </section>
          ) : (
            <>
              <header className="st-head">
                <h2>{ICONS[muc]}{cat.label}<HelpTip label={cat.label}>{cat.desc}</HelpTip></h2>
              </header>
              {muc === 'ai' && <AiStatusLine status={status.data} refreshKey={refreshKey} onGo={(c, k) => go(c, k)} />}
              {loading && !data && <Loading />}
              {muc === 'bao-tri' && data && <Maintenance conversationDays={Number(effective(defOf.get('ai_conversation_retention_days')!, rawOf.get('ai_conversation_retention_days')?.value))} memoryDays={Number(effective(defOf.get('ai_memory_retention_days')!, rawOf.get('ai_memory_retention_days')?.value))} />}
              {muc !== 'bao-tri' && muc !== 'tro-ly-ai' && data && groups.map((g) => (
                <section key={g} className="st-group">
                  <h3>{g}</h3>
                  <div className="st-rows">
                    {shown.filter((d) => d.group === g).map((d) => (
                      <SettingRow key={d.key} def={d} raw={rawOf.get(d.key)?.value} draft={drafts[d.key]} saveError={saveErrors[d.key]} disabled={saving} flash={flash === d.key} onChange={(v) => change(d, v)} />))}
                  </div>
                </section>))}
              {muc === 'tro-ly-ai' && <AiProviders />}
              {muc === 'tro-ly-ai' && <TtsSettings />}
              {muc === 'thong-bao' && <NotifyInfo />}
              {muc === 'thong-bao' && <Channels />}
              {(muc === 'thong-bao' || muc === 'ai') && <p className="st-note">Cấu hình Trợ lý HCNS đã chuyển sang <Link to="/trung-tam-agent?tab=phong-agent">Phòng Agent</Link>: giờ chạy, người nhận, bật tắt từng việc và hạn mức AI.</p>}
              {muc === 'bao-mat' && <SecurityInfo />}
              {muc === 'khac' && data && (
                <section className="st-group">
                  {shown.length === 0 && <Empty text="Mọi khóa trên máy chủ đều đã được xếp danh mục." />}
                  <div className="st-khac-foot"><button type="button" className="btn outline sm" onClick={() => setAdding({ key: '', value: '', description: '', error: '' })}><Plus size={14} />Thêm khóa nâng cao</button></div>
                </section>)}
              {cat.note && <p className="st-note">{cat.note}</p>}
            </>)}
          {dirtyKeys.length > 0 && (
            <div className="st-savebar" role="region" aria-label="Thay đổi chưa lưu">
              <span className="st-savebar-text">Có {dirtyKeys.length} thay đổi chưa lưu{invalid.length > 0 && `, ${invalid.length} chưa hợp lệ`}</span>
              <span className="st-savebar-btn">
                <button type="button" className="btn outline sm" disabled={saving} onClick={discard}>Hủy</button>
                <button type="button" className="btn sm" disabled={saving || invalid.length > 0} onClick={() => void save()}>{saving ? 'Đang lưu...' : 'Lưu'}</button>
              </span>
            </div>)}
        </div>
      </div>

      {leaving && (
        <Modal title={`Có ${dirtyKeys.length} thay đổi chưa lưu`} size="sm" onClose={() => endLeave(false)}
          footer={<>
            <button className="btn outline" onClick={() => endLeave(false)}>Ở lại</button>
            <button className="btn outline st-btn-danger" onClick={() => { discard(); endLeave(true) }}>Bỏ thay đổi</button>
            <button className="btn" disabled={saving || invalid.length > 0} onClick={async () => { const ok = await save(); endLeave(ok) }}>Lưu rồi đi tiếp</button>
          </>}>
          <p className="m-0 text-[14px] leading-relaxed">Nếu rời đi bây giờ, các thay đổi này sẽ không được lưu:</p>
          <ul className="st-leave-list">{dirtyKeys.slice(0, 5).map((k) => <li key={k}>{defOf.get(k)?.title ?? k}</li>)}{dirtyKeys.length > 5 && <li>và {dirtyKeys.length - 5} mục khác</li>}</ul>
          {invalid.length > 0 && <p className="st-row-err">Còn {invalid.length} giá trị chưa hợp lệ nên chưa lưu được. Hãy ở lại để sửa hoặc bỏ thay đổi.</p>}
        </Modal>)}

      {adding && (
        <Modal title="Thêm khóa nâng cao" size="sm" onClose={() => setAdding(null)}
          footer={<><button className="btn outline" onClick={() => setAdding(null)}>Hủy</button><button className="btn" disabled={saving} onClick={() => void addKey()}>Lưu khóa</button></>}>
          <div className="grid gap-4">
            <p className="m-0 text-[13px] text-muted">Chỉ dùng khi biết chính xác tên khóa máy chủ đọc. Khóa lưu ngay, không qua thanh lưu.</p>
            <Field label="Tên khóa"><input className="input font-mono" autoFocus value={adding.key} onChange={(e) => setAdding({ ...adding, key: e.target.value, error: '' })} /></Field>
            <Field label="Giá trị"><input className="input" value={adding.value} onChange={(e) => setAdding({ ...adding, value: e.target.value, error: '' })} /></Field>
            <Field label="Mô tả"><input className="input" value={adding.description} onChange={(e) => setAdding({ ...adding, description: e.target.value })} /></Field>
            {adding.error && <p className="st-row-err" role="alert">{adding.error}</p>}
          </div>
        </Modal>)}
    </div>)
}
