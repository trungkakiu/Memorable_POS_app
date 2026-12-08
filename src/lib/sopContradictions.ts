// @ts-nocheck
// Quy trình chuẩn (SOP): phát hiện CHỖ TỰ MÂU THUẪN về thông số (thời gian, nhiệt độ, độ ẩm, khối lượng, thể tích, tỉ lệ).
// Hàm thuần, bằng luật, KHÔNG gọi AI, không chặn duyệt: chỉ chỉ ra bước nào ghi hai giá trị không khớp nhau.
// BẢN SAO GIỐNG HỆT của Memorable-drive-merge/src/services/sop/contradictions.js (tests/sop.contradictions.test.js kiểm hai bản cho cùng kết quả): sửa một nơi phải sửa cả hai.
//
// Cách làm: mỗi bước gom các "dữ kiện" (số + đơn vị) từ tên bước, cách làm, bảng thông số, thời lượng, câu hỏi kiểm tra, cảnh báo;
// đổi về cùng đơn vị (phút, °C, %, g, ml); chỉ so hai dữ kiện cùng loại, cùng bước, cùng "đối tượng" (cùng việc đang nói tới)
// và không phải mốc phụ ("sau 2 giờ", "sấy thêm 30 phút", "mỗi khay"). Khác nhau hoặc hai khoảng không giao nhau thì gắn cờ.
// Thêm so với các phần chung (mục đích, phạm vi, tiêu chí hoàn thành, an toàn, tóm tắt, tiêu đề): chỉ so khi cùng đối tượng.

const arr = (v) => (Array.isArray(v) ? v : []);
const text = (v) => (typeof v === 'string' ? v : v === undefined || v === null ? '' : String(v));

// Bỏ dấu từng ký tự (giữ nguyên độ dài chuỗi để vị trí khớp với bản gốc)
const foldChar = (c) => {
  const f = c.normalize('NFD').replace(/[̀-ͯ]/g, '');
  if (c === 'đ' || c === 'Đ') return 'd';
  return f.length === 1 ? f.toLowerCase() : c.toLowerCase();
};
const foldKeep = (s) => Array.from(String(s || '')).map(foldChar).join('');
const fold = (s) => foldKeep(s);

const KIND_LABEL = { time: 'Thời gian', temp: 'Nhiệt độ', humidity: 'Độ ẩm', percent: 'Tỉ lệ phần trăm', mass: 'Khối lượng', volume: 'Thể tích', ratio: 'Tỉ lệ pha' };
const WHERE = {
  title: 'tên bước', how: 'phần cách làm', param: 'bảng thông số', minutes: 'thời lượng của bước', check: 'câu hỏi kiểm tra', warning: 'phần cảnh báo',
  purpose: 'mục đích', scope: 'phạm vi', completion: 'tiêu chí hoàn thành', safety: 'lưu ý an toàn', summary: 'tóm tắt', doc_title: 'tiêu đề quy trình', branch: 'nhánh xử lý',
};
const GLOBAL_SRC = new Set(['purpose', 'scope', 'completion', 'safety', 'summary', 'doc_title']);

// Từ không mang nghĩa "đối tượng" (đã bỏ dấu)
const STOP = new Set(('va o trong vao cho thi la duoc phai khi de cua voi den toi tu bang do dat nhu cac mot hai ba nhung nay no se da dang tai ra len xuong ' +
  'khoang ap dung hoac neu thay moi can buoc luc cung rat qua toi da toi thieu it nhat khong duoi tren lon nho hon theo co ma cua').split(/\s+/));
// Từ báo mốc phụ: không phải thời lượng / lượng chính của bước
const QUAL = new Set(['sau', 'them', 'lai', 'cach', 'dao', 'truoc', 'moi', 'tong', 'nua']);
// Từ chỉ loại đại lượng (không tính là "đối tượng")
const KINDWORDS = new Set(['am', 'nhiet', 'khoi', 'luong', 'gian', 'thoi', 'ti', 'le', 'phan', 'tram', 'tich', 'the', 'do']);

