import type { ReactNode } from 'react'

/** Khối "Ví dụ" ngắn dưới trạng thái rỗng: dùng khối `ov-card` + danh sách `ceo-rows` của nền chung (không style riêng). */
export function AdmExamples({ title = 'Ví dụ', items }: { title?: string; items: { label: string; text: ReactNode }[] }) {
  return (
    <section className="ov-card">
      <header className="ov-card-h"><h2>{title}</h2></header>
      <ul className="ceo-rows">
        {items.map((it, i) => <li key={i}><span className="adm-wrap"><b>{it.label}</b> {it.text}</span></li>)}
      </ul>
    </section>)
}
export default AdmExamples
