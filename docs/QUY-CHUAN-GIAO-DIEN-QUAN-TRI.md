# Quy chuẩn giao diện quản trị (Admin, Giám đốc)

Mục tiêu: gọn, sắc, phân cấp rõ như một bảng điều khiển chuyên nghiệp. Hiện thực ở `src/styles/_adm-ui.scss`, chỉ có hiệu lực dưới lớp gốc `.adm-ui` (đang gắn ở `AdminOverview` và `CeoHome`). Trang người đọc/công nhân không có lớp này nên không đổi. Cỡ dưới đây là trước khi phóng to (từ 1280px `html.ui-admin` nhân 1.15).

## 1. Chữ: 6 cỡ, 3 độ đậm
| Cỡ | Vai trò |
|---|---|
| 11 | chú thích, nhãn nhỏ, thời gian, đơn vị, tiêu đề cột |
| 12 | nội dung phụ, bảng, danh sách, nút, nhãn trạng thái, mô tả trang |
| 13 | nội dung chính, tiêu đề khối |
| 14 | số nhấn mạnh trong danh sách, giá trị phụ |
| 16 | tiêu đề trang |
| 20 | số KPI (luôn `tabular-nums`) |

Độ đậm: 400 nội dung; 500 nhãn, nút, liên kết; 600 tiêu đề và số. Không dùng 700/800/900. Không dùng cỡ lẻ (12.5, 13.5, 15, 22, 24, 26, 28, 32).

## 2. Bo góc
Khối/thẻ 6px. Nút, ô nhập, nhãn, ô nhỏ 4px. Chỉ avatar và huy hiệu số nhỏ được tròn. Không dùng 7/8/10/12/999px.

## 3. Khối
- Nền trang `#eef0f4`, khối trắng, viền 1px `#ced3dc` (đường kẻ giữa dòng `#e1e4ea`), không bóng.
- Khối có thanh tiêu đề: nền `#f7f8fa`, cao tối thiểu 32px, chữ 13/600, đường phân cách dưới; thân padding 12px.
- Dòng danh sách/bảng cao 34px (điện thoại 44px, vùng bấm >= 44px), kẻ ngang rõ.
- Khoảng cách giữa các khối và các ô: 12px.

## 4. Màu trạng thái
Mặc định trung tính. Đỏ chỉ cho nguy cấp, cam cho cảnh báo. KHÔNG dùng dải màu viền trái (border-left, box-shadow inset) ở bất cứ đâu; mọi khối giữ một viền trung tính như nhau, không tô nền theo trạng thái. Trạng thái chỉ thể hiện bằng màu CHỮ của con số/nhãn và biểu tượng (đỏ = nguy cấp, cam = cảnh báo). Khối Cảnh báo là danh sách thường, biểu tượng mang màu. Nhãn trạng thái dùng nền nhạt, không gradient.

## 5. Lưới
Hàng và cột thẳng, một khoảng cách 12px (`--adm-gap`), thẻ cùng hàng cùng chiều cao tối thiểu.

## Tokens
SCSS: `$adm-fs-cap/sm/md/lg/xl/kpi`, `$adm-r-card`, `$adm-r-ctl`, `$adm-bg`, `$adm-line`, `$adm-line-row`, `$adm-head-bg`, `$adm-gap`, `$adm-pad`, `$adm-row` (đầu `_adm-ui.scss`). CSS: `--adm-fs-*`, `--adm-r-card`, `--adm-r-ctl`, `--adm-gap`, `--adm-pad`, `--adm-line`, `--adm-bg` trên `.adm-ui`. Tailwind không cần thêm.

## Áp dụng cho trang mới
Thêm `adm-ui` vào phần tử gốc của trang quản trị. Khối mới dùng `.ov-card` + `.ov-card-h`; hàng danh sách dùng `.hm-todo`/`.ceo-rows`. Kiểm: số cỡ chữ khác nhau <= 6, độ đậm <= 3, bo góc chỉ 4/6px, không tràn ngang ở 390.

