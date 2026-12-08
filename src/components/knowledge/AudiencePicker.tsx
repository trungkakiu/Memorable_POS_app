import { useMemo, useState } from 'react'
import clsx from 'clsx'
import { Check, Lock } from 'lucide-react'
import { put, useGet } from '../../lib/api'
import type { Space } from '../../lib/types'
import { Field, Modal, SearchBox } from '../ui'
import { ErrorBox, Loading, useBusy } from '../shared'

// "Ai được xem" của lĩnh vực: cấp tối thiểu + phòng ban / chức danh. Tài liệu và module của lĩnh vực chỉ hiện với người khớp (kể cả khi hỏi trợ lý).
// Danh mục phòng ban, chức danh lấy từ hồ sơ nhân sự (máy chủ: GET /spaces/audience-options). Để trống = mọi người xem như cũ.

export interface AudienceValue { min_level: string | null; audience_departments: string[]; audience_positions: string[]; audience_blocks: string[] }
interface Options { levels: { key: string; label: string }[]; blocks?: { key: string; label: string }[]; departments: { name: string; people: number }[]; positions: { name: string; people: number }[] }

export const audienceOf = (s?: Pick<Space, 'min_level' | 'audience_departments' | 'audience_positions' | 'audience_blocks'> | null): AudienceValue => ({
  min_level: s?.min_level || null, audience_departments: s?.audience_departments || [], audience_positions: s?.audience_positions || [], audience_blocks: s?.audience_blocks || [],
})
export const isLimited = (v: AudienceValue) => Boolean(v.min_level) || v.audience_departments.length > 0 || v.audience_positions.length > 0 || v.audience_blocks.length > 0
export const audienceBody = (v: AudienceValue) => ({ min_level: v.min_level, audience_departments: v.audience_departments, audience_positions: v.audience_positions, audience_blocks: v.audience_blocks })

const norm = (s: string) => s.normalize('NFC').toLowerCase().trim()

function Chips({ label, hint, options, picked, onToggle, unit }: { label: string; hint: string; options: { name: string; people: number }[]; picked: string[]; onToggle: (name: string) => void; unit: string }) {
  const [q, setQ] = useState('')
  // giữ cả mục đã chọn nhưng không còn trong danh mục (người rời đi), để quản trị thấy và bỏ được
  const all = useMemo(() => {
    const have = new Set(options.map((o) => norm(o.name)))
    return [...options, ...picked.filter((p) => !have.has(norm(p))).map((name) => ({ name, people: 0 }))]
  }, [options, picked])
  const shown = q.trim() ? all.filter((o) => norm(o.name).includes(norm(q))) : all
  const on = (name: string) => picked.some((p) => norm(p) === norm(name))
  return (
    <Field label={label} hint={hint}>
      <div className="flex flex-col gap-2">
        {all.length > 8 && <SearchBox value={q} onChange={setQ} placeholder={`Tìm ${unit}…`} />}
        {all.length === 0 ? <div className="text-sm text-muted">Chưa có {unit} nào trong hồ sơ nhân sự.</div> : (
          <div className="flex flex-wrap gap-2 max-h-56 overflow-y-auto" role="group" aria-label={label}>
            {shown.map((o) => (
              <button key={o.name} type="button" aria-pressed={on(o.name)} onClick={() => onToggle(o.name)}
                className={clsx('min-h-[44px] px-3 rounded-lg border text-sm text-left inline-flex items-center gap-1.5 max-w-full', on(o.name) ? 'border-brand-400 bg-brand-50 text-brand-fg-strong font-bold' : 'border-line bg-card hover:bg-brand-50')}>
                {on(o.name) && <Check size={14} className="shrink-0" />}<span className="truncate">{o.name}</span>{o.people > 0 && <span className="text-xs text-muted shrink-0">{o.people}</span>}
              </button>))}
            {shown.length === 0 && <div className="text-sm text-muted">Không có {unit} nào khớp</div>}
          </div>)}
      </div>
    </Field>)
}