// Số chênh lệch so với bản/mức khác ("hạ 5 °C so với bản trước"), không phải giá trị của bước
const DELTA_RE = /(?:^|[^a-z])(?:ha|giam|tang|bot|chenh|lech|cao\s+hon|thap\s+hon|sai\s+so|dung\s+sai)(?:[^a-z]|$)/;
const NUM = '\\d+(?:[.,]\\d+)?';
const UNIT = '(?:gio|tieng|phut|giay|ngay|°\\s*c|do\\s*c|oc|kg|kilogam|gam|gram|mg|ml|lit|%|h|g|l)';
const SEP = '(?:-|–|—|~|den|toi)';
const RANGE_RE = new RegExp(`(${NUM})\\s*(?:${UNIT}\\s*)?${SEP}\\s*(${NUM})\\s*(${UNIT})(?![a-z0-9])`, 'g');
const SINGLE_RE = new RegExp(`(${NUM})\\s*(?:(?:±|\\+/-)\\s*(${NUM})\\s*)?(${UNIT})(?![a-z0-9])`, 'g');
const RATIO_RE = /ti\s*le[^0-9]{0,20}(\d+)\s*:\s*(\d+)/g;

const num = (s) => {
  const t = String(s);
  if (/^\d{1,3}(\.\d{3})+$/.test(t)) return Number(t.replace(/\./g, ''));
  return Number(t.replace(',', '.'));
};

// Đơn vị đã bỏ dấu -> { kind, factor về đơn vị chuẩn: phút, °C, %, gam, ml }
const unitInfo = (u) => {
  const x = u.replace(/\s+/g, '');
  if (x === 'gio' || x === 'tieng' || x === 'h') return { kind: 'time', f: 60, unit: 'giờ' };
  if (x === 'phut') return { kind: 'time', f: 1, unit: 'phút' };
  if (x === 'giay') return { kind: 'time', f: 1 / 60, unit: 'giây' };
  if (x === 'ngay') return { kind: 'time', f: 1440, unit: 'ngày' };
  if (x === '°c' || x === 'doc' || x === 'oc') return { kind: 'temp', f: 1, unit: '°C' };
  if (x === '%') return { kind: 'percent', f: 1, unit: '%' };
  if (x === 'kg' || x === 'kilogam') return { kind: 'mass', f: 1000, unit: 'kg' };
  if (x === 'g' || x === 'gam' || x === 'gram') return { kind: 'mass', f: 1, unit: 'g' };
  if (x === 'mg') return { kind: 'mass', f: 0.001, unit: 'mg' };
  if (x === 'l' || x === 'lit') return { kind: 'volume', f: 1000, unit: 'lít' };
  if (x === 'ml') return { kind: 'volume', f: 1, unit: 'ml' };
  return null;
};

const tokensOf = (folded) => folded.split(/[^a-z0-9%]+/).filter((t) => t && !/^\d/.test(t) && t.length > 1 && !STOP.has(t));
const BREAK_RE = /[.;\n!?,:()]|\b(?:va|roi|thi|nhung|sau do)\b/g;

// Đoạn chữ ngay trước vị trí `pos` trong cùng mệnh đề -> tối đa 4 từ có nghĩa gần số nhất
const windowOf = (ft, pos) => {
  const before = ft.slice(0, pos);
  let cut = 0;
  let m;
  BREAK_RE.lastIndex = 0;
  while ((m = BREAK_RE.exec(before)) !== null) cut = m.index + m[0].length;
  const clause = before.slice(cut);
  const toks = tokensOf(clause);
  return { toks: toks.slice(-4), raw: clause };
};

// "≤", "không quá", "tối đa" -> trần; "≥", "tối thiểu", "ít nhất" -> sàn
const boundOf = (clauseRaw) => {
  const c = clauseRaw.replace(/\s+/g, ' ').trimEnd();
  if (/(?:khong\s+duoi|toi\s+thieu|it\s+nhat|lon\s+hon|>=|≥|>)$/.test(c) || /(?:^|\s)tren$/.test(c)) return 'min';
  if (/(?:khong\s+qua|khong\s+vuot\s+qua|toi\s+da|nho\s+hon|<=|≤|<)$/.test(c) || /(?:^|\s)duoi$/.test(c)) return 'max';
  return null;
};

/**
 * Bóc các dữ kiện số + đơn vị trong một đoạn chữ.
 * @returns {{kind:string, lo:number, hi:number, dir:string, raw:string, toks:string[], qual:string[]}[]}
 */
