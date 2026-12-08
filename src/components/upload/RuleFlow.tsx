// Luồng Quy tắc: thêm NHIỀU quy tắc một lượt. Chọn Nghiệp vụ một lần; dán nhiều dòng hoặc chọn tệp mẫu để tách thành thẻ; sửa từng thẻ; Lưu nháp / Gửi duyệt cả lượt.
// Chỉ bắt buộc "Nếu" và "Thì" (tên tự đặt). Lỗi chỉ hiện khi bấm lưu, ngay tại ô thiếu. Máy chủ: đọc POST /nghiep-vu/rules/import/parse (không AI), lưu POST /nghiep-vu/rules/bulk.
import { usePublishUi } from '../../lib/publish'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CheckCircle2, Loader2, Plus, Trash2, Upload, Wand2 } from 'lucide-react'
import clsx from 'clsx'
import { ApiError, LocalFile, download, pickLocalFiles, post, postFiles } from '../../lib/api'
import { AUTO_PLACE, Placement, SuggestedPlace, placeFields } from '../../lib/nghiepVu'
import { toast } from '../../store/ui'
import { Field, Modal } from '../ui'
import { DRIVE_CHANGED } from '../drive/common'
import BusinessPicker from '../nghiepvu/BusinessPicker'
import { DriveLinkButton, DriveLinkModal } from './DriveLink'

interface Card { key: number; title: string; cond: string; then: string; exc: string; ex: string; more: boolean; allow: boolean; srv: string }
interface Parsed { title: string; if_text: string; then_text: string; exception: string; example: string }
interface BulkResult { created: number; failed: number; submitted: number; results: { index: number; ok: boolean; id?: number; title: string; error?: string; status?: number; warnings?: string[] }[] }

let seq = 0
const blank = (): Card => ({ key: ++seq, title: '', cond: '', then: '', exc: '', ex: '', more: false, allow: false, srv: '' })
const isBlank = (c: Card) => !c.title.trim() && !c.cond.trim() && !c.then.trim() && !c.exc.trim() && !c.ex.trim()
const fromParsed = (p: Parsed): Card => ({ ...blank(), title: p.title || '', cond: p.if_text || '', then: p.then_text || '', exc: p.exception || '', ex: p.example || '', more: !!(p.exception || p.example) })
/** Tên tự đặt từ Nếu / Thì, tối đa 60 ký tự (cùng cách với máy chủ) */
const autoTitle = (cond: string, then: string) => {
  const t = `Nếu ${cond.replace(/\s+/g, ' ').trim().replace(/[.,;:\s]+$/, '')}${then.trim() ? `, ${then.replace(/\s+/g, ' ').trim()}` : ''}`
  if (t.length <= 60) return t
  const cut = t.slice(0, 59); const sp = cut.lastIndexOf(' ')
  return `${(sp > 30 ? cut.slice(0, sp) : cut).replace(/[.,;:\s]+$/, '')}…`
}

