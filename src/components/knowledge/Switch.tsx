// Công tắc gạt dùng chung cho "Trợ lý dùng" (kho, lĩnh vực, thư mục, từng tài liệu, các tài liệu đã chọn). Vùng bấm tối thiểu 44px trên điện thoại.
import clsx from 'clsx'

export default function Switch({ checked, onChange, label, disabled, className }: { checked: boolean; onChange: (next: boolean) => void; label: string; disabled?: boolean; className?: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} title={label} disabled={disabled} className={clsx('sw', checked && 'on', className)}
      onClick={(e) => { e.stopPropagation(); onChange(!checked) }}>
      <i aria-hidden />
    </button>)
}
