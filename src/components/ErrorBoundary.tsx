import { Component, ReactNode } from 'react'
import { RefreshCw } from 'lucide-react'

/** Chặn lỗi hiển thị toàn ứng dụng: thay vì trang trắng, hiện lời nhắn dễ hiểu và nút tải lại. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(e: unknown) { try { console.error('Lỗi hiển thị', e) } catch { /* bỏ qua */ } }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div role="alert" style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, background: 'var(--surface, #f8fafc)', color: 'var(--ink, #0f172a)', fontFamily: 'inherit' }}>
        <div style={{ maxWidth: 420, textAlign: 'center' }}>
          <h1 style={{ fontSize: 22, margin: '0 0 8px' }}>Trang gặp trục trặc</h1>
          <p style={{ fontSize: 16, lineHeight: 1.5, margin: '0 0 18px', color: 'var(--muted, #475569)' }}>Có lỗi khi hiển thị trang này. Dữ liệu của bạn không bị mất. Bạn bấm nút bên dưới để tải lại.</p>
          <button type="button" onClick={() => location.reload()} style={{ minHeight: 48, padding: '0 22px', fontSize: 16, fontWeight: 700, borderRadius: 10, border: 0, background: '#1f5130', color: '#fff', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <RefreshCw size={18} />Tải lại trang
          </button>
          <button type="button" onClick={() => { try { localStorage.removeItem('memorable.chat.u') } catch { /* bỏ qua */ } location.hash = '#/'; location.reload() }} style={{ minHeight: 48, padding: '0 22px', marginTop: 12, fontSize: 16, fontWeight: 700, borderRadius: 10, border: '1.5px solid #1f5130', background: 'transparent', color: 'var(--ink, #0f172a)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 8 }}>Mở đoạn chat mới</button>
        </div>
      </div>)
  }
}
