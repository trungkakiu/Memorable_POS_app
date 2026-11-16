// Bản in / checklist A4: đầu trang có mã, phiên bản, ngày hiệu lực, người duyệt; bảng các bước có ô tích và cột ký tên.
import { useEffect } from 'react'
import { Printer } from 'lucide-react'
import { dt } from '../../lib/format'
import { roleName, targetText, totalMinutes } from './sopModel'
import type { SopDetail } from './sopModel'

export interface PrintMeta { title: string; version?: number | null; effective?: string | null; approver?: string | null; owner?: string | null; status?: string }

export default function SopPrint({ detail, meta }: { detail: SopDetail; meta: PrintMeta }) {
  // Khi in chỉ hiện bản in (CSS @media print dùng lớp này trên <body>)
  useEffect(() => {
    const on = () => document.body.classList.add('sop-printing'); const off = () => document.body.classList.remove('sop-printing')
    window.addEventListener('beforeprint', on); window.addEventListener('afterprint', off)
    return () => { window.removeEventListener('beforeprint', on); window.removeEventListener('afterprint', off); off() }
  }, [])
  return (
    <div className="flex flex-col gap-3">
      <div className="sop-printbar no-print">
        <span>Bản in A4 sạch, có ô tích và cột ký tên cho từng bước.</span>
        <button className="btn" onClick={() => window.print()}><Printer size={16} />In / Lưu PDF</button>
      </div>
      <article className="sop-print" aria-label="Bản in quy trình">
        <header>
          <div className="sp-code">{detail.code || 'Chưa có mã'}</div>
          <h1>{meta.title}</h1>
          <table className="sp-meta"><tbody>
            <tr><th>Phiên bản</th><td>{meta.version ? `v${meta.version}` : '—'}</td><th>Hiệu lực từ</th><td>{meta.effective ? dt(meta.effective, false) : '—'}</td></tr>
            <tr><th>Người duyệt</th><td>{meta.approver || '—'}</td><th>Chủ quy trình</th><td>{meta.owner || '—'}</td></tr>
            <tr><th>Thời gian dự kiến</th><td>{totalMinutes(detail) ? `${totalMinutes(detail)} phút` : '—'}</td><th>Ngày in</th><td>{dt(new Date().toISOString(), false)}</td></tr>
          </tbody></table>
        </header>
        {detail.purpose && <section><h2>Mục đích</h2><p>{detail.purpose}</p></section>}
        {detail.scope && <section><h2>Phạm vi áp dụng</h2><p>{detail.scope}</p></section>}
        {detail.safety && <section className="sp-safety"><h2>Lưu ý an toàn</h2><p>{detail.safety}</p></section>}
        <section>
          <h2>Các bước thực hiện</h2>
          <table className="sp-steps">
            <thead><tr><th style={{ width: 28 }}>Bước</th><th>Việc cần làm</th><th style={{ width: 92 }}>Người làm</th><th style={{ width: 120 }}>Thông số / ghi chú</th><th style={{ width: 28 }}>✓</th><th style={{ width: 70 }}>Ký tên</th></tr></thead>
            <tbody>
              {detail.steps.map((s, i) => (
                <tr key={i}>
                  <td className="c"><b>{i + 1}</b></td>
                  <td><b>{s.title}</b>{s.how && <div>{s.how}</div>}{s.warning && <div className="sp-w">⚠ {s.warning}</div>}{s.check && <div className="sp-c">Đạt → {targetText(detail, s.check.yes)}; Không đạt → {targetText(detail, s.check.no)}</div>}{s.form && <div className="sp-f">Biểu mẫu: {s.form}</div>}<div className="sp-m"><b>Người làm:</b> {roleName(detail, s.role)}{(s.params || []).map((p, j) => <div key={j}>{p.name}: {p.target}{p.unit ? ` ${p.unit}` : ''}{p.tolerance ? ` (${p.tolerance})` : ''}</div>)}{s.minutes ? <div>{s.minutes} phút</div> : null}</div></td>
                  <td>{roleName(detail, s.role)}</td>
                  <td>{(s.params || []).map((p, j) => <div key={j}>{p.name}: {p.target}{p.unit ? ` ${p.unit}` : ''}{p.tolerance ? ` (${p.tolerance})` : ''}</div>)}{s.minutes ? <div>{s.minutes} phút</div> : null}</td>
                  <td className="c"><span className="sp-box" /></td>
                  <td />
                </tr>))}
            </tbody>
          </table>
        </section>
        {detail.branches.length > 0 && <section><h2>Nhánh xử lý khi không đạt</h2><ul>{detail.branches.map((b) => <li key={b.key}><b>{b.key} {b.title}</b>: {b.how} {b.back_to ? `(quay lại bước ${b.back_to})` : ''}</li>)}</ul></section>}
        {detail.completion && <section><h2>Tiêu chí hoàn thành</h2><p>{detail.completion}</p></section>}
        {detail.records.length > 0 && <section><h2>Hồ sơ phải lưu</h2><ul>{detail.records.map((r, i) => <li key={i}>{r.name}{r.keep ? ` — lưu ${r.keep}` : ''}</li>)}</ul></section>}
        <footer className="sp-sign"><div>Người thực hiện: ____________________</div><div>Ngày: ____ / ____ / ______</div><div>Người kiểm tra: ____________________</div></footer>
      </article>
    </div>)
}
