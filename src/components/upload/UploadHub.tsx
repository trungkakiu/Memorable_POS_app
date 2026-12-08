// Một lối vào duy nhất cho mọi việc tải lên: hộp có 4 ô lớn (Quy trình · Tài liệu/Bài viết · Hướng dẫn xử lý lỗi · Mẫu câu hỏi);
// "Bảng tra cứu" (luồng Nghiệp vụ) nằm ở mục "Loại khác".
// Máy tính: hộp giữa màn. Điện thoại: sheet từ dưới lên. Mỗi ô mở một trình hướng dẫn 2–3 bước.
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BookOpen, Briefcase, HardDriveDownload, FileSpreadsheet, Scale, History, FileText, FileUp, Newspaper, Sparkles, TriangleAlert, Workflow } from 'lucide-react'
import { LocalFile, fromBrowserFile, pickLocalFiles } from '../../lib/api'
import { toast } from '../../store/ui'
import { Modal } from '../ui'
import { friendly } from '../drive/common'
import type { DataKind } from '../drive/common'
import BusinessFlow from './BusinessFlow'
import DocumentFlow from './DocumentFlow'
import ChooseSheet from './ChooseSheet'
import RuleFlow from './RuleFlow'
import type { SpaceRef } from './uploadApi'

/** Ba luồng cũ + hai luồng mới của 4 nút đầu vào: runbook (Hướng dẫn xử lý lỗi), docmenu (Tài liệu / Bài viết). */
export type HubStart = DataKind | 'runbook' | 'docmenu' | 'bizmenu' | 'rule' | 'knowmenu'

export interface HubProps {
  /** Vào thẳng một luồng (ba thẻ ở trang chủ). */
  start?: HubStart
  /** Tệp đã có sẵn (kéo thả hoặc đã chọn): vào luồng Tài liệu/Nghiệp vụ ở bước kiểm tra. */
  files?: LocalFile[]
  subPaths?: string[][]
  space?: SpaceRef
  folderId?: number | null
  onClose: () => void
}

const TILES: { kind: HubStart | 'prompt'; label: string; Icon: typeof FileText }[] = [
  { kind: 'bizmenu', label: 'Nghiệp vụ', Icon: Briefcase },
  { kind: 'docmenu', label: 'Tài liệu / Bài viết', Icon: FileText },
  { kind: 'runbook', label: 'Hướng dẫn xử lý lỗi', Icon: TriangleAlert },
  { kind: 'prompt', label: 'Mẫu câu hỏi', Icon: Sparkles },
]

