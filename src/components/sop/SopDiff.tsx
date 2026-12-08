// So sánh hai phiên bản Quy trình theo từng trường (bước thêm / bớt / sửa, thông số đổi giá trị cũ → mới), không so Markdown thô.
export interface SopDiffData {
  changed: boolean
  fields: { field: string; label: string; from: string; to: string }[]
  lists: { label: string; added: string[]; removed: string[] }[]
  steps: { added: { no: number; title: string }[]; removed: { no: number; title: string }[]; changed: { title: string; no: number; changes: { what: string; from: unknown; to: unknown; kind?: string }[] }[] }
  branches: { added: string[]; removed: string[] }
}

const show = (v: unknown) => (v === '' || v == null ? '(trống)' : String(v))

export default function SopDiff({ diff }: { diff: SopDiffData }) {
  if (!diff.changed) return <div className="text-muted text-sm">Hai phiên bản giống nhau ở mọi phần của quy trình.</div>
  return (
    <div className="sop-diff">
      {diff.fields.length > 0 && <div><h4>Thông tin chung</h4>{diff.fields.map((f) => <div key={f.field} className="row"><b>{f.label}:</b><span className="from">{show(f.from)}</span>→<span className="to">{show(f.to)}</span></div>)}</div>}
      {diff.lists.map((l) => <div key={l.label}><h4>{l.label}</h4><div className="row">{l.added.map((a) => <span key={a} className="add">＋ {a}</span>)}{l.removed.map((a) => <span key={a} className="rem">− {a}</span>)}</div></div>)}
      {(diff.steps.added.length > 0 || diff.steps.removed.length > 0 || diff.steps.changed.length > 0) && (
        <div><h4>Các bước</h4>
          {diff.steps.added.map((s) => <div key={`a${s.title}`} className="row add">＋ Thêm bước: <b>{s.title || `Bước ${s.no}`}</b></div>)}
          {diff.steps.removed.map((s) => <div key={`r${s.title}`} className="row rem">− Bỏ bước: <b>{s.title || `Bước ${s.no}`}</b></div>)}
          {diff.steps.changed.map((s) => (
            <div key={s.title + s.no} className="row" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
              <b>Bước {s.no}. {s.title}</b>
              {s.changes.map((c, i) => <div key={i}>{c.what}: {c.kind === 'added' ? <span className="add">＋ {show(c.to)}</span> : c.kind === 'removed' ? <span className="rem">− {show(c.from)}</span> : <><span className="from">{show(c.from)}</span> → <span className="to">{show(c.to)}</span></>}</div>)}
            </div>))}
        </div>)}
      {(diff.branches.added.length > 0 || diff.branches.removed.length > 0) && <div><h4>Nhánh xử lý</h4><div className="row">{diff.branches.added.map((a) => <span key={a} className="add">＋ {a}</span>)}{diff.branches.removed.map((a) => <span key={a} className="rem">− {a}</span>)}</div></div>}
    </div>)
}
