// MỘT CHỖ cấu hình giới hạn thời gian phía giao diện (trình duyệt). Đặt trong .env (MEMORABLE_*_SEC), build lại để áp dụng.
//  - Gọi thường (danh sách, lưu, xem): MEMORABLE_TIMEOUT_SEC, mặc định 30 giây.
//  - CÂU HỎI AI (hỏi đáp, Agent, nghiên cứu sâu, hỏi tài liệu, chuyên gia…): MEMORABLE_ASK_TIMEOUT_SEC, mặc định 0 = KHÔNG hủy vì lâu.
//    Người dùng tự bấm "Dừng"; máy chủ giữ hạn riêng (QUESTION_TIMEOUT_SECONDS 180 / DEEP_TIMEOUT_SECONDS 600, 0 = không giới hạn).
//  - Tải xuống / tải lên: MEMORABLE_DOWNLOAD_TIMEOUT_SEC (120) / MEMORABLE_UPLOAD_TIMEOUT_SEC (900).
// Mọi giá trị 0 = không giới hạn (riêng gọi thường: 0 hoặc thiếu = mặc định).
import { APP_CONFIG } from './appConfig'

/** Đường dẫn API là một câu hỏi AI. GIỮ KHỚP với QUESTION_PATH trong electron/appConfig.cjs */
const QUESTION_PATH = /^\/(ai\/|agents\/\d+\/chat|agents\/conversations|research|executive\/advisor|knowledge\/(compare|gap-drafts|ask)|knowledge-questions|field-experience|incidents\/explain|chat|tts\/?$)/
export const isQuestionPath = (path: string) => QUESTION_PATH.test(String(path || ''))

export const TIMEOUT_MS = APP_CONFIG.timeoutSec * 1000
export const ASK_TIMEOUT_MS = APP_CONFIG.askTimeoutSec * 1000
export const DOWNLOAD_TIMEOUT_MS = APP_CONFIG.downloadTimeoutSec * 1000
export const UPLOAD_TIMEOUT_MS = APP_CONFIG.uploadTimeoutSec * 1000

/** Giới hạn (ms) cho một lời gọi tới `path`; 0 = không giới hạn. `base` là hạn của loại lời gọi (mặc định gọi thường). */
export const timeoutFor = (path: string, base = TIMEOUT_MS) => (isQuestionPath(path) ? ASK_TIMEOUT_MS : base)
