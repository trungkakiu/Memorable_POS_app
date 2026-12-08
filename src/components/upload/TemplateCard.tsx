// Khối "Tải tệp mẫu": tên mẫu (không dòng mô tả, 21/11/2026), nút tải về và ba bước ngắn. Tệp mẫu do backend sinh (scripts/make-templates.js).
import { useState } from 'react'
import { Download, FileSpreadsheet, FileText } from 'lucide-react'
import { TEMPLATES, templateUrl } from './templates'
import type { TemplateKind } from './templates'

export default function TemplateCard({ kind, line }: { kind: TemplateKind; /** Một dòng nhỏ "Chưa có tệp? Tải mẫu Word / Excel" thay cho cả khối */ line?: boolean }) {
  const set = TEMPLATES[kind]
  const [pick, setPick] = useState(set.files[0].file)
  if (line) {
    return (
      <p className="tplc-line">Chưa có tệp? Tải mẫu{' '}
        {set.files.map((f, i) => <span key={f.file}>{i > 0 && ' / '}<a href={templateUrl(f.file)} download={f.file}>{f.format}</a></span>)}
      </p>)
  }
  return (
    <section className="tplc" aria-label="Tải tệp mẫu">
      <div className="tplc-head">
        <FileSpreadsheet className="tplc-ico" aria-hidden />
        <div className="tplc-txt"><b>Tải tệp mẫu: {set.name}</b></div>
      </div>
      <div className="tplc-act">
        {kind === 'business' ? (
          <>
            <select className="select tplc-sel" aria-label="Loại bảng tra cứu" value={pick} onChange={(e) => setPick(e.target.value)}>
              {set.files.map((f) => <option key={f.file} value={f.file}>{f.label}</option>)}
            </select>
            <a className="tplc-dl" href={templateUrl(pick)} download={pick}><Download size={18} aria-hidden />Tải mẫu Excel</a>
          </>
        ) : set.files.map((f, i) => (
          <a key={f.file} className={i === 0 ? 'tplc-dl' : 'tplc-dl alt'} href={templateUrl(f.file)} download={f.file}>
            {f.format === 'Word' ? <FileText size={18} aria-hidden /> : <FileSpreadsheet size={18} aria-hidden />}Tải {f.label}
          </a>))}
      </div>
      <ol className="tplc-steps" aria-label="Ba bước">
        <li><i>1</i>Tải mẫu</li><li><i>2</i>Điền theo hướng dẫn</li><li><i>3</i>Tải lên</li>
      </ol>
    </section>)
}