## Màu nhấn (v2): bỏ tím trong phạm vi quản trị
`src/styles/_adm-skin.scss`, lớp trên `<html>` do `Layout` gắn khi vai là admin/ceo: `adm-skin` (phương án A, mặc định: xanh lá đậm `#1F5130`/`#2E6B3F`, nhạt `#EAF2EC`) hoặc thêm `adm-skin-b` (phương án B: xám than `#1F2937`, nhạt `#F1F3F5`). Đổi mặc định ở `src/lib/admSkin.ts` (`ADM_SKIN`); xem thử: `localStorage['memorable.admSkin'] = 'a' | 'b'`. Biến: `--ac`, `--ac-dark`, `--ac-soft`, `--ac-tint`, `--ac-line`, `--series-0` (màu đường biểu đồ). Màu nhấn phủ sidebar, header, nút, liên kết, thanh tiến độ, huy hiệu, biểu đồ; xanh/đỏ/cam chỉ cho trạng thái. Người đọc/công nhân giữ tím.

## Bố cục mẫu (v2)
- Admin: hàng 6 ô KPI bấm được (Sự cố mở, Tệp đọc lỗi, Bài chờ duyệt, Câu chưa có đáp án, Chi phí AI tháng, Đăng nhập sai 24 giờ) -> Cảnh báo dạng danh sách (kèm một dòng cảnh báo sao lưu thay khối An toàn riêng) -> hai cột cao bằng nhau (Việc cần xử lý + Việc cần sửa | Tệp chờ xác nhận) -> ô hỏi và lối tắt một hàng nút nhỏ -> số liệu kỳ; Phiên bản phát hành thu gọn ở cuối.
- Giám đốc: ô hỏi + một hàng lối tắt nhỏ -> 5 ô KPI (Sức khỏe, Tài liệu xuất bản, Lĩnh vực phụ thuộc một người, Chỉ đạo mở, Chi phí AI + dự báo) -> hai cột Cần chú ý | Phòng nào chậm -> việc cần quyết và các khối còn lại; Chi phí AI chi tiết là khối thu gọn có thanh tiêu đề ở cuối.
- Điện thoại (390): KPI lưới 2 cột, khối xếp dọc, vùng bấm >= 44px.

## Ô KPI (hàng số đầu trang)
Nội dung căn giữa ngang (nhãn, số, dòng phụ), không biểu tượng; các ô cùng hàng cao bằng nhau (tối thiểu 76px). Nhãn ngắn, 1 dòng (vd "Phụ thuộc 1 người", "Chi phí AI tháng"). Tối đa 1 dòng phụ thật ngắn (khoảng 4-5 từ: "2 chưa nhận", "62% ngân sách", "+17 so 7 ngày", "Dự báo $47"); ô không cần thì bỏ dòng phụ. Câu giải thích dài chuyển vào tooltip (`title`/prop `tip` của `CeoTile`) hoặc trang chi tiết. Trạng thái chỉ bằng màu chữ số/dòng phụ.

## Màu trạng thái "tốt" (tách khỏi màu nhấn)
Màu nhấn là xanh lá đậm trà (`--ac`), nên trạng thái tốt không dùng xanh lá để khỏi nhầm. Dùng xanh teal `--adm-good` (`#0f766e`, nền nhạt `--adm-good-bg` `#e0f2f1`, khai báo cuối `_adm-ui.scss`), luôn kèm mũi tên ▲/▼ hoặc chữ ("▲ +17 so 7 ngày", nhãn "Ổn", "Đã xong"). Áp cho: dòng phụ ô KPI, nhãn `pill.ok`/`ceo-tag.good`/`dp-lv.ok`, thanh tiến độ mức tốt, số đã đọc đủ. Đỏ (nguy cấp) và cam (cảnh báo) giữ nguyên; thanh tiến độ thường dùng màu nhấn.

