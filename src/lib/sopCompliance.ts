// Quy trình chuẩn (SOP): kiểm tra sơ đồ luồng + "Độ đạt chuẩn", phản hồi tức thì khi nhập.
// BẢN SAO GIỐNG HỆT của Memorable-drive-merge/src/services/sop/compliance.js (tests/sop.parse.test.js kiểm hai bản cho cùng kết quả): sửa một nơi phải sửa cả hai.
// Không gọi AI.

export type SopTarget = number | string
export interface SopRole { key: string; name: string }
export interface SopParam { name: string; target?: string; unit?: string; tolerance?: string }
export interface SopCheck { question?: string; yes?: SopTarget; no?: SopTarget }
export interface SopStep { no?: number; title: string; role: string; /** Người làm gõ tự do ("Kế toán"); `role` là vai cũ, giữ để tương thích */ who?: string; how: string; params?: SopParam[]; check?: SopCheck | null; warning?: string; form?: string; minutes?: number | null }
export interface SopBranch { key: string; title?: string; how?: string; back_to?: number | null }
export interface SopDetail {
  code: string; purpose: string; scope: string; completion: string; safety: string
  roles: SopRole[]; inputs: string[]; outputs: string[]; definitions: { term: string; meaning: string }[]
  steps: SopStep[]; branches: SopBranch[]; records: { name: string; keep?: string }[]; references: { item_id?: number; title: string }[]
}
export interface FlowIssue { code: string; message: string; step?: number }
export interface FlowResult { ok: boolean; errors: FlowIssue[]; warnings: FlowIssue[] }
export interface Gap { field: string; label: string; hint: string }
export interface Compliance { score: number; ready: boolean; missing: Gap[]; warnings: Gap[]; flow: FlowResult }
type Loose = Partial<SopDetail> | null | undefined

const ROLE_KEYS = ['reader_office', 'field', 'contributor', 'moderator', 'ceo', 'admin'] // vai cố định của hệ thống
const blank = (v: unknown): boolean => v === undefined || v === null || (typeof v === 'string' && v.trim() === '');
const arr = (v: unknown): any[] => (Array.isArray(v) ? v : [])
// Bỏ dấu, chữ thường: so khớp từ khóa tiếng Việt
const fold = (s: unknown): string => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
const isBranchKey = (v: unknown): boolean => typeof v === 'string' && /^R\d+$/.test(v.trim());
const isStepNo = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);

/**
 * Kiểm tra sơ đồ: số bước liên tục, đích nhảy tồn tại, không bước mồ côi, có đường tới bước cuối,
 * vòng lặp chỉ qua nhánh xử lý có "quay về".
 * @returns {{ ok: boolean, errors: {code: string, message: string, step?: number}[], warnings: {code: string, message: string, step?: number}[] }}
 */