function extractFacts(orig) {
  const out = [];
  const o = text(orig);
  if (!o.trim()) return out;
  const ft = foldKeep(o);
  const mask = Array.from(ft);
  const blank = (a, b) => { for (let i = a; i < b; i += 1) mask[i] = ' '; };
  const push = (kind, lo, hi, dir, index, end, fcQual) => {
    const w = windowOf(ft, index);
    out.push({ kind, lo, hi, dir, raw: o.slice(index, end).trim(), toks: w.toks.filter((t) => !QUAL.has(t)), qual: [...new Set([...w.toks.filter((t) => QUAL.has(t)), ...(fcQual || []), ...(DELTA_RE.test(w.raw) ? ['delta'] : [])])].sort(), clause: w.raw });
  };
  const withCtx = (kind, u) => {
    // % mà đang nói về độ ẩm
    return kind === 'percent' && /(?:^|[^a-z])am(?:[^a-z]|$)/.test(u) ? 'humidity' : kind;
  };
  // 1) khoảng "60–70°C", "từ 60 đến 70 độ C", "1-2 giờ"
  RANGE_RE.lastIndex = 0;
  let m;
  while ((m = RANGE_RE.exec(ft)) !== null) {
    const info = unitInfo(m[3]);
    if (!info) continue;
    const a = num(m[1]) * info.f;
    const b = num(m[2]) * info.f;
    const w = windowOf(ft, m.index);
    push(withCtx(info.kind, w.raw), Math.min(a, b), Math.max(a, b), 'range', m.index, m.index + m[0].length);
    blank(m.index, m.index + m[0].length);
  }
  // 2) số đơn
  const masked = mask.join('');
  SINGLE_RE.lastIndex = 0;
  while ((m = SINGLE_RE.exec(masked)) !== null) {
    const info = unitInfo(m[3]);
    if (!info) continue;
    const v = num(m[1]) * info.f;
    const tol = m[2] ? num(m[2]) * info.f : 0;
    const w = windowOf(ft, m.index);
    const b = boundOf(w.raw);
    if (b === 'max') push(withCtx(info.kind, w.raw), -Infinity, v, 'max', m.index, m.index + m[0].length);
    else if (b === 'min') push(withCtx(info.kind, w.raw), v, Infinity, 'min', m.index, m.index + m[0].length);
    else push(withCtx(info.kind, w.raw), v - tol, v + tol, 'point', m.index, m.index + m[0].length);
  }
  // 3) tỉ lệ pha "tỉ lệ 1:3"
  RATIO_RE.lastIndex = 0;
  while ((m = RATIO_RE.exec(ft)) !== null) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    if (b > 0) push('ratio', a / b, a / b, 'point', m.index, m.index + m[0].length);
  }
  return out;
}

// Tên thông số -> loại đại lượng (thông số "chung" của bước)
const kindOfParamName = (name) => {
  const n = fold(name);
  if (/thoi\s*gian|thoi\s*luong/.test(n)) return 'time';
  if (/nhiet/.test(n)) return 'temp';
  if (/(^|\s)do\s*am|am\s*do|\bam\b/.test(n)) return 'humidity';
  if (/khoi\s*luong|trong\s*luong|can\s*nang/.test(n)) return 'mass';
  if (/the\s*tich|dung\s*tich|luong\s*nuoc/.test(n)) return 'volume';
  if (/ti\s*le/.test(n)) return 'ratio';
  return null;
};

const distinct = (toks) => toks.filter((t) => !KINDWORDS.has(t));

