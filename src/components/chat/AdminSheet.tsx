// Xem trước văn bản hành chính theo thể thức Việt Nam (Nghị định 30/2020/NĐ-CP): khối đầu 2 cột (đơn vị, số | Quốc hiệu, Tiêu ngữ, địa danh ngày tháng),
// tên loại văn bản + trích yếu, nội dung, nơi nhận và ô ký. Bố cục do máy chủ dựng (POST /docs/layout), cùng nguồn với tệp Word và PDF.
import { Md } from '../shared'
import type { AdminLayout } from '../../lib/composedDoc'

export default function AdminSheet({ m }: { m: AdminLayout }) {
  const per = m.signers.length <= 3 ? m.signers.length : m.signers.length === 4 ? 2 : 3
  const rows: string[][] = []
  for (let i = 0; i < m.signers.length; i += per || 1) rows.push(m.signers.slice(i, i + per))
  return (
    <div className="adm-wrap">
      <article className="adm-sheet" aria-label={`Văn bản ${m.typeName}`}>
        <header className={m.personal ? 'adm-head personal' : 'adm-head'}>
          {!m.personal && <div className="adm-left">
            <b>{m.org}</b>
            <i className="adm-rule" aria-hidden />
            <span>{m.number}</span>
            {m.subject && m.subjectOnLeft && <span className="adm-vv">{m.subject}</span>}
          </div>}
          <div className="adm-right">
            <b>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</b>
            <b className="adm-tn">Độc lập - Tự do - Hạnh phúc</b>
            {!m.personal && <em>{m.place}, {m.dateLine}</em>}
          </div>
        </header>
        <h2 className="adm-type">{m.typeName}</h2>
        {m.subject && !m.subjectOnLeft && <p className="adm-sub">{m.subject}</p>}
        <i className="adm-rule adm-rule-c" aria-hidden />
        {m.salutation && <p className={m.salutationLeft ? 'adm-gui left' : 'adm-gui'}>{m.salutation}</p>}
        {m.body && <div className="adm-body"><Md>{m.body}</Md></div>}
        {m.signMode === 'multi'
          ? (<>
            {rows.map((r, i) => (
              <div className="adm-sign multi" key={i} style={{ gridTemplateColumns: `repeat(${per}, 1fr)` }}>
                {r.map((s) => <div key={s}><b>{s}</b><em>{m.hint}</em><span className="adm-space" /></div>)}
              </div>))}
            {m.recipients.length > 0 && <div className="adm-to"><b><em>Nơi nhận:</em></b>{m.recipients.map((x) => <span key={x}>{x}</span>)}</div>}
          </>)
          : (
            <div className="adm-sign single">
              <div className="adm-to">{m.recipients.length > 0 && <><b><em>Nơi nhận:</em></b>{m.recipients.map((x) => <span key={x}>{x}</span>)}</>}</div>
              <div>{m.personal && <em className="adm-date">{m.place}, {m.dateLine}</em>}<b>{m.singleRole}</b><em>{m.hint}</em><span className="adm-space" /></div>
            </div>)}
      </article>
    </div>)
}
