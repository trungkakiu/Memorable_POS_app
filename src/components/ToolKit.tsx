import { ReactNode, useCallback, useEffect, useState } from 'react'
import clsx from 'clsx'
import { CheckSquare, Code2, FileText, Loader2, Play, Square, Wrench, X } from 'lucide-react'
import { get } from '../lib/api'
import {
  ENUM_LABEL, GROUPS, Kit, KitTool, ToolParam, ToolResult, agentsError, ago, isDocParam, loadKit, num, paramLabel, runKitTool,
} from '../lib/agentsCenter'
import type { ItemRow, Space } from '../lib/types'
import { toast } from '../store/ui'
import { Empty, Field, Modal, Pill, SearchBox } from './ui'
import { ErrorBox, Loading } from './shared'
import { friendlyName } from '../lib/friendlyName'

// Kho công cụ không dùng AI (Trung tâm Agent): danh sách, thử chạy một công cụ, xem kết quả gọn. Máy chủ: /agents-center/tools.

// ---------------------------------------------------------------- chọn tài liệu bằng ô tìm
function DocPicker({ value, onChange }: { value: ItemRow | null; onChange: (it: ItemRow | null) => void }) {
  const [q, setQ] = useState('')
  const [found, setFound] = useState<ItemRow[]>([])
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (value) return
    let alive = true
    const k = q.trim()
    setBusy(true)
    const t = setTimeout(() => {
      get<{ items: ItemRow[] }>('/items', { status: 'approved', limit: 8, ...(k ? { q: k } : { sort: 'updated' }) })
        .then((r) => alive && setFound((r.items || []).filter((x) => x.sensitivity_level !== 'restricted'))).catch(() => alive && setFound([])).finally(() => alive && setBusy(false))
    }, k ? 300 : 0)
    return () => { alive = false; clearTimeout(t) }
  }, [q, value])
  if (value) {
    return (
      <div className="tk-chosen"><FileText size={16} /><span>{value.title}</span><button type="button" className="icon-btn" aria-label="Chọn tài liệu khác" onClick={() => onChange(null)}><X size={16} /></button></div>)
  }
  return (
    <div className="tk-picker">
      <SearchBox value={q} onChange={setQ} placeholder="Gõ tên tài liệu để tìm…" />
      <ul className="tk-found" aria-busy={busy}>
        {found.map((it) => <li key={it.id}><button type="button" onClick={() => onChange(it)}><b>{it.title}</b>{it.space && <small>{it.space.name}</small>}</button></li>)}
        {!found.length && !busy && <li className="tk-none">Không thấy tài liệu nào</li>}
      </ul>
    </div>)
}

