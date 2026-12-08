import { useAdminOffice, usePersona } from "../../lib/persona";
import ThemeSwitch from "../ui/ThemeSwitch";
import { KeyboardEvent as ReactKeyboardEvent, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { GatedOutlet } from "../StageGate";
import {
  BookMarked,
  ChevronDown,
  CloudOff,
  HelpCircle,
  LayoutTemplate,
  LogOut,
  Maximize2,
  Menu,
  Search,
  Sparkles,
  UserRound,
} from "lucide-react";
import { can } from "../../lib/permissions";
import { deskApi } from "../../lib/api";
import { ROLE_LABEL } from "../../lib/format";
import { useAuth } from "../../store/auth";
import { useNotices } from "../../store/notices";
import { useChat } from "../../store/chat";
import { admSkinNow, isAdmRole } from "../../lib/admSkin";
import { Modal } from "../ui";
import { useUiMode } from "../../reader/common";
import ChatWidget from "../chat/Chat";
import AdminSidebar from "./AdminSidebar";
import CommandPalette from "./CommandPalette";
import { NotificationBell } from "../Notifications";
import { WorkLine } from "../WorkLine";

/** Menu tài khoản: gom các thao tác ít dùng để thanh đầu trang chỉ còn tìm, thông báo và tài khoản. */
function UserMenu({ onHelp }: { onHelp: () => void }) {
  const user = useAuth((s) => s.user)!;
  const logout = useAuth((s) => s.logout);
  const nav = useNavigate();
  const n = useNotices();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus();
    const h = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open]);

  const close = (focusBack = true) => { setOpen(false); if (focusBack) btn.current?.focus(); };
  const run = (f: () => void) => () => { close(false); f(); };
  const onMenuKey = (e: ReactKeyboardEvent) => {
    const items = [...(menu.current?.querySelectorAll<HTMLElement>("[role=menuitem]") || [])];
    const i = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === "ArrowDown") { e.preventDefault(); items[(i + 1) % items.length]?.focus(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); items[(i - 1 + items.length) % items.length]?.focus(); }
    else if (e.key === "Home") { e.preventDefault(); items[0]?.focus(); }
    else if (e.key === "End") { e.preventDefault(); items[items.length - 1]?.focus(); }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === "Tab") close(false);
  };
  const toOffice = () => {
    // Admin chỉ xem thử trong phiên: không ghi nhớ, lần sau vẫn vào giao diện Quản lý
    if (user.role === "admin") useAdminOffice.getState().set(true);
    else { usePersona.getState().setPersona("office"); useUiMode.getState().setSimple(true); }
  };
  const conn = n.online === false ? "Mất kết nối máy chủ" : n.online ? `Máy chủ phản hồi ${n.ms} ms` : "Đang kiểm tra kết nối";

  return (
    <div className="um" ref={box}>
      <button ref={btn} type="button" className="user-chip" aria-haspopup="menu" aria-expanded={open} aria-label={`Tài khoản: ${user.name}, ${ROLE_LABEL[user.role]}`}
        onClick={() => setOpen((o) => !o)} onKeyDown={(e) => { if (e.key === "ArrowDown" && !open) { e.preventDefault(); setOpen(true); } }}>
        <span className="av" aria-hidden>{user.name.trim().charAt(0).toUpperCase()}</span>
        <span className="um-who">
          <span className="n">{user.name}</span>
          <span className="r">{ROLE_LABEL[user.role]}</span>
        </span>
        <ChevronDown size={15} className="um-caret" aria-hidden />
      </button>
      {open && (
        <div ref={menu} className="um-menu" role="menu" aria-label="Tài khoản" onKeyDown={onMenuKey}>
          <div className="um-head" role="presentation">
            <b>{user.name}</b>
            <span>{ROLE_LABEL[user.role]}</span>
            <WorkLine className="um-work" />
          </div>
          <button type="button" role="menuitem" onClick={run(() => nav("/connection"))}>
            <UserRound size={17} aria-hidden />
            <span className="um-l">Tài khoản và kết nối<small className={n.online === false ? "bad" : undefined}>{conn}</small></span>
          </button>
          {user.role !== "ceo" && (
            <button type="button" role="menuitem" onClick={run(toOffice)} title={user.role === "admin" ? "Xem thử giao diện Văn phòng, có nút quay lại ở đầu trang" : "Chữ lớn, ít thao tác"}>
              <LayoutTemplate size={17} aria-hidden />
              <span className="um-l">Giao diện Văn phòng<small>{user.role === "admin" ? "Xem thử, có nút quay lại" : "Chữ lớn, ít thao tác"}</small></span>
            </button>
          )}
          <button type="button" role="menuitem" className="um-desk" onClick={run(() => deskApi().toggleFullscreen())}>
            <Maximize2 size={17} aria-hidden />
            <span className="um-l">Toàn màn hình</span>
            <span className="kbd" aria-hidden>F11</span>
          </button>
          <button type="button" role="menuitem" onClick={run(onHelp)}>
            <HelpCircle size={17} aria-hidden />
            <span className="um-l">Trợ giúp nhanh</span>
          </button>
          <div className="um-sep" role="separator" />
          <div style={{ padding: "6px 10px" }}><ThemeSwitch /></div>
          <div className="um-sep" role="separator" />
          <button type="button" role="menuitem" onClick={run(() => { logout(); nav("/login"); })}>
            <LogOut size={17} aria-hidden />
            <span className="um-l">Đăng xuất</span>
          </button>
        </div>
      )}
    </div>
  );
}