export function validateFlow(detail: Loose): FlowResult {
  const d: any = detail || {};
  const steps = arr(d.steps);
  const branches = arr(d.branches);
  const errors: FlowIssue[] = [];
  const warnings: FlowIssue[] = [];
  const n = steps.length;
  if (n === 0) return { ok: false, errors: [{ code: 'no_steps', message: 'Chưa có bước nào' }], warnings };

  steps.forEach((s: any, i: number) => {
    if (s && s.no !== undefined && s.no !== null && s.no !== i + 1) {
      errors.push({ code: 'numbering', message: `Bước thứ ${i + 1} đang đánh số ${s.no}: số bước phải liên tục từ 1`, step: i + 1 });
    }
  });

  const keys = new Set<string>();
  branches.forEach((b: any) => {
    if (!b || !isBranchKey(b.key)) errors.push({ code: 'branch_key', message: 'Tên nhánh xử lý phải dạng R1, R2…' });
    else if (keys.has(b.key)) errors.push({ code: 'branch_dup', message: `Nhánh ${b.key} bị khai báo hai lần` });
    else keys.add(b.key);
    if (b && b.back_to !== undefined && b.back_to !== null && b.back_to !== '' && !(isStepNo(b.back_to) && b.back_to >= 1 && b.back_to <= n)) {
      errors.push({ code: 'branch_back', message: `Nhánh ${b.key}: bước quay về không tồn tại` });
    }
  });

  // đồ thị: nút bước 1..n, nút nhánh "R1.."
  const next = new Map<number | string, (number | string)[]>();
  const add = (from: number | string, to: number | string) => { if (!next.has(from)) next.set(from, []); next.get(from)!.push(to); };
  const isEnd = (t: unknown) => typeof t === 'string' && t.trim().toLowerCase() === 'end';
  const validTarget = (t: unknown) => isEnd(t) || (isStepNo(t) && t >= 1 && t <= n) || (typeof t === 'string' && keys.has(t.trim()));
  steps.forEach((s: any, i: number) => {
    const no = i + 1;
    const c = s && s.check;
    if (c && (c.question || c.yes !== undefined || c.no !== undefined)) {
      ['yes', 'no'].forEach((side) => {
        const t = c[side];
        if (t === undefined || t === null || t === '') {
          errors.push({ code: 'check_target', message: `Bước ${no}: điểm kiểm tra chưa nói rõ đi đâu khi ${side === 'yes' ? 'Đạt' : 'Không đạt'}`, step: no });
        } else if (!validTarget(t)) {
          errors.push({ code: 'check_target', message: `Bước ${no}: đích “${t}” không tồn tại`, step: no });
        } else if (!isEnd(t)) add(no, typeof t === 'string' ? t.trim() : t);
      });
    } else if (no < n) add(no, no + 1);
  });
  branches.forEach((b: any) => {
    if (b && keys.has(b.key) && isStepNo(b.back_to) && b.back_to >= 1 && b.back_to <= n) add(b.key, b.back_to);
  });

  // vòng lặp chỉ được qua nhánh: duyệt chỉ theo cạnh bước -> bước; còn chu trình thì lỗi
  const state = new Map<number, number>();
  let cycleAt: number | null = null;
  const dfs = (u: number): void => {
    state.set(u, 1);
    for (const v of next.get(u) || []) {
      if (typeof v !== 'number') continue;
      if (state.get(v) === 1) { cycleAt = cycleAt || v; continue; }
      if (!state.get(v)) dfs(v);
    }
    state.set(u, 2);
  };
  for (let i = 1; i <= n; i += 1) if (!state.get(i)) dfs(i);
  if (cycleAt) errors.push({ code: 'loop', message: `Có vòng lặp quanh bước ${cycleAt} mà không đi qua nhánh xử lý: hãy tạo nhánh có “quay về bước…”`, step: cycleAt });

  // tới được từ bước 1
  const seen = new Set<number | string>([1]);
  const queue: (number | string)[] = [1];
  while (queue.length) {
    const u = queue.shift() as number | string;
    for (const v of next.get(u) || []) if (!seen.has(v)) { seen.add(v); queue.push(v); }
  }
  for (let i = 2; i <= n; i += 1) {
    if (!seen.has(i)) errors.push({ code: 'orphan', message: `Bước ${i} không có đường đi tới từ bước 1`, step: i });
  }
  branches.forEach((b: any) => {
    if (b && keys.has(b.key) && !seen.has(b.key)) warnings.push({ code: 'branch_unused', message: `Nhánh ${b.key} chưa được điểm kiểm tra nào dẫn tới` });
    if (b && keys.has(b.key) && blank(b.title)) warnings.push({ code: 'branch_title', message: `Nhánh ${b.key} chưa có tên` });
  });
  if (!seen.has(n) && !errors.some((e) => e.code === 'orphan' && e.step === n)) {
    errors.push({ code: 'no_end', message: 'Không có đường nào đi tới bước cuối', step: n });
  }
  return { ok: errors.length === 0, errors, warnings };
}

const needsParams = (s: any): boolean => /\b(kiem tra|do|nhiet|am|thoi gian)\b/.test(fold(`${s.title || ''} ${s.how || ''}`));
const needsWarning = (s: any): boolean => /\b(nhiet|hoa chat|may|dao)\b/.test(fold(`${s.title || ''} ${s.how || ''}`));

/**
 * Độ đạt chuẩn 0-100 + phần còn thiếu (bắt buộc) + cảnh báo (khuyến nghị).
 * Bắt buộc: mỗi mục 10 điểm (6 mục, mỗi mục 70/6 điểm = 70). Khuyến nghị: 4 mục, mỗi mục 7,5 điểm (= 30).
 * @returns {{ score: number, ready: boolean, missing: {field: string, label: string, hint: string}[], warnings: {field: string, label: string, hint: string}[], flow: object }}
 */
