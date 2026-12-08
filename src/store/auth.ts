import { create } from "zustand";
import {
  api,
  ApiError,
  useApiBusy,
  deskApi,
  get,
  setToken,
  setUnauthorizedHandler,
} from "../lib/api";
import type { Audience, Space, Tag, UserInfo } from "../lib/types";
import { toast } from "./ui";
import { reportOnboarding } from "../lib/onboardingNotice";
import { useReleaseStage } from "../lib/releaseStage";
import { setCanUpload } from "../lib/permissions";
import { normalizeUser } from "../lib/account";

interface AuthState {
  user: UserInfo | null;
  ready: boolean;
  /** Đang dùng mật khẩu tạm: phải đặt mật khẩu mới trước khi vào ứng dụng */
  mustChange: boolean;
  spaces: Space[];
  tags: Tag[];
  /** Danh sách lĩnh vực/thẻ: 'error' = chưa tải được (vd bị giới hạn lượt gọi), giao diện báo lỗi + nút thử lại thay vì hiện danh sách rỗng */
  catalogState: 'loading' | 'ok' | 'error';
  login: (email: string, password: string) => Promise<void>;
  /** Đăng nhập bằng tài khoản nhân sự (HRBP): mã OTP qua Zalo hoặc tên đăng nhập + mật khẩu HRM. Phiên lưu giống hệt đăng nhập thường. */
  loginHrbp: (kind: 'otp' | 'password', a: string, b: string) => Promise<void>;
  /** Đổi mật khẩu (bắt buộc ở lần đăng nhập đầu sau khi bị đặt lại); đổi xong vào ứng dụng bình thường. */
  changePassword: (current: string, next: string) => Promise<void>;
  logout: (expired?: boolean) => void;
  loadCatalog: () => Promise<void>;
  /** Người đọc chọn khối làm việc lần đầu (máy chủ chặn tự đổi về sau). */
  setAudience: (audience: Audience) => Promise<void>;
}

const KEY = "memorable.session";

type LoginReply = { token: string; user: UserInfo; release_stage?: number; must_change_password?: boolean };

/** Lưu phiên sau khi máy chủ cho đăng nhập (dùng chung cho đăng nhập thường và đăng nhập HRBP: cùng một dạng phản hồi). */
async function startSession(rd: LoginReply, email: string) {
  rd.user = normalizeUser(rd.user);
  setToken(rd.token);
  if (rd.release_stage === 1 || rd.release_stage === 2 || rd.release_stage === 3) {
    useReleaseStage.getState().setStageLocal(rd.release_stage);
  }
  localStorage.setItem(
    KEY,
    JSON.stringify({ token: rd.token, user: rd.user, at: Date.now(), mc: rd.must_change_password === true }),
  );
  deskApi().setConfig({ email });
  if (rd.must_change_password) { useAuth.setState({ user: rd.user, mustChange: true }); return; }
  useAuth.setState({ user: rd.user, mustChange: false });
  void api("POST", "/usage-events", { body: { event_type: "login" } }).catch(
    () => undefined,
  );
  await useAuth.getState().loadCatalog();
}

export const useAuth = create<AuthState>((set, get_) => ({
  user: null,
  ready: false,
  mustChange: false,
  spaces: [],
  tags: [],
  catalogState: 'loading',
  login: async (email, password) => {
    const rd = await api<LoginReply>("POST", "/user/login", { body: { email, password }, auth: false });
    await startSession(rd, email);
  },
  loginHrbp: async (kind, a, b) => {
    const rd = kind === 'otp'
      ? await api<LoginReply>("POST", "/auth/hrbp/otp/login", { body: { phone: a, otp: b }, auth: false })
      : await api<LoginReply>("POST", "/auth/hrbp/login", { body: { username: a, password: b }, auth: false });
    await startSession(rd, rd.user.email);
  },
  changePassword: async (current, next) => {
    const rd = await api<{ token: string }>("POST", "/user/change-password", { body: { current_password: current, new_password: next } });
    setToken(rd.token);
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) localStorage.setItem(KEY, JSON.stringify({ ...JSON.parse(raw), token: rd.token, at: Date.now(), mc: false }));
    } catch { /* bỏ qua */ }
    set({ mustChange: false });
    await get_().loadCatalog();
  },
  logout: (expired) => {
    setToken(null);
    localStorage.removeItem(KEY);
    if (!expired) { try { localStorage.removeItem('memorable.chat.u') } catch { /* bỏ qua */ } } // đăng xuất chủ động: xóa hội thoại lưu trên máy (máy dùng chung); hết phiên thì giữ để đăng nhập lại nối tiếp
    useReleaseStage.getState().setAdminPreview(null);
    set({ user: null, mustChange: false, spaces: [], tags: [], catalogState: 'loading' });
    if (expired)
      toast.warn(
        "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
      );
  },
  loadCatalog: async () => {
    if (!get_().spaces.length && !get_().tags.length) set({ catalogState: 'loading' });
    const [sp, tg] = await Promise.allSettled([
      get<Space[]>("/spaces"),
      get<Tag[]>("/tags"),
      useReleaseStage.getState().fetchStage(),
    ]);
    // Một trong hai danh sách lỗi (thường là 429): giữ danh sách cũ nếu có, đánh dấu lỗi để giao diện báo và cho thử lại
    const ok = sp.status === "fulfilled" && tg.status === "fulfilled";
    set({
      spaces: sp.status === "fulfilled" ? sp.value || [] : get_().spaces,
      tags: tg.status === "fulfilled" ? tg.value || [] : get_().tags,
      catalogState: ok ? "ok" : "error",
    });
  },
  setAudience: async (audience) => {
    const res = await api("PUT", "/user/audience", { body: { audience } });
    reportOnboarding(res, { self: true });
    const user = get_().user;
    if (!user) return;
    const next = { ...user, audience };
    set({ user: next });
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) localStorage.setItem(KEY, JSON.stringify({ ...JSON.parse(raw), user: next }));
    } catch {
      /* phiên lưu hỏng thì bỏ qua, lần sau đăng nhập lại */
    }
  },
}));