/** Lối vào trợ lý AI trên thanh đầu trang. Chỉ hiện ở giao diện quản trị (nơi nút nổi bị ẩn để không che bảng, nút). */
function AiHeaderButton() {
  const open = useChat((s) => s.open);
  const unseen = useChat((s) => s.unseen);
  return (
    <button type="button" className="icon-btn hdr-ai" onClick={() => useChat.getState().toggle()} aria-label="Trợ lý AI (Ctrl+J)" aria-pressed={open} title="Trợ lý AI (Ctrl+J)">
      <Sparkles size={20} aria-hidden />
      {!open && unseen > 0 && <span className="dot">{unseen}</span>}
    </button>
  );
}

function Header({ onMenu, onSearch }: { onMenu: () => void; onSearch: () => void }) {
  const nav = useNavigate();
  const n = useNotices();
  const [help, setHelp] = useState(false);

  return (
    <header className="app-header">
      <button
        className="icon-btn app-burger"
        onClick={onMenu}
        aria-label="Mở menu"
      >
        <Menu size={22} />
      </button>
      <div className="brand">
        <div className="logo">
          <BookMarked size={24} />
        </div>
        <div>
          <div className="t1">MEMORABLE</div>
          <div className="t2">Kho tri thức &amp; vận hành nhóm</div>
        </div>
      </div>
      <div className="hdr-right">
        <button type="button" className="hdr-search" onClick={onSearch} aria-label="Tìm nhanh (Ctrl+K)" aria-haspopup="dialog">
          <Search size={18} aria-hidden />
          <span className="hdr-search-t">Tìm trang, tài liệu…</span>
          <span className="hdr-search-k" aria-hidden><span className="kbd">Ctrl</span><span className="kbd">K</span></span>
        </button>
        {/* Chỉ hiện khi có sự cố: lúc bình thường tình trạng kết nối nằm trong menu tài khoản */}
        {n.online === false && (
          <button type="button" className="hdr-offline" onClick={() => nav("/connection")} title="Không kết nối được máy chủ. Bấm để xem chi tiết">
            <CloudOff size={16} aria-hidden />
            <span>Mất kết nối</span>
          </button>
        )}
        <AiHeaderButton />
        <NotificationBell allPath="/notifications" />
        <UserMenu onHelp={() => setHelp(true)} />
      </div>
      {help && (
        <Modal title="Trợ giúp nhanh" size="md" onClose={() => setHelp(false)}>
          <div className="flex flex-col gap-3 leading-relaxed">
            <p className="m-0">
              <b>Vòng đời một tài liệu:</b> Nháp → Gửi duyệt → Chờ duyệt → Đã duyệt →
              (đến hạn) Quá hạn → Gia hạn hoặc sửa. Tùy mức rủi ro, tài liệu được
              xuất bản ngay khi gửi, hoặc cần 1 hay 2 người duyệt (khác người tạo).
            </p>
            <p className="m-0">
              <b>Vai trò:</b> Người đọc · Người đóng góp · Kiểm duyệt viên ·
              Quản trị · Người bảo trợ · Giám đốc. Menu và nút bấm tự ẩn theo quyền của
              bạn; thao tác ngoài quyền sẽ bị từ chối kèm thông báo.
            </p>
            <p className="m-0">
              <b>Phím tắt:</b> <span className="kbd">Ctrl</span>+<span className="kbd">K</span>{" "}
              tìm nhanh trang hoặc tài liệu · <span className="kbd">Ctrl</span>+<span className="kbd">J</span>{" "}
              mở trợ lý AI · <span className="kbd">F11</span> toàn màn hình ·{" "}
              <span className="kbd">Esc</span> đóng hộp thoại.
            </p>
          </div>
        </Modal>
      )}
    </header>
  );
}