## Trang Giám đốc (v3)
Mọi trang Giám đốc có `adm-ui adm-ceo` ở phần tử gốc (trang trong tab Tri thức công ty: ở `KnowledgeHub`), hộp thoại truyền `className="adm-ui adm-ceo"`. Style riêng ở `src/styles/_adm-ceo-pages.scss`: đầu trang 16/600, khối Tailwind (`.card`, `.panel`, `.stat`, `.tbl`, `.seg`) theo quy chuẩn, danh sách Chỉ đạo/Điểm cần chú ý dòng thấp không dải màu, bảng "Phòng nào chậm" mỗi phòng một dòng (tên, nhãn trạng thái + lý do cùng một dòng, 5 cột số canh phải; cách tính thu vào biểu tượng (i)).

## Không tiêu đề trôi nổi
Mọi tiêu đề nhóm phải nằm TRONG thanh tiêu đề của khối (nền `#f7f8fa`, cao 32px, chữ 13/600, đường phân cách dưới); khối và tiêu đề là một. Không để chữ tiêu đề nằm trơ trên nền xám ngoài khối, không để nhãn trạng thái ("Đã đổi", "Chưa lưu") lơ lửng: dùng chấm hoặc nhãn nhỏ 11px sát nhãn chính.

## Mô tả ngắn, chi tiết vào (?)
Mỗi dòng cài đặt chỉ có NHÃN + tối đa 1 dòng mô tả rất ngắn (khoảng 10 từ, trường `short` trong `components/settings/registry.ts`, `npm run settings:check` bắt buộc có). Mô tả đầy đủ, giá trị mặc định và tên khóa nằm trong biểu tượng (?) mở bong bóng (`HelpTip`, bấm được trên điện thoại, Esc hoặc bấm ra ngoài để đóng). Không ghi "Mặc định: ..." ra dòng; nút khôi phục có `title="Về mặc định: ..."`. Dòng cài đặt có hai cột cố định: trái là nhãn và mô tả, phải là cột điều khiển rộng 248px (ô nhập 88px canh phải kèm đơn vị, công tắc căn phải cùng mép, nút khôi phục 28px) thẳng hàng toàn trang; điện thoại (390) cột điều khiển xuống dưới nhãn, ô nhập cao 44px. Style ở `src/styles/_adm-settings.scss`.

### Bổ sung cho các trang quản trị khác (Admin, Giám đốc)
- Khối có tiêu đề nhóm: thêm class `adm-sec` vào `<section>` (`_adm-ui.scss`); tiêu đề `h2`/`.hm-h`/`.hub-h` tự thành thanh tiêu đề, phần còn lại là thân (đệm 12px). Tiêu đề đứng một mình trong tab con dùng `.adm-bar`. Đã áp: Việc cần sửa, Việc cần quyết, An toàn (Đăng nhập, Nhật ký tài liệu), Công cụ khác, Sổ chi phí.
- Mô tả dưới tiêu đề trang (`.ph-desc`, `.ceo-q` không có liên kết) được ẩn trong `.adm-ui`; ý chính vào tiêu đề khối hoặc `title`. Mỗi dòng/thẻ tối đa 1 dòng phụ ngắn; câu cảnh báo dài rút còn ý chính + liên kết.
- Bảng dài (Người dùng, Nhật ký thao tác) dưới 768px chuyển thành danh sách thẻ gọn `.adm-cards`/`.adm-card` (2 dòng + nút), không cuộn ngang.
- Thanh bên không hoạt họa độ rộng (`html.adm-skin .sidebar { transition: none }`) để mọi trang cùng độ rộng; `Stat` không còn dòng gợi ý rỗng nên ô cao đúng chuẩn KPI.

