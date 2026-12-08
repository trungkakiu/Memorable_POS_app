import { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { APP_CONFIG } from '../../lib/appConfig'
import { toast } from '../../store/ui'

// Khối "Cách tích hợp" viết cho đội kỹ thuật của hệ thống ngoài. Mã mẫu KHÔNG chứa khóa thật: khóa lấy từ biến môi trường của máy chủ họ.
const serverUrl = () => (import.meta.env.DEV ? APP_CONFIG.devServer : APP_CONFIG.server)

function Code({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false)
  async function copy() {
    try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 2000) } catch { toast.warn('Không tự sao chép được, hãy bôi đen và sao chép tay.') }
  }
  return (
    <div className="pa-code">
      <button type="button" className="btn ghost pa-code-copy" aria-label={`Sao chép ${label}`} onClick={() => void copy()}>{done ? <Check size={15} /> : <Copy size={15} />}{done ? 'Đã chép' : 'Sao chép'}</button>
      <pre tabIndex={0} aria-label={label}><code>{text}</code></pre>
    </div>)
}

export default function IntegrationHowTo({ slug }: { slug: string }) {
  const base = serverUrl()
  const curl = `# Chạy ở MÁY CHỦ của bạn. Khóa lấy từ biến môi trường, không để trong trang web.
curl -s -X POST ${base}/agent-api/v1/ask \\
  -H "Authorization: Bearer $MEMORABLE_AGENT_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{ "question": "Hôm nay phòng tôi ai chưa chấm công?", "user": { "hrm_code": "KD001" } }'`
  const script = `<!-- Dán vào trang của bạn (trang này phải nằm trong danh sách "Nguồn được nhúng" của khóa) -->
<script src="${base}/embed/agent.js?v=1"
        data-token-url="/memorable/token"
        data-title="${slug}"
        defer></script>`
  const node = `// Máy chủ của bạn (Node, Express). Chỉ máy chủ được cầm khóa dài hạn.
app.post('/memorable/token', requireLogin, async (req, res) => {
  const r = await fetch('${base}/agent-api/v1/sessions', {
    method: 'POST',
    headers: { Authorization: \`Bearer \${process.env.MEMORABLE_AGENT_KEY}\`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      origin: 'https://hrm.congty.vn',            // nguồn của chính trang bạn, ghi cứng
      user: { hrm_code: req.user.employeeCode },   // người ĐÃ đăng nhập vào hệ thống của bạn
    }),
  })
  const j = await r.json()
  if (!r.ok) return res.status(502).json({ error: 'Không lấy được phiên chat' })
  res.json({ token: j.data.token })               // chỉ trả token ngắn hạn (15 phút)
})`
  return (
    <section className="ac-card pa-howto">
      <div className="ac-card-top"><h3>Cách tích hợp</h3></div>
      <p className="ac-hint">Dành cho đội kỹ thuật của hệ thống muốn dùng Agent này. Chi tiết đầy đủ ở tài liệu <b>agent-api.md</b> (kho mã Memorable, thư mục docs).</p>
      <p className="ac-warn-line"><b>Khóa dài hạn chỉ dùng ở máy chủ.</b> Không dán vào trang web, ứng dụng điện thoại hay kho mã công khai. Trình duyệt chỉ cầm token ngắn hạn.</p>

      <h4>1. Gọi Agent từ máy chủ của bạn (API)</h4>
      <p className="ac-hint">Hỏi một câu và nhận câu trả lời có nguồn. Gọi một việc: <code>POST /agent-api/v1/tasks/&lt;mã việc&gt;/runs</code>, mặc định chỉ chạy thử.</p>
      <Code text={curl} label="Lệnh gọi mẫu" />

      <h4>2. Dán khung chat vào trang của bạn</h4>
      <p className="ac-hint">Bước A: dán thẻ script vào trang. Nút tròn góc màn hình sẽ mở khung chat.</p>
      <Code text={script} label="Thẻ script mẫu" />
      <p className="ac-hint">Bước B: máy chủ của bạn có một địa chỉ (ở trên là <code>/memorable/token</code>) xin token từ Memorable bằng khóa dài hạn rồi trả token cho trang. Token hết hạn thì khung chat tự xin lại.</p>
      <Code text={node} label="Máy chủ xin token mẫu" />
      <p className="ac-hint">Hệ thống của bạn phải tự xác thực người dùng trước và chỉ gửi đúng người đang đăng nhập. Người hỏi chỉ thấy phần dữ liệu họ được xem.</p>
    </section>)
}
