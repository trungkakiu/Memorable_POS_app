// Kiểm tra tĩnh danh mục cài đặt (src/components/settings/registry.ts): không để mất khóa nào.
//   npm run settings:check            BACKEND_DIR mặc định là ../Memorable-drive-merge, không có thì ../Memorable
// Lỗi (thoát mã 1): khóa trùng; khóa trong danh sách gốc hoặc khóa máy chủ đọc mà chưa được xếp danh mục;
// khóa lạ không rơi vào mục Khác; mặc định lệch máy chủ. Cảnh báo: khóa đã khai báo nhưng không thấy máy chủ đọc.
const fs = require('node:fs'); const path = require('node:path')
const root = path.resolve(__dirname, '..')

// Cần Node tự nạp được tệp .ts (từ 22.18); registry.ts chỉ dùng cú pháp kiểu xóa được
const { SETTINGS, CATEGORIES, buildDefs } = require(path.join(root, 'src/components/settings/registry.ts'))

// Danh sách khóa của trang cũ (Admin.tsx trước khi tách): không được thiếu khóa nào
const ORIGINAL = `ai_enabled ai_data_policy_approved ai_monthly_budget_usd ai_daily_calls_per_user ai_agents_per_user ai_agent_turn_max_usd ai_conversation_retention_days
ai_feature_ask ai_feature_ask_general ai_feature_ask_hybrid ai_feature_suggest ai_feature_duplicates ai_feature_prompt_test ai_feature_vision ai_feature_vision_extract ai_feature_agent
ai_auto_ingest ai_ocr_double_check ai_rag_expansion ai_rag_rerank ai_source_policy_default ai_feature_ingest_ocr ai_feature_ingest_enrich ai_feature_conflict_scan ai_feature_embed ai_feature_embed_query
ai_feature_rag_expand ai_feature_rag_rerank ai_feature_compare ai_ask_rewrite ai_ask_effort ai_agent_final_pass ai_agent_final_effort ai_feature_file_chat ai_feature_web_search ai_web_scope_default
ai_feature_web_learn ai_web_auto_learn ai_web_learn_min_level ai_web_learned_days ai_web_hide_after_unhelpful ai_feature_transcribe ai_transcribe_double_check ai_transcribe_max_minutes ai_transcribe_language
ai_feature_smart_import ai_ask_file_double_check ai_feature_ask_file ai_feature_ask_file_read ai_memory_enabled ai_memory_max_per_user ai_memory_retention_days ai_auto_tag ai_auto_create_tags ai_rag_tag_expansion secret_allowlist`.split(/\s+/)

const errors = []; const warns = []
const keys = SETTINGS.map((s) => s.key); const have = new Set(keys)
const cats = new Set(CATEGORIES.map((c) => c.id))
keys.filter((k, i) => keys.indexOf(k) !== i).forEach((k) => errors.push(`Khóa khai báo trùng: ${k}`))
SETTINGS.forEach((s) => {
  if (!cats.has(s.cat)) errors.push(`Khóa ${s.key} ở danh mục không tồn tại: ${s.cat}`)
  if (s.cat === 'khac') errors.push(`Khóa đã khai báo không nên nằm ở Khác: ${s.key}`)
  if (!s.title || !s.help) errors.push(`Khóa ${s.key} thiếu tên hoặc mô tả`)
  if (s.title.includes(s.key)) errors.push(`Khóa ${s.key} dùng tên kỹ thuật làm nhãn`)
  if (s.def === undefined) errors.push(`Khóa ${s.key} thiếu giá trị mặc định`)
  if (!s.managed) { if (!s.short) errors.push(`Khóa ${s.key} thiếu mô tả ngắn (SHORT)`); else if (s.short.split(/s+/).length > 12) errors.push(`Mô tả ngắn quá dài (>12 từ): ${s.key}`) }
})
ORIGINAL.filter((k) => !have.has(k)).forEach((k) => errors.push(`Mất khóa của trang cũ: ${k}`))

// Khóa lạ phải vào mục Khác, khóa bí mật phải bị ẩn
const probe = buildDefs([{ key_name: 'khoa_moi_chua_khai_bao', value: 'x', description: null }, { key_name: 'dich_vu_api_key', value: 'bi-mat', description: null }], ['tinh_nang_moi'])
for (const [k, secret] of [['khoa_moi_chua_khai_bao', false], ['dich_vu_api_key', true], ['ai_feature_tinh_nang_moi', false]]) {
  const d = probe.find((x) => x.key === k)
  if (!d || d.cat !== 'khac') errors.push(`Khóa lạ ${k} không rơi vào mục Khác`)
  else if (Boolean(d.secret) !== secret) errors.push(`Khóa ${k}: cờ bí mật sai`)
}

// Đối chiếu với mã máy chủ
const candidates = [process.env.BACKEND_DIR, '../Memorable-drive-merge', '../Memorable'].filter(Boolean).map((d) => path.resolve(root, d, 'src'))
const backend = candidates.find((d) => fs.existsSync(d))
if (!backend) warns.push('Không thấy mã máy chủ, bỏ qua bước đối chiếu (đặt BACKEND_DIR).')
else {
  const read = new Set(); const defaults = new Map()
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).forEach((e) => {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) { if (e.name !== 'docs') walk(p); return }
    if (!e.name.endsWith('.js')) return
    const t = fs.readFileSync(p, 'utf8')
    for (const m of t.matchAll(/\b(?:getSetting|getJsonSetting|truthy|num)\(\s*'([a-z0-9_.]+)'(?:\s*,\s*('[^']*'|\d+))?/g)) { read.add(m[1]); if (m[2]) defaults.set(m[1], m[2].replace(/'/g, '')) }
    for (const m of t.matchAll(/\bfeature(?:\s*:\s*|\s*=\s*)'([a-z_]+)'/g)) read.add(`ai_feature_${m[1]}`)
    for (const m of t.matchAll(/const FEATURE = '([a-z_]+)'/g)) read.add(`ai_feature_${m[1]}`)
    for (const m of t.matchAll(/const FEATURES = \[([\s\S]*?)\]/g)) for (const f of m[1].matchAll(/'([a-z_]+)'/g)) read.add(`ai_feature_${f[1]}`)
    for (const m of t.matchAll(/assertAllowed\(user, '([a-z_]+)'/g)) read.add(`ai_feature_${m[1]}`)
  })
  walk(backend)
  ;[...read].sort().filter((k) => !have.has(k)).forEach((k) => errors.push(`Máy chủ đọc khóa chưa xếp danh mục: ${k}`))
  SETTINGS.filter((s) => !read.has(s.key)).forEach((s) => warns.push(`Không thấy máy chủ đọc khóa: ${s.key}`))
  SETTINGS.forEach((s) => { if (defaults.has(s.key) && defaults.get(s.key) !== s.def) errors.push(`Mặc định lệch máy chủ: ${s.key} (ở đây ${s.def}, máy chủ ${defaults.get(s.key)})`) })
  console.log(`Đối chiếu với ${backend}: máy chủ đọc ${read.size} khóa.`)
}

const count = {}; SETTINGS.forEach((s) => { count[s.cat] = (count[s.cat] || 0) + 1 })
CATEGORIES.forEach((c) => console.log(`  ${c.label}: ${count[c.id] || 0}`))
console.log(`Tổng số khóa đã khai báo: ${SETTINGS.length}`)
warns.forEach((w) => console.log(`Cảnh báo: ${w}`))
if (errors.length) { errors.forEach((e) => console.error(`LỖI: ${e}`)); process.exit(1) }
console.log('Không thiếu khóa nào.')