// Quyền đăng tải đi theo hồ sơ người dùng: cập nhật trước khi giao diện vẽ lại
useAuth.subscribe((st) => setCanUpload(st.user?.can_upload))

setUnauthorizedHandler(() => {
  if (useAuth.getState().user) useAuth.getState().logout(true);
});

/** Phiên còn hạn không: đọc thời hạn thật trong mã phiên (máy chủ có thể đặt 1 giờ hay 9 giờ); không đọc được thì coi là 55 phút. */
function sessionAlive(token: string, savedAt: number) {
  try {
    const b64 = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const exp = Number(JSON.parse(atob(b64)).exp);
    if (Number.isFinite(exp) && exp > 0) return exp * 1000 - Date.now() > 60 * 1000;
  } catch {
    /* mã phiên lạ: dùng mức mặc định bên dưới */
  }
  return Date.now() - savedAt < 55 * 60 * 1000;
}

/** Khôi phục phiên (token còn hạn 1 giờ) khi mở lại ứng dụng.
 * Có phiên lưu sẵn thì vào ngay bằng hồ sơ đã lưu và kiểm tra lại ở nền: máy chủ chậm hay trả 429 không làm trắng trang hay đăng xuất. */
export async function bootstrapAuth() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw) as { token: string; user: UserInfo; at: number; mc?: boolean };
      if (sessionAlive(s.token, s.at)) {
        setToken(s.token);
        useAuth.setState({ user: normalizeUser(s.user), mustChange: s.mc === true });
        // Cấp độ phát hành quyết định menu nên chờ tối đa 2,5 giây; hồ sơ và danh mục tải tiếp ở nền
        if (s.mc !== true) await Promise.race([useReleaseStage.getState().fetchStage(), new Promise((r) => setTimeout(r, 2500))]);
        void verifySession();
      } else localStorage.removeItem(KEY);
    }
  } catch {
    setToken(null);
    localStorage.removeItem(KEY);
  } finally {
    useAuth.setState({ ready: true });
  }
}

/** Lấy hồ sơ thật và danh mục ở nền. Chỉ khi máy chủ nói phiên không còn dùng được (401/403/404) mới đăng xuất. */
async function verifySession() {
  try {
    const me = await get<UserInfo & { must_change_password?: boolean }>("/user/profile");
    useAuth.setState({ user: normalizeUser(me), mustChange: me.must_change_password === true });
    if (me.must_change_password) return;
  } catch (e) {
    const dead = e instanceof ApiError && (e.status === 401 || e.status === 403 || e.status === 404);
    if (dead) {
      setToken(null);
      localStorage.removeItem(KEY);
      useAuth.setState({ user: null });
      return;
    }
    // Mất mạng, quá giới hạn hoặc máy chủ lỗi không có nghĩa là phiên hết hạn: giữ đăng nhập, bấm "Thử lại" ở dải báo sẽ kiểm tra lại
    profileStale = true;
  }
  await useAuth.getState().loadCatalog();
}
let profileStale = false;

// Bấm "Thử lại" ở dải "Hệ thống đang bận": tải lại hồ sơ/danh mục nếu lần trước lỗi
let lastTick = 0;
useApiBusy.subscribe((st) => {
  if (st.tick === lastTick) return;
  lastTick = st.tick;
  const a = useAuth.getState();
  if (!a.user) return;
  if (profileStale) { profileStale = false; void verifySession(); }
  else if (a.catalogState === "error") void a.loadCatalog();
});

export const spaceName = (id?: number) =>
  useAuth.getState().spaces.find((s) => s.id === id)?.name;
