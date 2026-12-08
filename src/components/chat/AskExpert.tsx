// Hỏi người biết: thẻ dưới câu trả lời "không đủ thông tin" (Chat, Văn phòng, Sản xuất) và danh sách "Câu hỏi của tôi".
// Không hiện cho câu vượt cấp (đã có luồng xin cấp). Không gọi AI: chỉ chuyển câu hỏi cho người phụ trách.
import { ReactNode, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import clsx from 'clsx'
import { CheckCircle2, ChevronDown, ChevronUp, Loader2, MessageCircleQuestion, UserRound } from 'lucide-react'
import { ApiError, LocalFile } from '../../lib/api'
import { toast } from '../../store/ui'
import { QuestionPhotos, LocalPhotoStrip } from './QuestionPhotos'
import { askExpert, attachQuestionPhotos, photosOnly, ExpertInfo, KQ_CHANGED, KQ_STATUS_TEXT, KQuestion, kqChanged, listQuestions } from '../../lib/askExpert'
import { dt } from '../../lib/format'
import { Md } from '../shared'
import { Field, Modal } from '../ui'
import type { UiVariant } from './LevelBlocked'
import { friendlyName } from '../../lib/friendlyName'

const BTN: Record<UiVariant, string> = { admin: 'btn sm', reader: 'rd-btn sm', field: 'fd-btn primary' }
const BTN2: Record<UiVariant, string> = { admin: 'btn outline sm', reader: 'rd-btn secondary sm', field: 'fd-btn soft' }
/** Nơi đọc câu trả lời theo giao diện */
const MINE_PATH: Record<UiVariant, string> = { admin: '/hoi-nguoi-biet?tab=mine', reader: '/me?tab=questions', field: '/tro-ly' }

const lower1 = (t: string) => t.charAt(0).toLowerCase() + t.slice(1)
/** Lý do chọn người, nói bằng lời thường (không số lượng tài liệu, không tên đăng nhập). */
const niceReason = (r?: string) => (r ? r.replace(/^Giữ\s+\d+\s+tài liệu đã duyệt/i, 'đang phụ trách các tài liệu').replace(/\s+/g, ' ').trim() : '')

// Câu đã gửi trong phiên này: thẻ hiện lại đúng trạng thái khi khung chat vẽ lại
const sent = new Map<string, string>()

/** Hiện thẻ khi máy chủ cho phép hỏi người biết cho câu trả lời này */
export const canAskExpert = (a?: { insufficient_info?: boolean; level_blocked?: unknown; expert?: ExpertInfo; mode?: string } | null) =>
  !!a && !!a.insufficient_info && !a.level_blocked && !!a.expert?.can_ask && a.mode !== 'web'

export function AskExpertCard({ question, expert, variant = 'admin', files, children }: { question: string; expert: ExpertInfo; variant?: UiVariant; /** Ảnh vừa gửi trong chat, gửi kèm khi hỏi người biết */ files?: LocalFile[]; /** Nút phụ (Tìm trên Internet…) */ children?: ReactNode }) {
  const nav = useNavigate()
  const [open, setOpen] = useState(false)
  const [to, setTo] = useState<string | null>(() => sent.get(question) ?? null)
  const who = expert.suggested?.name
  return (
    <div className={clsx('ax-card', variant)} role="status">
      <span className="ax-ic" aria-hidden>{to ? <CheckCircle2 size={variant === 'field' ? 24 : 18} /> : <MessageCircleQuestion size={variant === 'field' ? 24 : 18} />}</span>
      <div className="ax-m">
        {to ? <>
          <b>Đã gửi cho {to}</b>
          <small>Anh/chị sẽ nhận thông báo khi có câu trả lời.</small>
        </> : <>
          <b>Chưa có tài liệu trả lời câu này</b>
          {/* Khối Sản xuất: gọn, không giải thích lý do chọn người */}
          {variant === 'field'
            ? (who && <small>Người nhận: <u>{who}</u></small>)
            : <small>{who ? <>Hỏi <u>{who}</u>{expert.suggested?.reason ? `, ${lower1(niceReason(expert.suggested.reason))}` : ''}.</> : 'Gửi cho người phụ trách để được trả lời.'}</small>}
        </>}
      </div>
      <div className="ax-a">
        {to ? <button type="button" className={BTN2[variant]} onClick={() => nav(MINE_PATH[variant])}>Xem câu hỏi của tôi</button>
          : <button type="button" className={BTN[variant]} onClick={() => setOpen(true)}><UserRound size={variant === 'field' ? 22 : 15} />{variant === 'field' ? 'Hỏi người biết' : who ? `Hỏi ${who}` : 'Hỏi người biết'}</button>}
        {!to && children}
      </div>
      {open && <AskExpertDialog question={question} expert={expert} files={files} onClose={() => setOpen(false)} onSent={(name) => { sent.set(question, name); setTo(name); setOpen(false) }} />}
    </div>)
}

/** Hộp xác nhận: sửa lại câu hỏi cho rõ rồi gửi */
export function AskExpertDialog({ question, expert, files, onClose, onSent }: { question: string; expert: ExpertInfo; /** Ảnh của câu hỏi gốc (nếu có): gửi kèm, người nhận xem được */ files?: LocalFile[]; onClose: () => void; onSent: (name: string) => void }) {
  const photos = photosOnly(files || [])
  const [withPhotos, setWithPhotos] = useState(true)
  const [q, setQ] = useState(question.slice(0, 1000))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const t = q.trim()
  const who = expert.suggested
  async function send() {
    setBusy(true); setErr(null)
    try {
      const r = await askExpert({ question: t, source: 'ask_fail', ...(expert.space_id ? { space_id: expert.space_id } : {}), ...(who ? { assignee_id: who.id } : {}) })
      if (withPhotos && photos.length && r?.id) {
        const failed = await attachQuestionPhotos(r.id, photos)
        if (failed) toast.warn(`Đã gửi câu hỏi nhưng ${failed} ảnh chưa gửi được. Anh/chị nhờ người phụ trách xem trực tiếp nhé.`)
      }
      kqChanged()
      onSent(friendlyName(r?.assignee?.name) || who?.name || 'người phụ trách')
    } catch (e) {
      const er = e instanceof ApiError ? e : null
      setErr(er?.status === 429 ? 'Anh/chị đã gửi nhiều câu hỏi hôm nay. Vui lòng thử lại vào ngày mai.' : er ? er.full : String(e))
      setBusy(false)
    }
  }
  return (
    <Modal title="Hỏi người biết" size="sm" onClose={onClose} closable={!busy}
      footer={<>
        <button type="button" className="btn outline" disabled={busy} onClick={onClose}>Hủy</button>
        <button type="button" className="btn" disabled={busy || t.length < 5} onClick={() => void send()}>{busy && <Loader2 size={15} className="animate-spin" />}Gửi câu hỏi</button>
      </>}>
      <div className="ceo-form">
        {err && <div className="ov-error" role="alert">{err}</div>}
        <p className="ax-to">{who ? <>Gửi cho <b>{friendlyName(who.name)}</b>{who.reason ? ` · ${niceReason(who.reason)}` : ''}</> : 'Gửi cho người kiểm duyệt đang phụ trách.'}</p>
        <Field label="Câu hỏi" hint="Viết rõ để người trả lời hiểu ngay. Không ghi mật khẩu.">
          <textarea className="textarea" rows={4} maxLength={1000} autoFocus value={q} onChange={(e) => setQ(e.target.value)} />
        </Field>
        {photos.length > 0 && (
          <div className="kq-ask-ph">
            <label className="check"><input type="checkbox" checked={withPhotos} disabled={busy} onChange={(e) => setWithPhotos(e.target.checked)} />Gửi kèm {photos.length} ảnh để người trả lời xem</label>
            {withPhotos && <LocalPhotoStrip files={photos} />}
          </div>)}
      </div>
    </Modal>)
}

/** "Câu hỏi của tôi" cho giao diện Văn phòng và Sản xuất: đọc câu trả lời ngay tại đây */
export function MyQuestions({ variant = 'reader' }: { variant?: 'reader' | 'field' }) {
  const [rows, setRows] = useState<KQuestion[] | null>(null)
  const [err, setErr] = useState(false)
  const [open, setOpen] = useState<number | null>(null)
  const nav = useNavigate()
  useEffect(() => {
    const load = () => listQuestions('mine').then((r) => { setRows(r); setErr(false) }).catch(() => setErr(true))
    void load()
    window.addEventListener(KQ_CHANGED, load)
    return () => window.removeEventListener(KQ_CHANGED, load)
  }, [])
  const field = variant === 'field'
  if (err) return <div className="rd-callout warn !p-3">Chưa tải được câu hỏi của anh/chị. Vui lòng thử lại sau.</div>
  if (!rows) return <div className="text-muted flex items-center gap-2"><Loader2 size={18} className="animate-spin" />Đang tải…</div>
  // Trống: nút "Hỏi người biết" không nằm ở đây mà dưới câu trả lời của trợ lý, nên chỉ đường tới trợ lý
  if (!rows.length) return (
    <div className="ax-none">Anh/chị chưa hỏi người biết câu nào. Khi trợ lý chưa trả lời được, anh/chị sẽ thấy nút “Hỏi người biết” ngay dưới câu trả lời.
      <div className="mt-1"><button type="button" className="ov-link" style={{ marginLeft: 0, paddingLeft: 0 }} onClick={() => nav(field ? '/hoi' : '/')}>Mở trợ lý</button></div></div>)
  return (
    <div className={clsx('ax-mine', field && 'field')}>
      {rows.map((r) => {
        const isOpen = open === r.id || (open === null && r.status === 'answered' && r.id === rows.find((x) => x.status === 'answered')?.id)
        return (
          <div key={r.id} className={clsx('ax-mine-row', r.status)}>
            <button type="button" className="ax-mine-q" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? -1 : r.id)}>
              <span className="min-w-0 flex-1"><b>{r.question}</b>
                <small>{KQ_STATUS_TEXT[r.status]}{r.assignee ? ` · ${r.status === 'answered' ? 'trả lời bởi' : 'gửi cho'} ${friendlyName(r.assignee.name)}` : ''} · {dt(r.answered_at || r.created_at, false)}{r.status === 'closed' && r.close_reason ? ` · Lý do đóng: ${r.close_reason}` : ''}</small></span>
              {r.status === 'answered' && (isOpen ? <ChevronUp size={field ? 24 : 18} /> : <ChevronDown size={field ? 24 : 18} />)}
            </button>
            {isOpen && r.answer && (
              <div className="ax-mine-a">
                <Md>{r.answer}</Md>
              </div>)}
            {isOpen && <QuestionPhotos qid={r.id} photos={r.photos} />}
          </div>)
      })}
    </div>)
}