/** Dữ kiện của một bước (hoặc nhánh xử lý) */
function stepFacts(s, key, titleOfStep) {
  const facts = [];
  const add = (src, f, extra = {}) => facts.push({ ...f, src, step: key, stepTitle: titleOfStep, generic: false, ...extra });
  const title = text(s.title);
  const how = text(s.how);
  const stepText = fold(`${title} ${how}`);
  const humidInStep = /(?:^|[^a-z])am(?:[^a-z]|$)/.test(stepText);
  extractFacts(title).forEach((f) => add('title', f));
  extractFacts(how).forEach((f) => add('how', f));
  extractFacts(text(s.check && s.check.question)).forEach((f) => add('check', f));
  extractFacts(text(s.warning)).forEach((f) => add('warning', f));
  if (Number.isFinite(Number(s.minutes)) && Number(s.minutes) > 0) {
    const mn = Number(s.minutes);
    add('minutes', { kind: 'time', lo: mn, hi: mn, dir: 'point', raw: `${mn} phút`, toks: [], qual: [] }, { generic: true });
  }
  arr(s.params).forEach((p) => {
    if (!p) return;
    const target = text(p.target).trim();
    if (!target) return;
    const unit = text(p.unit).trim();
    const hasUnit = new RegExp(UNIT).test(fold(target));
    const expr = hasUnit || !unit ? target : `${target} ${unit}`;
    const pk = kindOfParamName(p.name);
    const tolM = text(p.tolerance).match(new RegExp(NUM));
    const parsed = extractFacts(expr);
    parsed.forEach((f) => {
      let kind = f.kind;
      let generic = false;
      if (pk) { generic = true; if (kind === 'percent' && pk === 'humidity') kind = 'humidity'; else if (pk !== kind && !(kind === 'percent' && pk === 'humidity')) generic = false; }
      if (kind === 'percent' && humidInStep && distinct(f.toks).length === 0) kind = 'humidity';
      let { lo, hi } = f;
      if (tolM && f.dir !== 'max' && f.dir !== 'min') {
        const info = unitInfo(fold(unit || '').replace(/\s+/g, '')) || { f: 1 };
        const t = num(tolM[0]) * info.f;
        lo -= t; hi += t;
      }
      add('param', { ...f, kind, lo, hi, raw: `${target}${unit && !hasUnit ? ` ${unit}` : ''}`.trim(), toks: fold(p.name).split(/[^a-z0-9]+/).filter((t) => t.length > 1 && !STOP.has(t)), qual: [] }, { generic, paramName: text(p.name) });
    });
  });
  // % không rõ đối tượng mà trong bước có nói tới độ ẩm -> coi là độ ẩm
  facts.forEach((f) => { if (f.kind === 'percent' && humidInStep && distinct(f.toks).length === 0 && f.src !== 'param') f.kind = 'humidity'; });
  return facts;
}

const EPS = 1e-6;
const near = (a, b) => Math.abs(a - b) <= EPS * Math.max(1, Math.abs(a), Math.abs(b));

/** Hai dữ kiện cùng loại có mâu thuẫn nhau không (khác nhau / khoảng không giao nhau / cùng chiều ngưỡng nhưng khác số) */
function clash(a, b) {
  const aB = a.dir === 'max' || a.dir === 'min';
  const bB = b.dir === 'max' || b.dir === 'min';
  if (aB && bB) {
    if (a.dir !== b.dir) return false; // "đạt khi ≤ 12" và "hơn 12 thì sấy thêm": hai phía của cùng ngưỡng, bình thường
    return a.dir === 'max' ? !near(a.hi, b.hi) : !near(a.lo, b.lo);
  }
  if (a.hi < b.lo && !near(a.hi, b.lo)) return true;
  if (b.hi < a.lo && !near(b.hi, a.lo)) return true;
  return false;
}

const QUAL_OK_FOR_GENERIC = { mass: ['moi'], volume: ['moi'] };
const sameQual = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

// Hai dữ kiện trong CÙNG bước có đáng so sánh không
function comparableInStep(a, b) {
  if (a.kind !== b.kind) return false;
  const gen = a.generic || b.generic;
  if (gen) {
    const other = a.generic ? b : a;
    const ok = QUAL_OK_FOR_GENERIC[a.kind] || [];
    if (other.generic && !a.generic) return false;
    return other.qual.every((q) => ok.includes(q));
  }
  if (!sameQual(a.qual, b.qual) || a.qual.length) return false; // mốc phụ ("sau 2 giờ", "thêm 30 phút") không so với lượng chính
  if (a.src === 'title' || b.src === 'title') return true;
  const da = distinct(a.toks);
  const db = distinct(b.toks);
  if (!da.length || !db.length) return true;
  return da.some((t) => db.includes(t));
}

// Dữ kiện ở phần chung (mục đích, tiêu chí hoàn thành...) so với dữ kiện của một bước
function comparableGlobal(g, f, stepTitleToks) {
  if (g.kind !== f.kind) return false;
  if (g.qual.length || f.qual.length) return false;
  const dg = distinct(g.toks);
  if (g.kind === 'time' && !dg.length) return false; // "trong 4 giờ" chung chung: không đủ để gán cho một bước
  if (!dg.length) return true;
  const df = new Set([...distinct(f.toks), ...((f.generic || f.src === 'param') ? stepTitleToks : [])]);
  return dg.some((t) => df.has(t));
}

const where = (f) => WHERE[f.src] || f.src;
const stepLabel = (key, title) => (typeof key === 'number' ? `Bước ${key}${title ? ` “${title}”` : ''}` : `Nhánh ${key}${title ? ` “${title}”` : ''}`);
const minutesText = (raw) => raw;