## Trang Giám đốc (v4)
- Hàng điều khiển của tab Tri thức công ty (câu hỏi của trang, 7/30/90 ngày, "Cập nhật lúc", Làm mới) là một thanh công cụ trong khối (`.ceo-head.embedded`, `.ceo-toolbar`), không trôi trên nền xám. Dòng tuần và nút chép của Bản tin tuần dùng `.ceo-toolbar`.
- Nhãn ô KPI Giám đốc xuống tối đa 2 dòng, chỉ cắt "…" khi quá 2 dòng; giải thích dài để ở `tip`.
- Màu Chi phí AI: đỏ chỉ khi ĐÃ vượt ngân sách, cam khi dự báo vượt hoặc đã dùng từ 80%.
- Độ phủ người dùng không vượt 100% (người hoạt động tính trên tài khoản đang mở).
- Dữ liệu thử ("[QA…]", "qa2-…", "[T14]", hậu tố mốc thời gian 13 chữ số) nhận bằng `isTestArtifact()` (`Memorable-drive-merge/src/utils/testData.js`); lưu trữ ở trang Dọn dữ liệu thử; danh sách Chỉ đạo, luồng tri thức, điểm mù tự ẩn.

## Quy tắc chung v6 (mọi trang quản trị)
Định nghĩa ở `src/styles/_adm-ui.scss` (mục v6) và `src/lib/trend.ts`. Dùng lớp chung, KHÔNG viết bản cục bộ cho từng trang.

- Trang thưa co theo nội dung: gắn `adm-thin` vào phần tử gốc trang ít nội dung (rộng tối đa 1120px). Không kéo giãn khối cho đầy màn, không để khoảng trắng lớn.
- Khối cao lệch: hai khối cùng hàng có nội dung chênh nhau thì gắn `adm-pair-start` vào hàng (căn đầu, mỗi khối cao theo nội dung); không ép cao bằng nhau.
- Lưới KPI chẵn ở 390: dùng `adm-kpi-grid` (4 cột; thêm `c3` hoặc `c5` cho 3/5 cột). Từ 640px trở xuống luôn 2 cột; ô lẻ cuối không chiếm cả hàng. Ô ít quan trọng gắn thêm `adm-minor` để ẩn trên điện thoại khi nó là ô lẻ cuối, giữ lưới chẵn.
- Không ô lồng ô: ô con (`.adm-stat`, `.hb-cell`, `.kv`, `.adm-note`, bảng) trong khối đã có viền thì không viền riêng, chỉ nền phân vùng hoặc đường kẻ.
- Chữ dài (email, URL, mã) dùng `adm-wrap` để xuống dòng an toàn, không tràn và không gãy giữa từ khi còn chỗ.
- Trạng thái rỗng: `adm-empty` (component `Empty` đã tự gắn): một dòng gọn, icon 18px, không viền nét đứt, không min-height.
- Màu xu hướng theo nghĩa, CHỈ tô chữ (không nền): `trend(delta, { goodWhen: 'up'|'down', severe })` trả `cls` dạng `adm-tr good|warn|bad|flat` (tốt teal, xấu cam, nghiêm trọng đỏ, không đổi xám) cùng mũi tên ▲/▼/–.
- Nút AI ẩn ở trang quản trị: lối vào duy nhất là nút trên header; không thêm nút/khung AI trong thân trang.
- Nút "…" chuẩn: nút phụ ô vuông cao 28px (44px ở 390), biểu tượng ba chấm ngang, mở menu thao tác phụ; dùng nhất quán thay cho chữ "Thêm"/"Khác" lẻ loi.

### Bảng lớp chung
| Lớp / hàm | Dùng khi | Cách dùng |
|---|---|---|
| `adm-empty` | khối không có dữ liệu | `<div className="adm-empty">Chưa có dữ liệu</div>` hoặc `<Empty />` |
| `adm-thin` | trang ít nội dung | gắn ở phần tử gốc của trang |
| `adm-pair-start` | hai khối cùng hàng cao lệch | gắn vào hàng chứa (`.ov-act`, `.fl-hot`, `.ceo-2col`...) |
| `adm-kpi-grid` (+`c3`, `c5`) | hàng ô KPI | gắn vào hàng ô; chẵn ở 390 |
| `adm-minor` | ô KPI ít quan trọng | gắn vào ô; ẩn ở 390 nếu là ô lẻ cuối |
| `adm-wrap` | chữ dài không dấu cách | gắn vào phần tử chứa chữ |
| `adm-tr` + `good\|warn\|bad\|flat` | số/chữ xu hướng | `className={trend(d, { goodWhen: 'down' }).cls}` |