// ---------------------------------------------------------------- ô nhập một tham số
type Val = string | boolean
function ParamField({ toolId, p, value, onChange, doc, onDoc, spaces }: {
  toolId: string; p: ToolParam; value: Val; onChange: (v: Val) => void; doc: ItemRow | null; onDoc: (d: ItemRow | null) => void; spaces: Space[]
}) {
  const label = paramLabel(toolId, p)
  const hint = p.required ? undefined : 'Không bắt buộc'
  if (isDocParam(p)) return <Field label={label} hint={p.name === 'id' && !p.required ? 'Để trống nếu chỉ cần mã hoặc cụm từ' : hint}><DocPicker value={doc} onChange={onDoc} /></Field>
  if (p.type === 'boolean') return <label className="tk-check"><input type="checkbox" checked={value === true} onChange={(e) => onChange(e.target.checked)} /><span>{label}</span></label>
  if (p.enum) {
    return (
      <Field label={label} hint={hint}>
        <select className="input" value={String(value)} onChange={(e) => onChange(e.target.value)}>
          {!p.required && p.default === null && <option value="">Không chọn</option>}
          {p.enum.map((v) => <option key={v} value={v}>{ENUM_LABEL[v] || v}</option>)}
        </select>
      </Field>)
  }
  if (p.name === 'space_id') {
    return (
      <Field label={label} hint={hint}>
        <select className="input" value={String(value)} onChange={(e) => onChange(e.target.value)}>
          <option value="">Mọi lĩnh vực</option>
          {spaces.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </Field>)
  }
  return (
    <Field label={label} hint={hint}>
      <input className="input" inputMode={p.type === 'integer' ? 'numeric' : undefined} value={String(value)} placeholder={p.default !== null ? `Mặc định ${p.default}` : undefined}
        onChange={(e) => onChange(e.target.value)} />
    </Field>)
}

// ---------------------------------------------------------------- hiển thị kết quả gọn theo từng công cụ
type R = Record<string, any> // dữ liệu thô từ máy chủ: mỗi công cụ có dạng riêng, đọc có kiểm tra ở từng hàm hiển thị
const arr = (x: unknown): R[] => (Array.isArray(x) ? (x as R[]) : [])
const Note = ({ children }: { children: ReactNode }) => <p className="tk-note">{children}</p>

function Lists({ r, checks }: { r: R; checks: boolean }) {
  const lists = arr(r.lists)
  if (!lists.length) return <Note>{checks ? 'Tài liệu này không có ô cần tick.' : 'Tài liệu này không có các bước theo kiểu đã chọn.'}</Note>
  return (
    <div className="tk-lists">
      {lists.map((l, i) => (
        <section key={i}>
          <h4>{l.section || 'Không có tên mục'}</h4>
          <ul>
            {arr(l.items).map((it, j) => (
              <li key={j} style={{ paddingLeft: Number(it.level || 0) * 14 }}>
                {checks || l.kind === 'checkbox' ? (it.done ? <CheckSquare size={16} className="ok" /> : <Square size={16} />) : <span className="tk-n">{it.n ?? '•'}</span>}
                <span className={clsx(it.done && 'done')}>{it.text}</span>
              </li>))}
          </ul>
        </section>))}
      {r.truncated && <Note>Đã rút gọn bớt cho vừa khung.</Note>}
    </div>)
}

function Tables({ r }: { r: R }) {
  const tables = arr(r.tables)
  if (!tables.length) return <Note>Tài liệu này không có bảng.</Note>
  return (
    <div className="tk-lists">
      {tables.map((t, i) => (
        <section key={i}>
          <h4>Bảng {Number(t.index) + 1}{t.section ? ` · ${t.section}` : ''} <small>({t.row_count} dòng)</small></h4>
          <div className="tk-scroll"><table className="tk-table"><thead><tr>{(t.columns as string[]).map((c, j) => <th key={j}>{c}</th>)}</tr></thead>
            <tbody>{(t.rows as string[][]).map((row, j) => <tr key={j}>{row.map((c, k) => <td key={k}>{c}</td>)}</tr>)}</tbody></table></div>
        </section>))}
    </div>)
}

const KIND_VI: Record<string, string> = { money: 'Tiền', percent: 'Phần trăm', duration: 'Thời hạn', temperature: 'Nhiệt độ', time: 'Giờ', range: 'Khoảng' }
function Numbers({ r }: { r: R }) {
  const list = arr(r.numbers)
  if (!list.length) return <Note>Không tìm thấy số liệu nào thuộc loại đã chọn.</Note>
  return (
    <>
      <div className="tk-scroll"><table className="tk-table">
        <thead><tr><th>Loại</th><th>Số liệu</th><th>Câu chứa nó</th></tr></thead>
        <tbody>{list.map((n, i) => (
          <tr key={i}><td>{KIND_VI[n.kind] || n.kind}</td><td><b>{n.qualifier ? `${n.qualifier} ` : ''}{n.text}</b>{n.kind === 'money' && <small> = {num(Number(n.value))} đ</small>}</td><td className="wrap">{n.context}</td></tr>))}</tbody>
      </table></div>
      {Number(r.total) > list.length && <Note>Có {r.total} số liệu, đang hiện {list.length}.</Note>}
    </>)
}

function Refs({ r }: { r: R }) {
  const mentions = arr(r.mentions)
  const by = arr(r.mentioned_by)
  return (
    <div className="tk-lists">
      <p className="tk-line">Mã của tài liệu này: <b>{r.code || 'chưa có mã trong tên'}</b></p>
      {r.mentions && (
        <section><h4>Tài liệu này nhắc tới</h4>
          {mentions.length ? <ul>{mentions.map((m, i) => <li key={i}><b>{m.code}</b><span>{m.document ? m.document.title : 'Chưa có trong kho hoặc bạn không xem được'}</span></li>)}</ul> : <Note>Không nhắc mã tài liệu nào khác.</Note>}
        </section>)}
      {r.mentioned_by && (
        <section><h4>Những tài liệu nhắc tới nó</h4>
          {by.length ? <ul>{by.map((d) => <li key={d.id}><FileText size={15} /><span>{d.title}</span></li>)}</ul> : <Note>Chưa có tài liệu nào nhắc tới mã này.</Note>}
        </section>)}
    </div>)
}

function Related({ r }: { r: R }) {
  const list = arr(r.related)
  if (!list.length) return <Note>Chưa thấy tài liệu nào gần về nội dung.</Note>
  return <ul className="tk-rows">{list.map((x) => <li key={x.id}><div><b>{x.title}</b><small>Giống nhau ở: {(x.shared_terms as string[]).join(', ') || '…'}</small></div><Pill sm tone="soft">{Math.round(Number(x.score) * 100)}%</Pill></li>)}</ul>
}

function Snippet({ m }: { m: R }) {
  return <li><small>Dòng {m.line}{m.section ? ` · ${m.section}` : ''}{m.page ? ` · trang ${m.page}` : ''}</small><span>…{m.before} <mark>{m.match}</mark> {m.after}…</span></li>
}
function Kwic({ r }: { r: R }) {
  if (r.documents) {
    const docs = arr(r.documents)
    if (!docs.length) return <Note>Không có tài liệu nào chứa cụm từ này.</Note>
    return <div className="tk-lists">{docs.map((d, i) => <section key={i}><h4>{d.document.title} <small>({d.total} chỗ)</small></h4><ul className="tk-snips">{arr(d.matches).map((m, j) => <Snippet key={j} m={m} />)}</ul></section>)}</div>
  }
  const list = arr(r.matches)
  if (!list.length) return <Note>Không thấy cụm từ này trong tài liệu.</Note>
  return <><ul className="tk-snips">{list.map((m, i) => <Snippet key={i} m={m} />)}</ul>{Number(r.total) > list.length && <Note>Có {r.total} chỗ, đang hiện {list.length}.</Note>}</>
}

const CHANGE_VI: Record<string, string> = { added: 'Thêm', removed: 'Bỏ', changed: 'Sửa' }
function Diff({ r }: { r: R }) {
  const s = r.summary || {}
  const list = arr(r.changes)
  return (
    <div className="tk-lists">
      <p className="tk-line">{r.versions ? `So phiên bản ${r.versions.from} với phiên bản ${r.versions.to}. ` : ''}Giống nhau {Math.round(Number(s.similarity || 0) * 100)}% · thêm {s.added} · bỏ {s.removed} · sửa {s.changed}</p>
      {s.identical ? <Note>Hai bản giống hệt nhau.</Note> : (
        <ul className="tk-diff">{list.map((c, i) => (
          <li key={i} className={c.type}><Pill sm tone={c.type === 'added' ? 'ok' : c.type === 'removed' ? 'bad' : 'warn'}>{CHANGE_VI[c.type] || c.type}</Pill>
            <span>{c.type === 'changed' ? <><del>{c.from}</del> <ins>{c.to}</ins></> : c.text}</span></li>))}</ul>)}
    </div>)
}

function Stats({ r }: { r: R }) {
  if (r.documents && r.due_within_days !== undefined) {
    const docs = arr(r.documents)
    return (
      <div className="tk-lists">
        <p className="tk-line">{r.overdue} tài liệu đã quá hạn rà soát · {r.due_total} tài liệu đến hạn trong {r.due_within_days} ngày tới (trên tổng {r.total_documents}).</p>
        {docs.length ? <ul className="tk-rows">{docs.map((d) => <li key={d.id}><div><b>{d.title}</b><small>Hạn {d.next_review_date}</small></div><Pill sm tone={d.days_left < 0 ? 'bad' : 'warn'}>{d.days_left < 0 ? `Quá ${-d.days_left} ngày` : `Còn ${d.days_left} ngày`}</Pill></li>)}</ul> : <Note>Không có tài liệu nào sắp đến hạn.</Note>}
      </div>)
  }
  const groups = arr(r.groups)
  return (
    <div className="tk-lists">
      <p className="tk-line">Tổng cộng <b>{r.total_documents}</b> tài liệu xem được.</p>
      <ul className="tk-rows">{groups.map((g, i) => <li key={i}><div><b>{g.label}</b></div><Pill sm tone="soft">{g.count}</Pill></li>)}</ul>
    </div>)
}

function Listing({ r }: { r: R }) {
  const docs = arr(r.documents)
  if (!docs.length) return <Note>Không có tài liệu nào theo điều kiện này.</Note>
  return (
    <>
      <p className="tk-line">Có <b>{r.total}</b> tài liệu{Number(r.total) > docs.length ? `, đang hiện ${docs.length}` : ''}.</p>
      <div className="tk-scroll"><table className="tk-table"><thead><tr><th>Mã</th><th>Tên</th><th>Độ tin cậy</th><th>Hạn rà soát</th></tr></thead>
        <tbody>{docs.map((d) => <tr key={d.id}><td>{d.code || '—'}</td><td className="wrap">{d.title}</td><td>{d.tier_label || '—'}</td><td>{d.next_review_date || '—'}</td></tr>)}</tbody></table></div>
    </>)
}

function Outline({ r }: { r: R }) {
  const heads = arr(r.headings)
  if (!heads.length) return <Note>Tài liệu này chưa có tiêu đề để lập mục lục (tổng {num(Number(r.total_chars || 0))} chữ).</Note>
  return (
    <ul className="tk-outline">{heads.map((h, i) => <li key={i} style={{ paddingLeft: (Number(h.depth) - 1) * 16 }}><span>{h.title}</span><small>{h.page ? `trang ${h.page} · ` : ''}{num(Number(h.chars))} chữ</small></li>)}</ul>)
}

function DateOut({ r }: { r: R }) {
  const main = r.deadline ? [`Hạn chót`, `${r.deadline} (${r.weekday})`]
    : r.workdays !== undefined ? ['Số ngày làm việc', String(r.workdays)]
      : r.vietnam_time ? ['Giờ Việt Nam', `${r.time} ngày ${r.date} (${r.weekday})`]
        : r.weekday ? ['Thứ trong tuần', String(r.weekday)] : null
  return (
    <div className="tk-lists">
      {main && <p className="tk-big"><small>{main[0]}</small><b>{main[1]}</b></p>}
      {Array.isArray(r.skipped_days) && r.skipped_days.length > 0 && <Note>Đã bỏ qua: {(r.skipped_days as string[]).join(', ')}</Note>}
      {r.note && <Note>{r.note}</Note>}
    </div>)
}

function Section({ r }: { r: R }) {
  const list = arr(r.matches)
  if (!list.length) return <><Note>Không có mục nào có tiêu đề như vậy. Các tiêu đề có sẵn:</Note><ul className="tk-outline">{(r.available_headings as string[] || []).map((h, i) => <li key={i}><span>{h}</span></li>)}</ul></>
  return <div className="tk-lists">{list.map((m, i) => <section key={i}><h4>{m.title} <small>({num(Number(m.chars))} chữ{m.truncated ? ', đã rút gọn' : ''})</small></h4><pre className="tk-text">{m.text}</pre></section>)}</div>
}

function Gloss({ r }: { r: R }) {
  const list = arr(r.definitions)
  if (!list.length) return <Note>Chưa thấy định nghĩa nào cho từ này trong các tài liệu đã xem.</Note>
  return <ul className="tk-rows">{list.map((d, i) => <li key={i}><div><b>{d.term}</b><span>{d.definition}</span><small>{d.document ? `${d.document.title} · ` : ''}{d.section || d.kind}</small></div></li>)}</ul>
}

function Roles({ r }: { r: R }) {
  const one = (l: R, i: number) => <li key={i}><small>{l.kind}{l.section ? ` · ${l.section}` : ''}{l.has_duty ? ' · nêu trách nhiệm' : ''}</small><span>{l.text}</span></li>
  if (r.documents) {
    const docs = arr(r.documents)
    if (!docs.length) return <Note>Không thấy tài liệu nào nhắc tới vai trò này.</Note>
    return <div className="tk-lists">{docs.map((d, i) => <section key={i}><h4>{d.document.title} <small>({d.total} dòng)</small></h4><ul className="tk-snips">{arr(d.lines).map(one)}</ul></section>)}</div>
  }
  const lines = arr(r.lines)
  return lines.length ? <ul className="tk-snips">{lines.map(one)}</ul> : <Note>Không thấy dòng nào nhắc tới vai trò này.</Note>
}

function Modules({ r }: { r: R }) {
  if (r.module) {
    const m = r.module as R
    return <div className="tk-lists"><section><h4>{m.title} <small>({m.kind})</small></h4><pre className="tk-text">{m.content}</pre><Note>Nguồn: {m.source?.title}{m.source?.section ? ` · ${m.source.section}` : ''}</Note></section></div>
  }
  if (r.collections) {
    const cols = arr(r.collections)
    return cols.length ? <ul className="tk-rows">{cols.map((c) => <li key={c.id}><div><b>{c.name}</b><small>{c.description}</small></div><Pill sm tone="soft">{c.modules} module</Pill></li>)}</ul> : <Note>Chưa có kho tri thức nào.</Note>
  }
  const mods = arr(r.modules)
  return mods.length ? <ul className="tk-rows">{mods.map((m) => <li key={m.id}><div><b>{m.title}</b><small>{m.summary}</small><small>Nguồn: {m.document}</small></div></li>)}</ul> : <Note>Không có module nào khớp.</Note>
}

function SpaceTree({ r }: { r: R }) {
  const spaces = arr(r.spaces)
  const folders = (list: R[], depth: number): ReactNode => (list.length ? <ul className="tk-tree" style={{ paddingLeft: depth ? 14 : 0 }}>{list.map((f) => <li key={f.id}><span>{f.name}</span><small>{f.documents} tài liệu</small>{arr(f.children).length > 0 && folders(arr(f.children), depth + 1)}</li>)}</ul> : null)
  if (!spaces.length) return <Note>Bạn chưa xem được lĩnh vực nào có tài liệu.</Note>
  return (
    <div className="tk-lists">
      <p className="tk-line">Tổng cộng <b>{r.total_documents}</b> tài liệu bạn dùng được, trong {spaces.length} lĩnh vực.</p>
      {spaces.map((s) => (
        <section key={s.id}>
          <h4>{s.name} <small>({s.documents} tài liệu{s.owner ? ` · chủ: ${friendlyName(s.owner.name)}, ${s.owner.role}` : ''})</small></h4>
          {s.description && <Note>{s.description}</Note>}
          {folders(arr(s.folders), 0)}
        </section>))}
    </div>)
}

function Recent({ r }: { r: R }) {
  const docs = arr(r.documents)
  if (!docs.length) return <Note>Không có tài liệu nào đổi trong {r.days} ngày qua.</Note>
  return (
    <>
      <p className="tk-line">{r.total_capped ? 'Hơn ' : ''}<b>{r.total}</b> tài liệu đổi trong {r.days} ngày qua, mới nhất trước.</p>
      <ul className="tk-rows">{docs.map((d) => <li key={d.id}><div><b>{d.title}</b><small>{d.space || '—'} · {d.tier_label || d.status}</small></div>{d.new ? <Pill sm tone="ok">Mới</Pill> : <Pill sm tone="soft">Sửa</Pill>}</li>)}</ul>
    </>)
}

const QUEUE_LABEL: [string, string][] = [
  ['documents', 'Tài liệu bạn dùng được'], ['overdue_for_review', 'Quá hạn rà soát'], ['due_within_7_days', 'Đến hạn trong 7 ngày'], ['due_within_30_days', 'Đến hạn trong 30 ngày'],
  ['update_pending_approval', 'Bản cập nhật chờ duyệt'], ['without_review_date', 'Chưa đặt hạn rà soát'], ['unreviewed_by_trust', 'Chưa kiểm duyệt'], ['attachments_failed_to_read', 'Tệp đọc lỗi'],
]
function Queue({ r }: { r: R }) {
  const sys = (r.system_wide || {}) as R
  return (
    <div className="tk-lists">
      <dl className="tk-kv">{QUEUE_LABEL.filter(([k]) => r[k] !== undefined && r[k] !== null).map(([k, l]) => <div key={k}><dt>{l}</dt><dd>{num(Number(r[k]))}</dd></div>)}</dl>
      {r.system_wide && <section><h4>Hàng chờ toàn hệ thống</h4><dl className="tk-kv"><div><dt>Tài liệu chờ duyệt</dt><dd>{sys.documents_waiting_approval ?? '—'}</dd></div><div><dt>Việc AI đề xuất chờ</dt><dd>{sys.ai_proposals_waiting ?? '—'}</dd></div></dl></section>}
    </div>)
}

function Experts({ r }: { r: R }) {
  const list = arr(r.experts)
  if (!list.length) return <Note>Chưa thấy ai giữ tài liệu về chủ đề này.</Note>
  return <ul className="tk-rows">{list.map((e, i) => <li key={i}><div><b>{e.name}</b><small>{e.role} · {arr(e.examples).map((x) => x.title).join('; ')}</small></div><Pill sm tone="soft">{e.documents} tài liệu</Pill></li>)}</ul>
}

function Usage({ r }: { r: R }) {
  const top = arr(r.top_documents)
  const gaps = arr(r.search_gaps)
  return (
    <div className="tk-lists">
      {r.top_documents && <section><h4>Tài liệu được xem nhiều ({r.days} ngày)</h4>{top.length ? <ul className="tk-rows">{top.map((d) => <li key={d.id}><div><b>{d.title}</b></div><Pill sm tone="soft">{d.views} lượt xem</Pill></li>)}</ul> : <Note>Chưa có lượt xem nào.</Note>}</section>}
      {r.gaps_note && <Note>{r.gaps_note}</Note>}
      {r.search_gaps && <section><h4>Từ khóa tìm mà không ra</h4>{gaps.length ? <ul className="tk-rows">{gaps.map((g, i) => <li key={i}><div><b>{g.query}</b></div><Pill sm tone="warn">{g.times} lần</Pill></li>)}</ul> : <Note>Không có từ khóa nào tìm không ra.</Note>}</section>}
    </div>)
}

function Collections({ r }: { r: R }) {
  const cols = arr(r.collections)
  return (
    <div className="tk-lists">
      <p className="tk-line">{r.total_modules} module{r.uncategorized_modules ? `, ${r.uncategorized_modules} chưa xếp kho` : ''}{r.proposed_waiting_confirmation ? `, ${r.proposed_waiting_confirmation} kho AI đề xuất chờ xác nhận` : ''}.</p>
      {cols.length ? <ul className="tk-rows">{cols.map((c) => <li key={c.id}><div><b>{c.name}</b><small>{c.status}{c.summary ? ` · ${c.summary}` : ''}</small></div><Pill sm tone="soft">{c.modules} module</Pill></li>)}</ul> : <Note>Chưa có kho tri thức nào.</Note>}
    </div>)
}

const FEATURE_VI: Record<string, string> = {
  ask: 'Hỏi đáp', ask_general: 'Hỏi chung', agent: 'Agent trò chuyện', auto_tag: 'Gắn thẻ tự động', ingest_ocr: 'Đọc chữ trong ảnh và PDF', ingest_enrich: 'Tóm lược khi nhập tệp', chat_memory: 'Trí nhớ trò chuyện',
  rag_rerank: 'Xếp hạng kết quả tìm', rag_expand: 'Mở rộng câu hỏi', exec_advisor: 'Cố vấn Giám đốc', exec_advisor_ask: 'Hỏi cố vấn Giám đốc', exec_morning: 'Bản tin sáng', knowledge_modules: 'Chia module tri thức',
  knowledge_memory: 'Bộ nhớ kho', knowledge_verify: 'Kiểm định đêm', embed: 'Chỉ mục tìm theo nghĩa', deep_research: 'Nghiên cứu sâu', capture_draft: 'Soạn nháp từ lời kể', duplicates: 'Dò tài liệu trùng',
  conflict_scan: 'Dò mâu thuẫn', vision_extract: 'Đọc ảnh', gap_drafts: 'Tự lấp chỗ trống', agent_actions: 'Việc AI đề xuất', agent_automation: 'Quy tắc tự động',
}

function Cost({ r }: { r: R }) {
  const rows = arr(r.rows)
  return (
    <div className="tk-lists">
      <p className="tk-line">Trong {r.days} ngày: <b>{Number(r.total_cost_usd).toFixed(2).replace('.', ',')} USD</b> · {num(Number(r.total_calls))} lượt gọi AI · {r.failed_calls} lượt lỗi.</p>
      <div className="tk-scroll"><table className="tk-table"><thead><tr><th>{r.group_by === 'day' ? 'Ngày' : r.group_by === 'model' ? 'Mô hình' : 'Tính năng'}</th><th>Lượt</th><th>USD</th><th>Token vào</th><th>Token ra</th></tr></thead>
        <tbody>{rows.map((x, i) => <tr key={i}><td>{r.group_by === 'feature' ? FEATURE_VI[x.key] || x.key : x.key}</td><td>{num(x.calls)}</td><td>{Number(x.cost_usd).toFixed(2).replace('.', ',')}</td><td>{num(x.input_tokens)}</td><td>{num(x.output_tokens)}</td></tr>)}</tbody></table></div>
    </div>)
}

function Capabilities({ r }: { r: R }) {
  const list = arr(r.features)
  if (!list.length) return <Note>Không có tính năng nào khớp.</Note>
  return (
    <>
      <p className="tk-line">Với vai trò <b>{r.role}</b>, bạn dùng được {r.total} tính năng.</p>
      <ul className="tk-rows">{list.map((f, i) => <li key={i}><div><b>{f.label}</b><small>{f.what}</small></div><Pill sm tone="soft">{f.path}</Pill></li>)}</ul>
    </>)
}

const SHAPE_VI: Record<string, string> = { checklist: 'Danh sách kiểm', steps: 'Các bước', table: 'Bảng', facts: 'Con số, sự kiện ngắn', prose: 'Diễn giải' }
function Shape({ r }: { r: R }) {
  return <p className="tk-big"><small>Nên trả lời dạng</small><b>{SHAPE_VI[r.shape] || r.shape}</b><small>Độ tin cậy {Math.round(Number(r.confidence) * 100)}% · {r.reason}</small></p>
}

function Brief({ r }: { r: R }) {
  if (r.short_document) return <Note>{r.tip}</Note>
  return (
    <div className="tk-lists">
      <p className="tk-line">Tài liệu dài {num(Number(r.size_chars || 0))} chữ.</p>
      {arr(r.read_next).length > 0 && <section><h4>Nên đọc tiếp các mục</h4><ul>{arr(r.read_next).map((x, i) => <li key={i}><b>{x.heading}</b><small>{num(Number(x.chars))} chữ</small></li>)}</ul></section>}
      {arr(r.snippets).length > 0 && <section><h4>Đoạn quanh từ khóa</h4><ul className="tk-snips">{arr(r.snippets).map((m, i) => <li key={i}><small>Dòng {m.line}{m.section ? ` · ${m.section}` : ''}</small><span>{m.text}</span></li>)}</ul></section>}
      {arr(r.key_numbers).length > 0 && <section><h4>Số liệu then chốt</h4><ul>{arr(r.key_numbers).map((n, i) => <li key={i}><b>{n.text}</b><span>{n.context}</span></li>)}</ul></section>}
      {arr(r.outline).length > 0 && <section><h4>Mục lục ngắn</h4><pre className="tk-text">{(r.outline as string[]).join('\n')}</pre></section>}
      {r.tip && <Note>{r.tip}</Note>}
    </div>)
}

function NameCov({ r }: { r: R }) {
  const absent = (r.absent as string[]) || []
  return (
    <div className="tk-lists">
      <p className="tk-line">Đã kiểm {r.documents_checked} tài liệu{r.documents_unavailable ? ` (${r.documents_unavailable} tài liệu không dùng được)` : ''}.</p>
      {absent.length > 0 && <section><h4>Không có trong tài liệu</h4><ul className="tk-rows">{absent.map((n) => <li key={n}><div><b>{n}</b></div><Pill sm tone="warn">Không thấy</Pill></li>)}</ul></section>}
      {arr(r.present).length > 0 && <section><h4>Có trong tài liệu</h4><ul className="tk-rows">{arr(r.present).map((p) => <li key={p.name}><div><b>{p.name}</b><small>{arr(p.documents).map((d) => d.title).join('; ')}</small></div><Pill sm tone="ok">Có</Pill></li>)}</ul></section>}
      {r.note && <Note>{r.note}</Note>}
    </div>)
}

function ResultBody({ res }: { res: ToolResult }) {
  const d = res.data as R
  switch (res.tool) {
    case 'document_outline': return <Outline r={d} />
    case 'extract_steps': return <Lists r={d} checks={false} />
    case 'extract_checklist': return <Lists r={d} checks />
    case 'extract_tables': return <Tables r={d} />
    case 'find_numbers': return <Numbers r={d} />
    case 'doc_references': return <Refs r={d} />
    case 'related_by_text': return <Related r={d} />
    case 'keyword_in_context': return <Kwic r={d} />
    case 'compare_texts': return <Diff r={d} />
    case 'doc_stats': return <Stats r={d} />
    case 'list_documents': return <Listing r={d} />
    case 'date_calc': return <DateOut r={d} />
    case 'section_read': return <Section r={d} />
    case 'glossary': return <Gloss r={d} />
    case 'role_lookup': return <Roles r={d} />
    case 'module_lookup': return <Modules r={d} />
    case 'answer_shape': return <Shape r={d} />
    case 'doc_brief': return <Brief r={d} />
    case 'name_coverage': return <NameCov r={d} />
    case 'space_tree': return <SpaceTree r={d} />
    case 'recent_changes': return <Recent r={d} />
    case 'review_queue_summary': return <Queue r={d} />
    case 'owners_experts': return <Experts r={d} />
    case 'usage_insights': return <Usage r={d} />
    case 'collection_overview': return <Collections r={d} />
    case 'ai_cost_summary': return <Cost r={d} />
    case 'system_capabilities': return <Capabilities r={d} />
    default: return <pre className="tk-json">{JSON.stringify(d, null, 2)}</pre>
  }
}

function ResultView({ res }: { res: ToolResult }) {
  const [json, setJson] = useState(false)
  const m = res.meta
  const tokens = Math.round(m.saved_chars / 4)
  return (
    <div className="tk-result" aria-live="polite">
      <div className="tk-result-head">
        <h4>Kết quả</h4>
        <button type="button" className="btn outline" onClick={() => setJson((v) => !v)}><Code2 size={15} />{json ? 'Xem dạng gọn' : 'Xem JSON'}</button>
      </div>
      <p className="tk-save">
        {m.source_chars > 0
          ? <>Trả về <b>{num(m.chars_out)}</b> chữ thay vì <b>{num(m.source_chars)}</b> chữ của cả tài liệu{tokens > 0 ? `, tiết kiệm khoảng ${num(tokens)} token` : ''}.</>
          : <>Trả về <b>{num(m.chars_out)}</b> chữ.</>}
        {' '}Không dùng AI, chi phí 0 đ, mất {m.ms} ms{m.cached ? ' (lấy từ bộ nhớ đệm)' : ''}.
      </p>
      {json ? <pre className="tk-json">{JSON.stringify(res.data, null, 2)}</pre> : <ResultBody res={res} />}
    </div>)
}

// ---------------------------------------------------------------- khung thử chạy
const initial = (t: KitTool): Record<string, Val> => Object.fromEntries(t.params.map((p) => [p.name, p.type === 'boolean' ? p.default === true : p.default !== null && p.enum ? String(p.default) : p.enum && p.required ? p.enum[0] : '']))

function RunModal({ tool, spaces, onClose, onRan }: { tool: KitTool; spaces: Space[]; onClose: () => void; onRan: () => void }) {
  const [vals, setVals] = useState<Record<string, Val>>(() => initial(tool))
  const [docs, setDocs] = useState<Record<string, ItemRow | null>>({})
  const [busy, setBusy] = useState(false)
  const [res, setRes] = useState<ToolResult | null>(null)
  const [err, setErr] = useState<string | null>(null)

  async function run() {
    const args: Record<string, unknown> = {}
    for (const p of tool.params) {
      if (isDocParam(p)) { const d = docs[p.name]; if (d) args[p.name] = d.id; else if (p.required) { setErr('Hãy chọn tài liệu trước.'); return } continue }
      const v = vals[p.name]
      if (p.type === 'boolean') { if (v === true) args[p.name] = true; continue }
      const s = String(v ?? '').trim()
      if (!s) { if (p.required) { setErr(`Còn thiếu: ${paramLabel(tool.id, p)}`); return } continue }
      args[p.name] = p.type === 'integer' ? Number(s) : s
    }
    setBusy(true); setErr(null)
    try { setRes(await runKitTool(tool.id, args)); onRan() } catch (e) { setRes(null); setErr(agentsError(e).replace('Không tìm thấy mục này.', 'Tài liệu không có hoặc không sẵn để dùng.')) } finally { setBusy(false) }
  }
  return (
    <Modal title={tool.name} size="lg" onClose={onClose}
      footer={<><button className="btn outline" onClick={onClose}>Đóng</button><button className="btn" disabled={busy} onClick={() => void run()}>{busy ? <Loader2 size={15} className="animate-spin" /> : <Play size={15} />}Chạy thử</button></>}>
      <div className="tk-run">
        <p className="ac-does">{tool.does}</p>
        <p className="tk-hint">Chạy bằng quyền của bạn. Tài liệu Hạn chế, bản nháp hay vượt cấp tri thức không bao giờ có kết quả.</p>
        {tool.params.map((p) => (
          <ParamField key={p.name} toolId={tool.id} p={p} value={vals[p.name] ?? ''} onChange={(v) => setVals((s) => ({ ...s, [p.name]: v }))}
            doc={docs[p.name] || null} onDoc={(d) => setDocs((s) => ({ ...s, [p.name]: d }))} spaces={spaces} />))}
        {err && <p className="ac-error" role="alert">{err}</p>}
        {res && <ResultView res={res} />}
      </div>
    </Modal>)
}

// ---------------------------------------------------------------- tab Kho công cụ
export default function ToolKitTab() {
  const [kit, setKit] = useState<Kit | null>(null)
  const [spaces, setSpaces] = useState<Space[]>([])
  const [err, setErr] = useState<string | null>(null)
  const [open, setOpen] = useState<KitTool | null>(null)
  const load = useCallback(async () => { try { setKit(await loadKit()); setErr(null) } catch (e) { setErr(agentsError(e)) } }, [])
  useEffect(() => { void load(); get<Space[]>('/spaces').then(setSpaces).catch(() => {}) }, [load])
  if (err && !kit) return <ErrorBox error={err} onRetry={() => void load()} />
  if (!kit) return <Loading />
  return (
    <div className="ac-stack">
      <div className="ac-breaker" role="status">
        <Wrench size={18} />
        <span><b>Kho công cụ:</b> {kit.total} công cụ · chi phí 0 đ · đã dùng {num(kit.calls_30d)} lượt (30 ngày)</span>
        {kit.est_tokens_saved_since_boot > 0 && <span className="ac-total">Đã tiết kiệm khoảng <b>{num(kit.est_tokens_saved_since_boot)}</b> token từ lúc máy chủ chạy</span>}
      </div>
      <p className="ac-intro">Các công cụ này <b>không dùng AI</b>: chỉ lấy dữ liệu thô gọn từ tài liệu (mục lục, các bước, bảng, số liệu, mã tham chiếu...) để Agent đỡ phải đọc cả tài liệu, vừa nhanh vừa tiết kiệm chi phí. Agent trong hệ thống và Agent bên ngoài (có phạm vi "Tìm trong tài liệu") đều dùng được, luôn theo đúng quyền của người hỏi hoặc khóa.</p>
      {!kit.tools.length ? <Empty text="Chưa có công cụ nào" icon={<Wrench size={34} strokeWidth={1.5} />} /> : (
        <>
          {[...GROUPS.map((g) => g.id), ...new Set(kit.tools.map((t) => t.group).filter((g) => !GROUPS.some((x) => x.id === g)))].map((gid) => {
            const list = kit.tools.filter((t) => t.group === gid)
            if (!list.length) return null
            const info = GROUPS.find((g) => g.id === gid)
            return (
              <section key={gid} className="tk-group">
                <h2>{info ? info.title : 'Công cụ khác'} <small>{list.length} công cụ</small></h2>
                {info && <p className="ac-intro">{info.about}</p>}
                <ul className="ac-grid">
                  {list.map((t) => (
                    <li key={t.id} className="ac-card">
              <div className="ac-card-top"><h3>{t.name}</h3><Pill tone="ok" sm>Không tốn AI</Pill></div>
              <p className="ac-does">{t.does}</p>
              <dl className="ac-meta">
                <div><dt>Làm việc trên</dt><dd>{t.kind}</dd></div>
                <div><dt>Đã dùng</dt><dd>{num(t.calls_30d)} lượt trong 30 ngày{t.last_used_at ? ` · gần nhất ${ago(t.last_used_at).toLowerCase()}` : ''}</dd></div>
              </dl>
              {!kit.read_only && <div className="ac-card-foot"><button className="btn" onClick={() => setOpen(t)}><Play size={15} />Thử chạy</button></div>}
            </li>))}
                </ul>
              </section>)
          })}
        </>)}
      {open && <RunModal tool={open} spaces={spaces} onClose={() => setOpen(null)} onRan={() => void load()} />}
    </div>)
}