export default function Layout() {
  const n = useNotices();
  const loc = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [palette, setPalette] = useState(false);
  useEffect(() => {
    setMenuOpen(false);
    setPalette(false);
  }, [loc.pathname]);
  // Phóng to giao diện quản trị (styles/_admin-scale.scss); gắn lên html để cả hộp thoại cũng to theo
  useEffect(() => {
    document.documentElement.classList.add("ui-admin");
    return () => document.documentElement.classList.remove("ui-admin");
  }, []);
  // Màu nhấn quản trị (styles/_adm-skin.scss): chỉ cho Admin và Giám đốc, lên html để khung và hộp thoại cùng màu
  const myRole = useAuth((s) => s.user?.role);
  useEffect(() => {
    if (!isAdmRole(myRole)) return;
    const h = document.documentElement.classList;
    h.add("adm-skin");
    if (admSkinNow() === "b") h.add("adm-skin-b");
    // Kiểm duyệt viên: thêm lớp riêng cho các chỉnh trình bày của trang trưởng phòng (styles/_adm-mod.scss)
    if (myRole === "moderator") h.add("adm-mod");
    return () => { h.remove("adm-skin"); h.remove("adm-skin-b"); h.remove("adm-mod"); };
  }, [myRole]);
  useEffect(() => {
    n.refresh();
    n.ping();
    const a = setInterval(n.refresh, 45000);
    const b = setInterval(n.ping, 30000);
    const k = (e: KeyboardEvent) => {
      if (e.key === "F11") {
        e.preventDefault();
        deskApi().toggleFullscreen();
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette((p) => !p);
      }
    };
    window.addEventListener("keydown", k);
    return () => {
      clearInterval(a);
      clearInterval(b);
      window.removeEventListener("keydown", k);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Người bảo trợ chỉ xem báo cáo: không hiện trợ lý AI
  const canAsk = can(useAuth.getState().user?.role, "ask");
  // Chat.tsx không hiện nút nổi ở trang chủ và trang Hỏi đáp; trang khác chừa lề dưới để nút không che dòng cuối
  const hasFab = canAsk && loc.pathname !== "/" && loc.pathname !== "/ai";
  // Trang soạn / duyệt / xem chi tiết: trên điện thoại ẩn nút AI nổi để không che nút và số liệu
  const busyPage = /^\/(reviews|review|items\/(new|\d+)|runbooks?\/|upload)/.test(loc.pathname);
  useEffect(() => {
    if (busyPage) document.body.setAttribute("data-busy-page", "1");
    else document.body.removeAttribute("data-busy-page");
    return () => document.body.removeAttribute("data-busy-page");
  }, [busyPage]);
  return (
    <div className="h-full flex flex-col">
      <Header onMenu={() => setMenuOpen(true)} onSearch={() => setPalette(true)} />
      <div className="flex flex-1 min-h-0">
        <AdminSidebar mobileOpen={menuOpen} onClose={() => setMenuOpen(false)} />
        {menuOpen && (
          <div
            className="app-nav-backdrop"
            onClick={() => setMenuOpen(false)}
            aria-hidden
          />
        )}
        <main className={`app-main flex-1 min-w-0 overflow-auto p-5${hasFab ? " has-fab" : ""}`}>
          <div className="page-enter main-wrap">
            <GatedOutlet />
          </div>
        </main>
      </div>
      {canAsk && <ChatWidget />}
      <CommandPalette open={palette} onClose={() => setPalette(false)} />
    </div>
  );
}
