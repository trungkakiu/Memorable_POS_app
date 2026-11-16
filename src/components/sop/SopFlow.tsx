// Sơ đồ luồng của quy trình: làn bơi SVG tự vẽ (máy tính) và luồng dọc một cột (điện thoại). Không dùng thư viện vẽ.
import { ArrowDown, CornerDownLeft } from 'lucide-react'
import clsx from 'clsx'
import { branchLabel, flowLayout, roleColor, roleName, targetText, useNarrow } from './sopModel'
import type { FlowNode, SopDetail } from './sopModel'

const LABEL_W = 118
const LANE_H = 108
const BOX_W = 134
const BOX_H = 64
const DIA_W = 100
const DIA_H = 80
const colW = (kind: string) => (kind === 'check' ? 118 : kind === 'end' ? 112 : 156)

const half = (n: FlowNode) => (n.kind === 'check' ? { w: DIA_W / 2, h: DIA_H / 2 } : n.kind === 'end' ? { w: 52, h: 22 } : { w: BOX_W / 2, h: BOX_H / 2 })

function wrap(text: string, per: number, lines: number) {
  const words = text.split(/\s+/).filter(Boolean)
  const out: string[] = []; let cur = ''
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > per && cur) { out.push(cur); cur = w } else cur = (cur + ' ' + w).trim()
  }
  if (cur) out.push(cur)
  if (out.length > lines) { out.length = lines; out[lines - 1] = out[lines - 1].replace(/.{0,2}$/, '') + '…' }
  return out
}