const REQ_PT = 70 / 6;
export function sopCompliance(detail: Loose): Compliance {
  const d: any = detail || {};
  const steps = arr(d.steps);
  const roleKeys = new Set<string>(ROLE_KEYS);
  const missing: Gap[] = [];
  const warnings: Gap[] = [];
  let points = 0;

  const req = (ok: boolean, field: string, label: string, hint: string) => { if (ok) points += REQ_PT; else missing.push({ field, label, hint }); };
  req(!blank(d.code), 'code', 'Mã quy trình', 'Ví dụ SOP-SX-101');
  req(!blank(d.purpose), 'purpose', 'Mục đích', 'Quy trình này để làm gì?');
  req(!blank(d.scope), 'scope', 'Phạm vi áp dụng', 'Áp dụng cho khâu, sản phẩm hoặc khu vực nào?');

  const badSteps: number[] = [];
  steps.forEach((s: any, i: number) => {
    if (!s || blank(s.title) || blank(s.how) || (blank(s.who) && (blank(s.role) || !roleKeys.has(s.role)))) badSteps.push(i + 1); // người làm: chữ gõ tự do HOẶC vai cũ
  });
  if (steps.length < 2) {
    missing.push({ field: 'steps', label: 'Các bước', hint: 'Cần ít nhất 2 bước' });
  } else if (badSteps.length) {
    missing.push({ field: 'steps', label: 'Các bước', hint: `Bước ${badSteps.join(', ')} còn thiếu tên, người làm hoặc cách làm` });
  } else points += REQ_PT;

  req(!blank(d.completion), 'completion', 'Tiêu chí hoàn thành', 'Làm xong thế nào thì coi là đạt?');

  const flow = validateFlow(d);
  if (steps.length >= 2) {
    if (flow.ok) points += REQ_PT;
    else missing.push({ field: 'flow', label: 'Sơ đồ luồng', hint: flow.errors[0].message });
  } else {
    missing.push({ field: 'flow', label: 'Sơ đồ luồng', hint: 'Cần có các bước trước khi vẽ được sơ đồ' });
  }

  // khuyến nghị
  const rec = (ok: boolean, field: string, label: string, hint: string) => { if (ok) points += 7.5; else warnings.push({ field, label, hint }); };
  const idx = (s: any) => steps.indexOf(s) + 1;
  const noParam = steps.filter((s: any) => s && needsParams(s) && arr(s.params).length === 0);
  rec(noParam.length === 0, 'params', 'Thông số kiểm soát', `Bước ${noParam.map(idx).join(', ')} có kiểm tra/đo nhưng chưa ghi thông số (chuẩn, đơn vị, dung sai)`);
  rec(arr(d.records).length > 0, 'records', 'Hồ sơ phải lưu', 'Ghi biểu mẫu/hồ sơ cần lưu và thời gian lưu');
  rec(arr(d.inputs).length > 0 && arr(d.outputs).length > 0, 'io', 'Đầu vào và đầu ra', 'Nêu nguyên liệu/tài liệu đầu vào và sản phẩm đầu ra');
  const needW = steps.filter((s: any) => s && needsWarning(s) && blank(s.warning));
  rec(blank(d.safety) ? needW.length === 0 : true, 'safety', 'Lưu ý an toàn', needW.length ? `Bước ${needW.map(idx).join(', ')} dùng nhiệt/hóa chất/máy/dao nhưng chưa có cảnh báo an toàn` : 'Thêm lưu ý an toàn');

  flow.warnings.forEach((w) => warnings.push({ field: 'flow', label: 'Sơ đồ luồng', hint: w.message }));
  return { score: Math.round(points), ready: missing.length === 0, missing, warnings, flow };
}

/**
 * Điều kiện TỐI THIỂU để gửi duyệt (từ 25/11/2026): có ít nhất 1 bước có tên và sơ đồ luồng không lỗi.
 * Bản giống hệt ở máy chủ: Memorable-drive-merge/src/services/sop/compliance.js (sopSubmitGate).
 */
export function sopSubmitGate(detail: Loose): { ready: boolean; missing: Gap[] } {
  const d: any = detail || {};
  const steps = arr(d.steps);
  const missing: Gap[] = [];
  if (!steps.some((s: any) => s && !blank(s.title))) missing.push({ field: 'steps', label: 'Các bước', hint: 'Cần ít nhất 1 bước có tên' });
  else if (steps.some((s: any) => !s || blank(s.title))) missing.push({ field: 'steps', label: 'Các bước', hint: 'Có bước chưa có tên' });
  const flow = validateFlow(d);
  if (steps.length && !flow.ok) missing.push({ field: 'flow', label: 'Sơ đồ luồng', hint: flow.errors[0].message });
  return { ready: missing.length === 0, missing };
}

export const foldText = fold