## Kiểm duyệt viên (trưởng phòng) dùng khung quản trị
`isAdmRole` (lib/admSkin.ts) gồm cả `moderator`: Layout gắn `adm-skin` + `adm-mod` lên `<html>`, `AdmWrap modOnly` bọc các trang trưởng phòng dùng hằng ngày (Kho tri thức, Lĩnh vực, Tài liệu kiểm soát, Báo cáo, Chưa có đáp án, Việc của tôi...), trang chủ thêm `adm-ui adm-thin`. Chỉnh riêng ở `src/styles/_adm-mod.scss` (chỉ dưới `html.adm-mod`): màu tím Tailwind sang màu trà, ô Kho gọn, hộp thoại chuẩn, ô hỏi trang chủ. Số "chờ duyệt" (chuông, trang chủ, thẻ số) lấy chung từ `lib/reviewQueue.ts` (cùng danh sách trang Cần duyệt, ẩn mục thử). Thời lượng dưới 1 giờ ghi "dưới 1 giờ".

## Nền chung v7 (bề rộng, trạng thái rỗng, hàng KPI, chọn khoảng thời gian, trang khóa)
Hiện thực ở `_adm-ui.scss` (mục v7) và `components/admin/`. `adm-thin` đã bỏ.

**Bề rộng trang**: gắn một lớp vào phần tử gốc trang: `adm-w-table` (bảng/danh sách: toàn bề rộng vùng nội dung, tối đa 1680px, có lề), `adm-w-dash` (tổng quan: lưới toàn bề rộng), `adm-w-read` (đọc/biểu mẫu/cài đặt: 960px căn giữa). Gốc trang cũ có `max-w-[..px]` trong `AdmWrap` tự về toàn bề rộng; trang biểu mẫu thêm `adm-w-read`.

**`<AdmEmpty>`** (`components/admin/AdmEmpty.tsx`): rỗng giàu thông tin, đặt trong khối.
`<AdmEmpty title="Không có sự cố mới" hint="1 câu giải thích" stats={[{ value: 3, label: 'đã khắc phục tháng này' }]} action={{ label: 'Báo sự cố', onClick }} hiddenTest={n} onShowTest={fn} bare? icon? />` (tối đa 3 `stats`; `hiddenTest` > 0 hiện "Có N mục thử đang ẩn — Hiện").

**`<AdmKpiRow>`** (`AdmKpiRow.tsx`): 3-5 ô căn giữa, 3 ô = 3 cột, 4 = 4, 5 = 5; 390 luôn 2 cột.
`<AdmKpiRow loading items={[{ label, value, sub?, trend?: { delta, text?, goodWhen?, severe? }, tone?: 'bad'|'warn'|'good', to? | onClick?, active?, tip?, minor? }]} />`

**`<AdmRange>`** (`AdmRange.tsx`): Tất cả / 7 / 30 / 90 ngày / Tùy chọn (hai ô ngày), thay ô ngày native.
`<AdmRange from={f.from} to={f.to} onChange={(from, to) => ...} />` (chuỗi YYYY-MM-DD, '' = không giới hạn). Đã áp: Nhật ký thao tác, Câu hỏi chưa có đáp án.

**Trang khóa theo cấp độ**: thanh bên, Công cụ khác, Ctrl+K đã ẩn mục chưa mở (`isPathReleased`); vào thẳng URL thì `StageLocked` (StageGate.tsx) hiện thẻ gọn: tên tính năng, "Mở từ Cấp độ N", nút Đổi cấp độ (Admin) và Về trang chủ.
