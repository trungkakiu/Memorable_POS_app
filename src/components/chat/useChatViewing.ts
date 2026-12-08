// Khung chat đang hiện trên màn hình: khi câu trả lời xong mà không có khung nào hiện thì kho chat báo "Trợ lý đã trả lời" (bấm để quay lại).
// Cũng thử khôi phục câu trả lời cho câu hỏi bị gián đoạn do tải lại trang.
import { useEffect } from 'react'
import { useChat } from '../../store/chat'

export function useChatViewing(path?: string) {
  useEffect(() => {
    const s = useChat.getState()
    s.viewChat(1, path)
    void s.recoverPending()
    return () => useChat.getState().viewChat(-1)
  }, [path])
}
