// Hộp Thuộc tính: nói bằng ngôn ngữ thường, không hiện mã trạng thái kỹ thuật.
import { ReactNode, useEffect, useState } from 'react'
import { Folder } from 'lucide-react'
import { get } from '../../lib/api'
import { KIND_LABEL as FILE_KIND, kindOf } from '../../lib/preview'
import { Modal } from '../ui'
import { DataKind, FileIcon, FileState, KIND_LABEL, Sens, fmtDate, fmtSize, friendly } from './common'
import { STATE_LABEL } from './entries'
import { ScopeChanger } from '../knowledge/ScopeChanger'

export type PropsTarget =
  | { kind: 'file' | 'folder' | 'space'; id: number; name: string }
  | { kind: 'many'; name: string; files: number; folders: number; size: number }

interface Props_ {
  kind: 'file' | 'folder' | 'space'; id: number; name: string; path?: string; filename?: string; filetype?: string; filesize?: number; attachment_count?: number
  status?: string; state?: FileState | 'archived'; data_kind?: DataKind | null; scope?: string | null; sensitivity_level?: Sens | null; owner_name?: string | null; created_at?: string | null; updated_at?: string
  file_count?: number; folder_count?: number; total_size?: number; created_by_name?: string | null
}

const SENS: Record<Sens, string> = { internal: 'Nội bộ: mọi người trong công ty xem được sau khi duyệt', restricted: 'Hạn chế: tài liệu mật, không gửi cho AI' }
const KIND_NAME = { file: 'Tệp', folder: 'Thư mục', space: 'Lĩnh vực' } as const
const size = (b?: number) => (b ? `${fmtSize(b)} (${b.toLocaleString('vi-VN')} byte)` : 'Chưa có dữ liệu')

function Row({ label, children }: { label: string; children: ReactNode }) {
  if (children === null || children === undefined || children === '') return null
  return <><dt>{label}</dt><dd>{children}</dd></>
}

export default function PropertiesDialog({ target, onClose }: { target: PropsTarget; onClose: () => void }) {
  const [data, setData] = useState<Props_ | null>(null)
  const [error, setError] = useState('')
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (target.kind === 'many') return
    let on = true
    get<Props_>('/drive/properties', { kind: target.kind, id: target.id })
      .then((d) => { if (on) setData(d) })
      .catch((e) => { if (on) setError(friendly(e, 'Chưa lấy được thông tin của mục này. Hãy thử lại sau.')) })
    return () => { on = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target.kind, target.kind === 'many' ? 0 : target.id, tick])

  const name = data?.name || target.name
  const fileIcon = target.kind === 'file' || (target.kind === 'many' && !target.folders && target.files === 1)
  return (
    <Modal title="Thuộc tính" size="sm" onClose={onClose} footer={<button className="btn outline" onClick={onClose}>Đóng</button>}>
      <div className="dv-prop-head">
        {fileIcon ? <FileIcon name={data?.filename || name} size={32} className="dv-file" /> : <Folder size={32} className="dv-folder" />}
        <b title={name}>{name}</b>
      </div>
      {error && <div className="dv-status-err">{error}</div>}
      {target.kind === 'many' && (
        <dl className="dv-prop">
          <Row label="Gồm">{[target.folders ? `${target.folders} thư mục` : '', target.files ? `${target.files} tệp` : ''].filter(Boolean).join(', ')}</Row>
          <Row label="Tổng cỡ các tệp">{size(target.size)}</Row>
          {target.folders > 0 && <Row label="Lưu ý">Tổng cỡ chưa tính các tệp nằm trong thư mục.</Row>}
        </dl>)}
      {target.kind !== 'many' && !data && !error && <div className="text-muted">Đang lấy thông tin...</div>}
      {data && (
        <dl className="dv-prop">
          <Row label="Loại">{KIND_NAME[data.kind]}{data.filename ? `, ${FILE_KIND[kindOf(data.filename)]}` : ''}</Row>
          {data.kind !== 'space' && <Row label="Vị trí">{data.path}</Row>}
          {data.kind === 'file' ? <>
            <Row label="Tên tệp gốc">{data.filename}</Row>
            <Row label="Cỡ">{size(data.filesize)}</Row>
            <Row label="Số tệp đính kèm">{data.attachment_count}</Row>
            <Row label="Tình trạng">{data.state === 'archived' ? 'Trong Thùng rác' : data.state ? STATE_LABEL[data.state] : ''}</Row>
            <Row label="Dùng làm">{data.data_kind ? KIND_LABEL[data.data_kind] : ''}</Row>
            <Row label="Kho tổng"><ScopeChanger itemId={data.id} scope={data.scope} onDone={() => setTick((n) => n + 1)} /></Row>
            <Row label="Ai được xem">{data.sensitivity_level ? SENS[data.sensitivity_level] : ''}</Row>
            <Row label="Người phụ trách">{data.owner_name}</Row>
            <Row label="Ngày tạo">{fmtDate(data.created_at)}</Row>
            <Row label="Ngày sửa">{fmtDate(data.updated_at)}</Row>
          </> : <>
            <Row label="Gồm">{`${data.file_count ?? 0} tệp, ${data.folder_count ?? 0} thư mục`}</Row>
            <Row label="Tổng cỡ">{size(data.total_size)}</Row>
            <Row label={data.kind === 'space' ? 'Chủ lĩnh vực' : 'Người tạo'}>{data.created_by_name}</Row>
            <Row label="Ngày tạo">{fmtDate(data.created_at)}</Row>
          </>}
        </dl>)}
    </Modal>)
}