/**
 * Tìm chỗ tự mâu thuẫn trong quy trình.
 * @param {object} detail chi tiết quy trình (steps, branches, purpose, scope, completion, safety...)
 * @param {{title?:string, summary?:string}} [meta] tiêu đề và tóm tắt của tài liệu
 * @returns {{id:string, kind:string, label:string, step:(number|string|null), step_title:string, values:{value:string, where:string, step:(number|string|null)}[], message:string, hint:string}[]}
 */
function detectImpl(detail, meta) {
  const d = detail || {};
  const m = meta || {};
  const steps = arr(d.steps).filter(Boolean);
  const perStep = [];
  steps.forEach((s, i) => {
    const key = typeof s.no === 'number' && Number.isInteger(s.no) ? s.no : i + 1;
    perStep.push({ key, title: text(s.title).trim(), facts: stepFacts(s, i + 1, text(s.title).trim()), titleToks: distinct(tokensOf(fold(text(s.title)))) });
  });
  arr(d.branches).filter(Boolean).forEach((b) => {
    const key = text(b.key).trim();
    if (!key) return;
    perStep.push({ key, title: text(b.title).trim(), facts: stepFacts({ title: b.title, how: b.how }, key, text(b.title).trim()), titleToks: [] });
  });

  const globals = [];
  const gAdd = (src, v) => extractFacts(v).forEach((f) => globals.push({ ...f, src, step: null, generic: false }));
  gAdd('doc_title', m.title); gAdd('summary', m.summary);
  gAdd('purpose', d.purpose); gAdd('scope', d.scope); gAdd('completion', d.completion); gAdd('safety', d.safety);

  const found = new Map(); // `${key}|${kind}` -> { facts }
  const mark = (ps, kind, ...fs) => {
    const k = `${ps.key}|${kind}`;
    if (!found.has(k)) found.set(k, { ps, kind, facts: [] });
    found.get(k).facts.push(...fs);
  };

  const lastStep = perStep.filter((p) => typeof p.key === 'number').pop();
  perStep.forEach((ps) => {
    const fs = ps.facts;
    for (let i = 0; i < fs.length; i += 1) {
      for (let j = i + 1; j < fs.length; j += 1) {
        const a = fs[i];
        const b = fs[j];
        if (comparableInStep(a, b) && clash(a, b)) mark(ps, a.kind, a, b);
      }
    }
    globals.forEach((g) => {
      if (g.src === 'completion' && ps !== lastStep) return; // tiêu chí hoàn thành mô tả kết quả cuối: chỉ đối chiếu với bước cuối
      ps.facts.forEach((f) => { if (comparableGlobal(g, f, ps.titleToks) && clash(g, f)) mark(ps, g.kind, g, f); });
    });
  });

  const out = [];
  found.forEach(({ ps, kind, facts }) => {
    const seen = new Set();
    const values = [];
    facts.forEach((f) => {
      const k = `${f.raw}|${f.src}`;
      if (seen.has(k)) return;
      seen.add(k);
      values.push({ value: f.src === 'minutes' ? minutesText(f.raw) : f.raw, where: where(f), step: f.step });
    });
    const list = values.map((v) => `${v.value} (${v.where})`).join('; ');
    out.push({
      id: `${ps.key}:${kind}`,
      kind,
      label: KIND_LABEL[kind] || kind,
      step: ps.key,
      step_title: ps.title,
      values,
      message: `${stepLabel(ps.key, ps.title)}: ${KIND_LABEL[kind] || kind} đang ghi không thống nhất — ${list}.`,
      hint: 'Hãy chọn một giá trị đúng rồi sửa các chỗ còn lại cho khớp.',
    });
  });
  out.sort((x, y) => {
    const nx = typeof x.step === 'number' ? x.step : 1e6;
    const ny = typeof y.step === 'number' ? y.step : 1e6;
    return nx - ny || String(x.kind).localeCompare(String(y.kind));
  });
  return out;
}


export interface ContradictionValue { value: string; where: string; step: number | string | null }
export interface Contradiction { id: string; kind: string; label: string; step: number | string | null; step_title: string; values: ContradictionValue[]; message: string; hint: string }
export function detectContradictions(detail: unknown, meta?: { title?: string; summary?: string | null }): Contradiction[] { return detectImpl(detail, meta) }
