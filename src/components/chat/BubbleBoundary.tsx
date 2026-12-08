// Mỗi bong bóng trả lời có "cầu chì" riêng: nếu một câu trả lời khó vẽ (thiếu trường, khuôn lạ) thì chỉ bong bóng đó báo lỗi nhẹ, cả trang vẫn chạy.
import { Component, ReactNode } from 'react'

export class BubbleBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(e: unknown) { try { console.error('Không vẽ được câu trả lời', e) } catch { /* bỏ qua */ } }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="ans-lost" role="alert">
        <span>Không hiển thị được câu trả lời này.</span>
        <button type="button" className="ans-lost-btn" onClick={() => this.setState({ failed: false })}>Bấm để thử lại</button>
      </div>)
  }
}
