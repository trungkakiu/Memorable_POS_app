import { useState } from 'react'
import { BookHeart, Brain } from 'lucide-react'
import { MemoryPanel } from '../components/Memory'
import { NotebookPanel } from '../components/Notebook'

/** Người đọc: xem, sửa hoặc bảo trợ lý quên những điều đã ghi nhớ về mình (sổ tay đồng cảm và các điều đã nhớ). */
export default function ReaderMemory() {
  const [tab, setTab] = useState<'notebook' | 'memory'>('notebook')
  return (
    <div className="flex flex-col gap-5 max-w-[980px] mx-auto w-full">
      <div><h1 className="rd-h2 !text-[1.8em]"><BookHeart size={30} className="text-brand-fg" />Sổ tay của tôi</h1>
        <p className="rd-sub !mb-0">Những điều trợ lý ghi nhớ để hiểu và giúp anh/chị tốt hơn. Anh/chị toàn quyền xem, sửa hoặc xóa.</p></div>
      <div className="flex gap-2 flex-wrap" role="tablist">
        <button role="tab" aria-selected={tab === 'notebook'} className={`rd-btn sm !min-h-[44px] ${tab === 'notebook' ? '' : 'secondary'}`} onClick={() => setTab('notebook')}><BookHeart size={16} />Sổ tay</button>
        <button role="tab" aria-selected={tab === 'memory'} className={`rd-btn sm !min-h-[44px] ${tab === 'memory' ? '' : 'secondary'}`} onClick={() => setTab('memory')}><Brain size={16} />Điều đã nhớ</button>
      </div>
      {tab === 'notebook' ? <NotebookPanel plain /> : <MemoryPanel plain />}
    </div>)
}