export default function UploadHub({ start, files, subPaths, space, folderId, onClose }: HubProps) {
  const nav = useNavigate()
  const [flow, setFlow] = useState<HubStart | null>(start ?? (files?.length ? 'document' : null))
  const [first, setFirst] = useState<LocalFile[] | undefined>(files)
  const [busy, setBusy] = useState(false)
  const [driveStart, setDriveStart] = useState(false) // vào thẳng cách "Từ link Google Drive" của luồng
  const [bizDoc, setBizDoc] = useState(false) // tải tệp kiến thức chuyên môn: có ô Nghiệp vụ, mỗi tệp tự xếp
  const [viaMenu, setViaMenu] = useState(false) // vào Quy trình / Bảng tra cứu từ tấm Nghiệp vụ: Quay lại về tấm đó
  // Hướng dẫn xử lý lỗi: mở thẳng trang soạn (nhập từ tệp nằm trong ô "Điền nhanh" của trang đó)
  // Quy trình cũng đi thẳng tới trang soạn (bước 1 là chọn tệp hoặc gõ từng bước)
  useEffect(() => { if (flow === 'runbook') { onClose(); nav('/items/new?type=runbook') } else if (flow === 'process') { onClose(); nav('/items/new?type=sop') } }, [flow]) // eslint-disable-line

  // Bấm ô Bảng tra cứu: mở luôn hộp chọn tệp; không chọn gì thì vào bước chọn tệp
  // (từ nay vào bước chọn tệp của luồng, nơi có cả "Chọn tệp từ máy" lẫn "Từ link Google Drive")
  function open(kind: 'business') { setFirst(undefined); setFlow(kind) }
  const go = (type: string) => { onClose(); nav(`/items/new?type=${type}`) }
  async function docFromPick(biz = false) {
    try {
      const f = await pickLocalFiles()
      if (f.length) { setBizDoc(biz); setFirst(f); setFlow('document') }
    } catch (e) { toast.error(friendly(e, 'Không mở được hộp chọn tệp.')) }
  }
  async function docFromDrop(list: File[]) {
    try { setFirst(await Promise.all(list.map(fromBrowserFile))); setFlow('document') }
    catch { toast.warn('Không đọc được một số mục. Hiện chỉ kéo thả được tệp, chưa kéo được cả thư mục.') }
  }
  const back = <button className="btn outline" onClick={() => (viaMenu ? setFlow('bizmenu') : start ? onClose() : setFlow(null))}>{start && !viaMenu ? 'Hủy' : 'Quay lại'}</button>
  const closeMenu = start ? onClose : () => setFlow(null)

  if (flow === 'runbook' || flow === 'process') return null
  if (flow === 'document') return <DocumentFlow files={first} subPaths={subPaths} space={bizDoc ? undefined : space} folderId={folderId} withBusiness={bizDoc} startDrive={driveStart} onClose={onClose} />
  if (flow === 'rule') return <RuleFlow onClose={onClose} back={() => setFlow('bizmenu')} />
  if (flow === 'business') return <BusinessFlow file={first?.[0]} space={space} folderId={folderId} onClose={onClose} />

  if (flow === 'bizmenu') {
    return (
      <ChooseSheet title="Tải lên nghiệp vụ" onClose={closeMenu}
        items={[
          { key: 'process', name: 'Quy trình', icon: <Workflow size={20} />, onPick: () => { setViaMenu(true); setFlow('process') } },
          { key: 'rule', name: 'Quy tắc', icon: <Scale size={20} />, onPick: () => { setViaMenu(true); setFlow('rule') } },
          { key: 'knowledge', name: 'Kiến thức chuyên môn', icon: <BookOpen size={20} />, onPick: () => { setViaMenu(true); setFlow('knowmenu') } },
          { key: 'business', name: 'Bảng tra cứu', icon: <FileSpreadsheet size={20} />, onPick: () => { setViaMenu(true); open('business') } },
        ]} />)
  }
  if (flow === 'knowmenu') {
    return (
      <ChooseSheet title="Kiến thức chuyên môn" onClose={() => setFlow('bizmenu')} items={[
        { key: 'file', name: 'Tải tệp', icon: <FileUp size={20} />, onPick: () => void docFromPick(true) },
        { key: 'drive', name: 'Từ link Google Drive', icon: <HardDriveDownload size={20} />, onPick: () => { setBizDoc(true); setFirst(undefined); setDriveStart(true); setFlow('document') } },
        { key: 'write', name: 'Viết bài', icon: <Newspaper size={20} />, onPick: () => go('article') },
      ]} />)
  }
  if (flow === 'docmenu') {
    return (
      <ChooseSheet title="Tải lên tài liệu" onClose={closeMenu} items={[
        { key: 'file', name: 'Tải tệp', desc: 'Word, Excel, PDF, ảnh', icon: <FileUp size={20} />, onPick: () => void docFromPick() },
        { key: 'drive', name: 'Từ link Google Drive', desc: 'Dán link tệp hoặc thư mục', icon: <HardDriveDownload size={20} />, onPick: () => { setBizDoc(false); setFirst(undefined); setDriveStart(true); setFlow('document') } },
        { key: 'write', name: 'Viết bài', desc: 'Soạn ngay trên màn hình', icon: <Newspaper size={20} />, onPick: () => go('article') },
      ]} />)
  }
  return (
    <Modal title="Tải lên" size="md" className="wiz" onClose={onClose}
      footer={<button className="btn outline" onClick={onClose}>Đóng</button>}>
      <div className="wiz-tiles two" role="group" aria-label="Loại tải lên">
        {TILES.map(({ kind, label, Icon }) => <button key={kind} type="button" className="wiz-tile" onClick={() => (kind === 'prompt' ? go('prompt') : setFlow(kind))}><Icon aria-hidden />{label}</button>)}
      </div>
      <button type="button" className="btn outline" style={{ width: '100%', minHeight: 48, marginTop: 10, fontSize: 16 }} onClick={() => { onClose(); nav('/lo-tai-len') }}><History size={18} aria-hidden />Lô tải gần đây</button>
    </Modal>)
}

void fromBrowserFile