export default function RuleFlow({ onClose }: { onClose: () => void; back?: () => void }) {
  const pub = usePublishUi()
  const nav = useNavigate()
  const [cards, setCards] = useState<Card[]>(() => [blank()])
  const [place, setPlace] = useState<Placement>(AUTO_PLACE)
  const [sug, setSug] = useState<SuggestedPlace | null>(null)
  const [text, setText] = useState('')
  const [reading, setReading] = useState(false)
  const [note, setNote] = useState('')
  const [driveOpen, setDriveOpen] = useState(false) // lấy tệp quy tắc từ link Google Drive
  const [tried, setTried] = useState(false)
  const [placeBad, setPlaceBad] = useState(false)
  const [busy, setBusy] = useState<'' | 'draft' | 'send'>('')
  const [done, setDone] = useState<{ sent: boolean; ids: number[]; n: number } | null>(null)
  const [summary, setSummary] = useState('')
  const seqRef = useRef(0)
  const last = useRef('')

  const valid = cards.filter((c) => c.cond.trim() && c.then.trim())
  const n = valid.length
  const up = (key: number, p: Partial<Card>) => setCards((cs) => cs.map((c) => (c.key === key ? { ...c, ...p, srv: '' } : c)))

  // Gợi ý chỗ xếp khi đã có nội dung (quy tắc trước, không AI)
  const joined = cards.map((c) => `${c.cond} ${c.then}`.trim()).filter(Boolean).join('\n').slice(0, 20000)
  useEffect(() => {
    if (!place.auto || joined.trim().length < 6) return
    const my = ++seqRef.current
    const first = cards.find((c) => c.cond.trim())
    const t = setTimeout(() => {
      post<{ suggested_placement: SuggestedPlace | null }>('/nghiep-vu/suggest', { title: first ? autoTitle(first.cond, first.then) : undefined, text: joined })
        .then((r) => { if (my === seqRef.current) { setSug(r.suggested_placement); setPlaceBad(false) } }).catch(() => { /* không có gợi ý thì chọn tay */ })
    }, 700)
    return () => clearTimeout(t)
  }, [joined, place.auto]) // eslint-disable-line react-hooks/exhaustive-deps

  function apply(list: Parsed[], from: string) {
    const add = list.map(fromParsed)
    setCards((cs) => { const keep = cs.filter((c) => !isBlank(c)); const all = [...keep, ...add]; return all.length ? all : [blank()] })
    setNote(`Đã tách ${list.length} quy tắc${from ? ` từ ${from}` : ''}. Kiểm tra lại từng thẻ.`)
    setTried(false)
    window.setTimeout(() => document.getElementById('rf-cards')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120)
  }
  async function readText(raw = text) {
    const t = raw.trim()
    if (t.length < 4 || reading || t === last.current) return
    last.current = t; setReading(true); setNote('')
    try {
      const r = await post<{ rules: Parsed[] }>('/nghiep-vu/rules/import/parse', { text: t })
      apply(r.rules, ''); setText('')
    } catch (e) { setNote(e instanceof ApiError ? e.full : 'Chưa đọc được. Hãy thử lại.'); last.current = '' } finally { setReading(false) }
  }
  async function pickFile() {
    if (reading) return
    try {
      const [file] = await pickLocalFiles(false)
      if (file) await readFile(file)
    } catch (e) { setNote(e instanceof ApiError ? e.full : 'Chưa đọc được tệp này.') }
  }
  async function readFile(file: LocalFile) {
    if (reading) return
    try {
      setReading(true); setNote('')
      const r = await postFiles<{ rules: Parsed[] }>('/nghiep-vu/rules/import/parse', [file], {}, 1)
      apply(r.rules, 'tệp')
    } catch (e) { setNote(e instanceof ApiError ? e.full : 'Chưa đọc được tệp này.') } finally { setReading(false) }
  }
  async function getTemplate(format: 'xlsx' | 'csv' | 'docx') {
    try {
      const r = await download('/nghiep-vu/rules/template', { format }, `mau-quy-tac.${format}`, [{ name: format === 'docx' ? 'Word' : format === 'csv' ? 'CSV' : 'Excel', extensions: [format] }])
      if (!r.canceled) toast.ok('Đã lưu tệp mẫu')
    } catch (e) { toast.error(e) }
  }

  const jump = (id: string) => window.setTimeout(() => { const el = document.getElementById(id); el?.scrollIntoView({ behavior: 'smooth', block: 'center' }); (el as HTMLElement | null)?.focus({ preventScroll: true }) }, 60)

  async function save(submit: boolean) {
    if (busy) return
    setTried(true)
    const filled = cards.filter((c) => !isBlank(c))
    if (!filled.length) { toast.warn('Hãy ghi ít nhất một quy tắc (Nếu và Thì).'); jump(`rf-${cards[0].key}-if`); return }
    const badCard = filled.find((c) => !c.cond.trim() || !c.then.trim())
    if (badCard) { jump(`rf-${badCard.key}-${!badCard.cond.trim() ? 'if' : 'then'}`); return }
    setBusy(submit ? 'send' : 'draft'); setSummary('')
    try {
      let spot = sug
      if (place.auto && !(spot && spot.space)) { // chưa có gợi ý: hỏi ngay một lần
        try { spot = (await post<{ suggested_placement: SuggestedPlace | null }>('/nghiep-vu/suggest', { text: joined })).suggested_placement; setSug(spot) } catch { /* xử lý bên dưới */ }
      }
      if (place.auto ? !(spot && spot.space) : !place.spaceId) { setPlaceBad(true); jump('rl-biz'); return }
      const r = await post<BulkResult>('/nghiep-vu/rules/bulk', {
        submit, ...(submit ? pub.extra : {}),
        rules: filled.map((c) => ({ title: c.title.trim() || undefined, if_text: c.cond.trim(), then_text: c.then.trim(), exception: c.exc.trim() || undefined, example: c.ex.trim() || undefined, ...(c.allow ? { allow_duplicate: true } : {}) })),
        ...placeFields(place, spot),
      })
      window.dispatchEvent(new Event(DRIVE_CHANGED))
      const bad = new Map(r.results.filter((x) => !x.ok).map((x) => [x.index, x]))
      const ids = r.results.filter((x) => x.ok && x.id).map((x) => x.id as number)
      const warn = r.results.find((x) => x.ok && x.warnings?.some((w) => /chưa gửi duyệt/.test(w)))
      if (warn) toast.warn(warn.warnings!.find((w) => /chưa gửi duyệt/.test(w)) || '')
      if (!bad.size) { setDone({ sent: submit && r.submitted === r.created, ids, n: r.created }); return }
      // Giữ lại các thẻ lỗi để sửa và lưu lại
      const keep = filled.filter((_, i) => bad.has(i)).map((c) => ({ ...c, srv: bad.get(filled.indexOf(c))?.error || 'Chưa lưu được' }))
      setCards(keep)
      setSummary(`Đã lưu ${r.created}/${filled.length} quy tắc. ${keep.length} quy tắc chưa lưu được, xem lý do ở từng thẻ.`)
      setTried(true)
    } catch (e) { setSummary(e instanceof ApiError ? e.full : 'Chưa lưu được. Hãy thử lại.') } finally { setBusy('') }
  }

  const foot = done
    ? <span className="rf-foot"><button className="btn outline" onClick={() => { setDone(null); setCards([blank()]); setTried(false); setNote('') }}>Thêm tiếp</button><button className="btn" onClick={() => { onClose(); nav(done.ids.length === 1 ? `/items/${done.ids[0]}` : '/kho-tri-thuc?kho=all&xem=ds') }}>Xem quy tắc</button></span>
    : <span className="rf-foot">
      <button className="btn outline" disabled={!!busy} onClick={() => void save(false)}>{busy === 'draft' ? <Loader2 size={16} className="animate-spin" aria-hidden /> : null}Lưu nháp{n > 0 ? ` (${n})` : ''}</button>
      {pub.tick}
      <button className="btn" disabled={!!busy} onClick={() => void save(true)}>{busy === 'send' ? <Loader2 size={16} className="animate-spin" aria-hidden /> : null}{pub.label}{n > 0 ? ` (${n})` : ''}</button>
    </span>

  return (
    <Modal title="Thêm quy tắc" size="lg" className="wiz rf" closable={!busy} onClose={onClose} footer={foot}>
      {done
        ? <div className="wiz-done"><CheckCircle2 aria-hidden />{done.sent ? (pub.admin ? `Đã đăng ${done.n} quy tắc` : `Đã gửi ${done.n} quy tắc`) : `Đã lưu nháp ${done.n} quy tắc`}</div>
        : <div className="rf-body">
          <Field label="Nghiệp vụ">
            <BusinessPicker id="rl-biz" value={place} onChange={(p) => { setPlace(p); setPlaceBad(false) }} suggestion={sug} waiting={false} autoLabel="Để AI xếp" invalid={placeBad} />
          </Field>
          {placeBad && <div className="rf-err" role="alert">Chưa xếp được tự động. Hãy chọn nghiệp vụ.</div>}

          <section className="rf-fast" aria-label="Điền nhanh">
            <b className="rf-fast-t">Điền nhanh</b>
            <textarea className="input rf-paste" rows={3} value={text} maxLength={50000} aria-label="Dán nhiều quy tắc"
              placeholder="Dán nhiều quy tắc, mỗi dòng một quy tắc"
              onChange={(e) => setText(e.target.value)} onBlur={() => void readText()} onPaste={() => window.setTimeout(() => void readText((document.getElementById('rf-paste') as HTMLTextAreaElement | null)?.value || ''), 80)} id="rf-paste" />
            <div className="rf-fast-act">
              {text.trim().length >= 4 && <button type="button" className="btn" disabled={reading} onClick={() => void readText()}>{reading ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Wand2 size={16} aria-hidden />}Tách thành thẻ</button>}
              <button type="button" className="btn outline" disabled={reading} onClick={() => void pickFile()}>{reading && !text.trim() ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Upload size={16} aria-hidden />}Chọn tệp</button>
              <DriveLinkButton onClick={() => setDriveOpen(true)} disabled={reading} />
            </div>
            {driveOpen && <DriveLinkModal exts="xlsx,csv,tsv,docx,txt,md" formats="Excel, CSV, Word, TXT, MD" onFile={(f) => void readFile(f)} onClose={() => setDriveOpen(false)} />}
            {note && <div className="rf-note" role="status">{note}</div>}
            <div className="rf-tpl">Mẫu:
              <button type="button" onClick={() => void getTemplate('xlsx')}>Excel</button>·
              <button type="button" onClick={() => void getTemplate('csv')}>CSV</button>·
              <button type="button" onClick={() => void getTemplate('docx')}>Word</button></div>
          </section>

          {summary && <div className="wiz-err" role="alert">{summary}</div>}

          <div className="rf-cards" id="rf-cards">
            {cards.map((c, i) => {
              const showIf = tried && !isBlank(c) && !c.cond.trim()
              const showThen = tried && !isBlank(c) && !c.then.trim()
              return (
                <section key={c.key} className={clsx('rf-card', (showIf || showThen || c.srv) && 'bad')} aria-label={`Quy tắc ${i + 1}`}>
                  <div className="rf-card-head">
                    <span className="rf-badge">Quy tắc {i + 1}</span>
                    <button type="button" className="rf-del" aria-label={`Xóa quy tắc ${i + 1}`} onClick={() => setCards((cs) => (cs.length > 1 ? cs.filter((x) => x.key !== c.key) : [blank()]))}><Trash2 size={18} aria-hidden /></button>
                  </div>
                  <div className="rf-pair">
                    <Field label="Nếu *">
                      <textarea id={`rf-${c.key}-if`} className={clsx('input', showIf && 'rf-miss')} rows={2} value={c.cond} maxLength={2000} placeholder="Đơn hàng từ 500.000 đồng trở lên" aria-label={`Nếu (quy tắc ${i + 1})`} aria-invalid={showIf} onChange={(e) => up(c.key, { cond: e.target.value })} />
                      {showIf && <span className="rf-fe" role="alert">Điền điều kiện Nếu</span>}
                    </Field>
                    <span className="rf-arrow" aria-hidden>→</span>
                    <Field label="Thì *">
                      <textarea id={`rf-${c.key}-then`} className={clsx('input', showThen && 'rf-miss')} rows={2} value={c.then} maxLength={2000} placeholder="Miễn phí giao hàng" aria-label={`Thì (quy tắc ${i + 1})`} aria-invalid={showThen} onChange={(e) => up(c.key, { then: e.target.value })} />
                      {showThen && <span className="rf-fe" role="alert">Điền kết quả Thì</span>}
                    </Field>
                  </div>
                  <Field label="Tên (không bắt buộc)">
                    <input className="input" value={c.title} maxLength={255} placeholder={c.cond.trim() && c.then.trim() ? autoTitle(c.cond, c.then) : 'Để trống: tự đặt từ Nếu và Thì'} aria-label={`Tên (quy tắc ${i + 1})`} onChange={(e) => up(c.key, { title: e.target.value })} />
                  </Field>
                  {c.more
                    ? <div className="rf-more-body">
                      <Field label="Ngoại lệ"><textarea className="input" rows={2} value={c.exc} maxLength={2000} placeholder="Không áp cùng mã giảm 20%" onChange={(e) => up(c.key, { exc: e.target.value })} /></Field>
                      <Field label="Ví dụ"><textarea className="input" rows={2} value={c.ex} maxLength={2000} placeholder="Đơn 620.000 đồng: miễn phí giao" onChange={(e) => up(c.key, { ex: e.target.value })} /></Field>
                    </div>
                    : <button type="button" className="rf-more" onClick={() => up(c.key, { more: true })}>+ Ngoại lệ, ví dụ</button>}
                  {c.srv && <div className="rf-fe rf-srv" role="alert">{c.srv}{/trùng|gần giống/i.test(c.srv) && !c.allow && <> <button type="button" className="rf-more" onClick={() => setCards((cs) => cs.map((x) => (x.key === c.key ? { ...x, allow: true, srv: '' } : x)))}>Vẫn lưu</button></>}</div>}
                </section>)
            })}
            <button type="button" className="rf-add" onClick={() => { const b = blank(); setCards((cs) => [...cs, b]); jump(`rf-${b.key}-if`) }}><Plus size={18} aria-hidden />Thêm quy tắc</button>
          </div>
        </div>}
    </Modal>)
}