/** Câu hỏi về việc nội bộ công ty (lương, quy chế, tạm ứng...): trên Internet không có câu trả lời, không mời tìm ngoài. */
export const isInternalQuestion = (q: string) => !/(thong tu|nghi dinh|bo luat|luat |thue suat|bieu thue)/.test(q.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd')) && /\b(luong|phu cap|quy che|noi quy|noi bo|cong ty (?:minh|toi|chung ta|em|anh)|nhan su|nghi viec|tam ung|hoan ung|han muc|khoa so|hang khuyen mai|chung tu|hoa don|cong no|bao hiem|kinh phi|khuyen mai|hach toan|ke toan|tai khoan|but toan|bang luong|phieu|nhap kho|quyet toan)\b/.test(q.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd'))

/** Hai nút phụ nhỏ cùng một hàng dưới câu trả lời "chưa đủ thông tin" (không khung màu): Hỏi người biết · Tìm trên Internet */
export function InsufficientActions({ question, expert, onWeb: onWebProp, onSearch, variant = 'reader', webOffer }: { question: string; expert?: ExpertInfo; onWeb?: () => void; onSearch?: () => void; variant?: UiVariant; /** máy chủ (present.js): chỉ mời tìm Internet với câu về luật, thông tư, nghị định */ webOffer?: boolean }) {
  const nav = useNavigate()
  let onWeb = onWebProp
  const [open, setOpen] = useState(false)
  const [to, setTo] = useState<string | null>(() => sent.get(question) ?? null)
  const [later, setLater] = useState(false)
  const can = !!expert?.can_ask
  if (onWeb && (isInternalQuestion(question) || webOffer === false)) onWeb = undefined
  if (!can && !onWeb && !onSearch) return null
  return (
    <div className="ans-alt-row">
      {can && !to && !later && <span className="w-full text-[0.9em]">Anh/chị có muốn chuyển câu hỏi này cho người phụ trách không?</span>}
      {can && (to
        ? <button type="button" onClick={() => nav(MINE_PATH[variant])}><CheckCircle2 size={15} />Đã gửi cho {to}</button>
        : <button type="button" onClick={() => setOpen(true)}><UserRound size={15} />Hỏi người biết</button>)}
      {can && !to && (later
        ? <span className="w-full text-[0.9em]">Em đã giữ câu hỏi ở mục “Chưa có đáp án”; khi có lời đáp em sẽ báo anh/chị.</span>
        : <button type="button" style={{ minHeight: 44 }} onClick={() => setLater(true)}>Không, để sau</button>)}
      {onWeb && <button type="button" onClick={onWeb}>Tìm trên Internet</button>}
      {!onWeb && onSearch && <button type="button" onClick={onSearch}>Tìm trong thư viện</button>}
      {open && expert && <AskExpertDialog question={question} expert={expert} onClose={() => setOpen(false)} onSent={(name) => { sent.set(question, name); setTo(name); setOpen(false) }} />}
    </div>)
}
