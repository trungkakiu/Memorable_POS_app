# Memorable — Frontend (hướng dẫn cho trợ lý AI)

Đây là giao diện web của Memorable (React 19 + TypeScript + Vite + SCSS + Tailwind, HashRouter). Backend nằm ở `../Memorable-drive-merge`.

**Đọc tài liệu bàn giao đầy đủ ở `../Memorable-drive-merge/CLAUDE.md`** (quy tắc làm việc, cách chạy, kiểm thử, kiến trúc, máy chủ thật, việc còn dở).

Tóm tắt nhanh cho kho này:
- Nhánh `feat/executive-knowledge-ui`, commit gốc `91add16`, nhiều thay đổi CHƯA commit. Chỉ commit khi chủ sản phẩm yêu cầu.
- Chạy: Vite dev → http://localhost:5174 (cần backend http://localhost:3001).
- Kiểm tra: `node_modules\.bin\tsc.cmd --noEmit -p . --singleThreaded` phải sạch; `npm run settings:check` khi thêm khóa cài đặt (`src/components/settings/registry.ts`).
- Build triển khai: `npm run build` → `dist/` (`app-config.json` trỏ tới `https://khokienthuc.traduocvietnam.com`).
- Giao diện tiếng Việt thường, không lộ mã kỹ thuật; ưu tiên điện thoại (vùng bấm ≥ 44px, không tràn ngang); thay đổi giao diện phải chụp ảnh 1440 + 390 và tự xem lại.
- Trang "Bộ não tri thức" (`src/components/knowledgeMap/*`, `src/pages/KnowledgeBrain.tsx`) phải giữ đúng tên này.
- Bỏ qua `../AGENTS.md` (ghi chú của công cụ Cline, không phải chỉ dẫn dự án).