export default function SopFlow({ detail, selected, onSelect }: { detail: SopDetail; selected?: number | null; onSelect?: (no: number) => void }) {
  const narrow = useNarrow()
  if (narrow) return <SopFlowVertical detail={detail} selected={selected} onSelect={onSelect} />
  const L = flowLayout(detail)
  if (!detail.steps.length) return <div className="sop-empty">Chưa có bước nào để vẽ sơ đồ.</div>
  // độ rộng từng cột: ô kiểm tra và ô kết thúc hẹp hơn ô bước
  const widths: number[] = Array.from({ length: L.cols }, () => 0)
  L.nodes.forEach((n) => { widths[n.col] = Math.max(widths[n.col], colW(n.kind)) })
  const starts: number[] = []; let acc = LABEL_W
  widths.forEach((w, i) => { starts[i] = acc; acc += w })
  const W = acc
  const H = L.lanes.length * LANE_H
  const pos = (n: FlowNode) => ({ x: starts[n.col] + widths[n.col] / 2, y: n.lane * LANE_H + LANE_H / 2 })
  const byId = new Map(L.nodes.map((n) => [n.id, n]))

  const edgePath = (from: FlowNode, to: FlowNode) => {
    const a = pos(from); const b = pos(to); const ha = half(from); const hb = half(to)
    if (to.col > from.col) {
      const sx = a.x + ha.w; const ex = b.x - hb.w
      if (Math.abs(a.y - b.y) < 1) return { d: `M${sx},${a.y} H${ex}`, lx: sx + 4, ly: a.y - 7 }
      const xm = ex - 14
      return { d: `M${sx},${a.y} H${xm} V${b.y} H${ex}`, lx: sx + 4, ly: a.y - 7 }
    }
    if (to.col === from.col) {
      const down = b.y > a.y
      const sy = a.y + (down ? ha.h : -ha.h); const ey = b.y + (down ? -hb.h : hb.h)
      return { d: `M${a.x},${sy} V${ey}`, lx: a.x + 6, ly: (sy + ey) / 2 }
    }
    // quay về cột trước: đi ngang sang trái rồi lên/xuống tới mép dưới/trên của đích
    const sx = a.x - ha.w
    const up = b.y < a.y
    const ey = b.y + (up ? hb.h : -hb.h)
    return { d: `M${sx},${a.y} H${b.x} V${ey}`, lx: b.x + 6, ly: a.y - 7 }
  }

  return (
    <div className="sop-flow" role="img" aria-label="Sơ đồ luồng quy trình">
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block', maxWidth: W, minWidth: W }}>
        <defs>
          {(['plain', 'yes', 'no', 'back'] as const).map((t) => (
            <marker key={t} id={`sop-ar-${t}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" fill={t === 'yes' ? '#12803f' : t === 'no' ? '#c2410c' : t === 'back' ? '#d97706' : '#667085'} />
            </marker>))}
        </defs>
        {L.lanes.map((l, i) => (
          <g key={l.key + i}>
            <rect x={0} y={i * LANE_H} width={W} height={LANE_H} fill={i % 2 ? 'rgba(120,100,160,.045)' : 'transparent'} />
            <line x1={0} x2={W} y1={(i + 1) * LANE_H} y2={(i + 1) * LANE_H} stroke="#e6e0f2" />
            <rect x={0} y={i * LANE_H} width={6} height={LANE_H} fill={l.color} />
            <foreignObject x={12} y={i * LANE_H} width={LABEL_W - 18} height={LANE_H}>
              <div className="sop-lane-name" style={{ color: l.color }}>{l.name}</div>
            </foreignObject>
          </g>))}
        {L.edges.map((e, i) => {
          const f = byId.get(e.from); const t = byId.get(e.to)
          if (!f || !t) return null
          const p = edgePath(f, t)
          const stroke = e.tone === 'yes' ? '#12803f' : e.tone === 'no' ? '#c2410c' : e.tone === 'back' ? '#d97706' : '#667085'
          return (
            <g key={i}>
              <path d={p.d} fill="none" stroke={stroke} strokeWidth={1.7} strokeDasharray={e.tone === 'back' ? '5 4' : undefined} markerEnd={`url(#sop-ar-${e.tone || 'plain'})`} />
              {e.label && <text x={p.lx} y={p.ly} fontSize={12} fontWeight={700} fill={stroke}>{e.label}</text>}
            </g>)
        })}
        {L.nodes.map((n) => {
          const p = pos(n)
          const color = n.kind === 'branch' ? '#d97706' : n.kind === 'end' ? '#12803f' : n.lane >= 0 ? L.lanes[n.lane].color : '#6422c8'
          const click = n.step && onSelect ? () => onSelect(n.step!) : undefined
          const common = { onClick: click, style: { cursor: click ? 'pointer' : 'default' } as React.CSSProperties, tabIndex: click ? 0 : undefined, onKeyDown: click ? (ev: React.KeyboardEvent) => { if (ev.key === 'Enter') click() } : undefined }
          if (n.kind === 'check') {
            const pts = `${p.x},${p.y - DIA_H / 2} ${p.x + DIA_W / 2},${p.y} ${p.x},${p.y + DIA_H / 2} ${p.x - DIA_W / 2},${p.y}`
            const ls = wrap(n.label, 13, 3)
            return (
              <g key={n.id} {...common}>
                <polygon points={pts} fill="#fff7ed" stroke="#c2410c" strokeWidth={selected === n.step ? 3 : 1.6} />
                {ls.map((t, i) => <text key={i} x={p.x} y={p.y + (i - (ls.length - 1) / 2) * 14 + 4} textAnchor="middle" fontSize={12} fontWeight={700} fill="#7c2d12">{t}</text>)}
              </g>)
          }
          if (n.kind === 'end') {
            return (<g key={n.id}><rect x={p.x - 52} y={p.y - 22} width={104} height={44} rx={22} fill="#e7f6ec" stroke="#12803f" strokeWidth={1.6} /><text x={p.x} y={p.y + 4} textAnchor="middle" fontSize={12} fontWeight={800} fill="#0b5d2c">Hoàn thành</text></g>)
          }
          const ls = wrap(n.label, 18, 2)
          const isSel = selected === n.step && n.kind === 'step'
          return (
            <g key={n.id} {...common}>
              <rect x={p.x - BOX_W / 2} y={p.y - BOX_H / 2} width={BOX_W} height={BOX_H} rx={9} fill={n.kind === 'branch' ? '#fff4e0' : '#fff'} stroke={color} strokeWidth={isSel ? 3.2 : 1.8} />
              {n.kind === 'step' && <><circle cx={p.x - BOX_W / 2} cy={p.y - BOX_H / 2} r={11} fill={color} stroke="#fff" strokeWidth={2} /><text x={p.x - BOX_W / 2} y={p.y - BOX_H / 2 + 4} textAnchor="middle" fontSize={12} fontWeight={800} fill="#fff">{n.step}</text></>}
              {ls.map((t, i) => <text key={i} x={p.x} y={p.y + (i - (ls.length - 1) / 2) * 15 + 4} textAnchor="middle" fontSize={13} fontWeight={600} fill="#1c2030">{t}</text>)}
              {n.sub && n.kind === 'step' && <text x={p.x + BOX_W / 2 - 8} y={p.y + BOX_H / 2 - 6} textAnchor="end" fontSize={12} fill="#667085">{n.sub}</text>}
            </g>)
        })}
      </svg>
      <div className="sop-legend"><i className="ok" />Đạt<i className="no" />Không đạt<i className="back" />Quay lại sau khi xử lý</div>
    </div>)
}

/** Luồng dọc một cột cho điện thoại: người làm hiện thành nhãn màu trên mỗi ô */
function SopFlowVertical({ detail, selected, onSelect }: { detail: SopDetail; selected?: number | null; onSelect?: (no: number) => void }) {
  return (
    <div className="sop-vflow">
      {detail.steps.map((s, i) => {
        const no = i + 1; const color = roleColor(detail, s.role)
        return (
          <div key={no} className="sop-vstep">
            <button type="button" className={clsx('sop-vbox', selected === no && 'on')} style={{ borderColor: color }} onClick={() => onSelect?.(no)}>
              <span className="sop-vrole" style={{ background: color }}>{roleName(detail, s.role)}</span>
              <span className="sop-vtitle"><b style={{ background: color }}>{no}</b>{s.title || `Bước ${no}`}</span>
              {s.minutes ? <small>{s.minutes} phút</small> : null}
            </button>
            {s.check ? (
              <div className="sop-vcheck">
                <div className="q">❓ {s.check.question || 'Đạt?'}</div>
                <div className="sop-vout ok">Đạt → {targetText(detail, s.check.yes)}</div>
                <div className="sop-vout no">Không đạt → {targetText(detail, s.check.no)}</div>
              </div>
            ) : no < detail.steps.length ? <div className="sop-varrow" aria-hidden><ArrowDown size={18} /></div> : null}
          </div>)
      })}
      <div className="sop-vend">Hoàn thành</div>
      {detail.branches.length > 0 && (
        <div className="sop-vbranches">
          <div className="sop-vbh">Xử lý khi không đạt</div>
          {detail.branches.map((b) => (
            <div key={b.key} className="sop-vbranch"><b>{branchLabel(b)}</b>{b.how && <p>{b.how}</p>}{b.back_to ? <span><CornerDownLeft size={14} />Sau đó quay lại bước {b.back_to}</span> : <span>Kết thúc quy trình sau khi xử lý</span>}</div>))}
        </div>)}
    </div>)
}