export function AudiencePicker({ value, onChange, hidePositions = false }: { value: AudienceValue; onChange: (v: AudienceValue) => void; hidePositions?: boolean }) {
  const { data, loading, error, reload } = useGet<Options>('/spaces/audience-options')
  const toggle = (key: 'audience_departments' | 'audience_positions', name: string) => {
    const cur = value[key]
    onChange({ ...value, [key]: cur.some((p) => norm(p) === norm(name)) ? cur.filter((p) => norm(p) !== norm(name)) : [...cur, name] })
  }
  return (
    <div className="grid gap-4">
      <Field label="Cấp tối thiểu" hint="Từ cấp này trở lên mới xem được. Cấp bậc lấy từ chức danh trong hồ sơ nhân sự.">
        <select className="select" value={value.min_level || ''} onChange={(e) => onChange({ ...value, min_level: e.target.value || null })}>
          <option value="">Mọi cấp</option>
          {(data?.levels || [{ key: 'nhan_vien', label: 'Nhân viên' }, { key: 'chuyen_vien', label: 'Chuyên viên' }, { key: 'quan_ly', label: 'Quản lý' }, { key: 'lanh_dao', label: 'Lãnh đạo' }]).map((l) => <option key={l.key} value={l.key}>{l.label} trở lên</option>)}
        </select>
      </Field>
      <ErrorBox error={error} onRetry={reload} />{loading && !data && <Loading />}
      {data && <>
        <Field label="Khối làm việc" hint="Không chọn khối nào = cả hai khối đều xem được.">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Khối làm việc">
            {(data.blocks || [{ key: 'office', label: 'Văn phòng' }, { key: 'field', label: 'Sản xuất' }]).map((b) => {
              const on = value.audience_blocks.includes(b.key)
              return (
                <button key={b.key} type="button" aria-pressed={on} onClick={() => onChange({ ...value, audience_blocks: on ? value.audience_blocks.filter((x) => x !== b.key) : [...value.audience_blocks, b.key] })}
                  className={clsx('min-h-[44px] px-4 rounded-lg border text-sm inline-flex items-center gap-1.5', on ? 'border-brand-400 bg-brand-50 text-brand-fg-strong font-bold' : 'border-line bg-card hover:bg-brand-50')}>
                  {on && <Check size={14} />}Khối {b.label}
                </button>)
            })}
          </div>
        </Field>
        <Chips label="Phòng ban được xem" hint="Không chọn phòng nào = mọi phòng đều xem được." unit="phòng ban" options={data.departments} picked={value.audience_departments} onToggle={(n) => toggle('audience_departments', n)} />
        {!hidePositions && <details className="rounded-lg border border-line p-3" open={value.audience_positions.length > 0}>
          <summary className="cursor-pointer min-h-[44px] flex items-center font-bold text-sm">Thêm người theo chức danh{value.audience_positions.length > 0 ? ` (${value.audience_positions.length})` : ''}</summary>
          <div className="mt-2"><Chips label="Chức danh được xem" hint="Người đúng chức danh vẫn xem được dù khác phòng." unit="chức danh" options={data.positions} picked={value.audience_positions} onToggle={(n) => toggle('audience_positions', n)} /></div>
        </details>}
      </>}
      <p className="m-0 text-xs text-muted inline-flex gap-1.5"><Lock size={13} className="shrink-0 mt-0.5" />Người không khớp sẽ không thấy tài liệu và module ở đây, kể cả khi hỏi trợ lý. Người chưa có hồ sơ nhân sự chỉ thấy lĩnh vực không giới hạn. Quản trị viên và Giám đốc luôn thấy.</p>
    </div>)
}

/** Hộp sửa nhanh "Ai được xem" của một lĩnh vực (dùng ở trang Module kiến thức). */
export function AudienceDialog({ spaceId, onClose, onSaved }: { spaceId: number; onClose: () => void; onSaved: () => void }) {
  const sp = useGet<Space[]>('/spaces?all=1')
  const space = sp.data?.find((s) => s.id === spaceId) || null
  const [v, setV] = useState<AudienceValue | null>(null)
  const cur = v || audienceOf(space)
  const { busy, run } = useBusy()
  async function save() {
    const r = await run(() => put(`/spaces/${spaceId}`, audienceBody(cur)), 'Đã lưu ai được xem')
    if (r) { onSaved(); onClose() }
  }
  return (
    <Modal title={space ? `Ai được xem: ${space.name}` : 'Ai được xem'} size="md" onClose={onClose}
      footer={<><button className="btn outline" onClick={onClose}>Hủy</button><button className="btn" disabled={busy || !space} onClick={() => void save()}>Lưu</button></>}>
      {sp.loading && !space ? <Loading /> : !space ? <ErrorBox error={sp.error || 'Không tìm thấy lĩnh vực'} /> : <AudiencePicker value={cur} onChange={setV} />}
    </Modal>)
}
