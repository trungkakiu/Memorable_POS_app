// Tiêu đề trang dùng chung cho giao diện Quản lý: tiêu đề + một dòng mô tả bên trái, vùng nút bên phải.
// Không khung, không vạch màu: trang tự nhóm bằng khoảng trắng. Trên điện thoại vùng nút xuống dưới mô tả, giữ đúng thứ tự đọc.
// Kiểu ở styles/_components.scss (.ph).
import { ReactNode } from 'react'
import clsx from 'clsx'
import { HelpTip } from '../settings/HelpTip'

export interface PageHeadProps {
  /** Tên trang, ngắn, tiếng Việt thường ngày */
  title: ReactNode
  /** Một dòng mô tả trang trả lời câu hỏi gì; tối đa 2 dòng trên máy tính (3 dòng trên điện thoại), quá nữa mới cắt bằng …; nên giữ dưới ~150 ký tự */
  desc?: ReactNode
  /** Nút bên phải: tối đa một nút chính, còn lại là nút viền hoặc menu "⋯" */
  actions?: ReactNode
  /** Dòng phụ nhỏ dưới mô tả (VD "Cập nhật lúc 15:13"), không bắt buộc */
  meta?: ReactNode
  /** Mặc định h1; trang con trong một trang lớn có thể dùng h2 */
  as?: 'h1' | 'h2'
  className?: string
}

export default function PageHead({ title, desc, actions, meta, as: H = 'h1', className }: PageHeadProps) {
  return (
    <header className={clsx('ph', className)}>
      <div className="ph-text">
        {typeof desc === 'string' && desc ? <div className="ph-trow"><H className="ph-title">{title}</H><HelpTip className="adm-only" label={typeof title === 'string' ? title : 'Trang này'}>{desc}</HelpTip></div> : <H className="ph-title">{title}</H>}
        {desc && <p className="ph-desc" title={typeof desc === 'string' && desc.length > 110 ? desc : undefined}>{desc}</p>}
        {meta && <div className="ph-meta">{meta}</div>}
      </div>
      {actions && <div className="ph-actions">{actions}</div>}
    </header>)
}
