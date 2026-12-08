'use strict'
// Cấu hình chung của ứng dụng, đọc từ một chỗ: tệp .env ở thư mục gốc dự án (xem .env.example).
// Thứ tự ưu tiên: biến môi trường của hệ điều hành > .env (khi chạy dev) > dist/app-config.json (bản cài, sinh lúc build) > mặc định dưới đây.
// Chỉ dùng Node thuần (không cần Electron) để các script build cũng dùng chung được.
const path = require('node:path')
const fs = require('node:fs')

const ROOT = path.join(__dirname, '..')

const DEFAULTS = {
  MEMORABLE_SERVER: 'https://khokienthuc.traduocvietnam.com',
  MEMORABLE_LEGACY_SERVERS: 'http://26.118.183.122:3001,https://memorable.clearlink.io.vn',
  MEMORABLE_DEV_SERVER: 'http://localhost:3001',
  MEMORABLE_TIMEOUT_SEC: '30',
  // Câu hỏi AI (hỏi đáp, Agent, nghiên cứu…): 0 = KHÔNG hủy phía trình duyệt vì lâu; người dùng tự bấm Dừng. Máy chủ giữ hạn riêng (QUESTION_/DEEP_TIMEOUT_SECONDS).
  MEMORABLE_ASK_TIMEOUT_SEC: '0',
  MEMORABLE_DOWNLOAD_TIMEOUT_SEC: '120',
  MEMORABLE_UPLOAD_TIMEOUT_SEC: '900',
  MEMORABLE_MAX_UPLOAD_MB: '25',
  MEMORABLE_MAX_AUDIO_MB: '25',
}

/** Đọc tệp dạng KEY=giá trị (bỏ dòng trống, dòng #, dấu nháy bao quanh) */
function parseEnvFile(file) {
  const out = {}
  let text
  try { text = fs.readFileSync(file, 'utf8') } catch { return out }
  for (const raw of text.replace(/^﻿/, '').split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const m = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line)
    if (!m) continue
    let v = m[2].trim()
    if (/^(["']).*\1$/.test(v)) v = v.slice(1, -1)
    else v = v.replace(/\s+#.*$/, '')
    out[m[1]] = v
  }
  return out
}

function readJson(file) { try { return JSON.parse(fs.readFileSync(file, 'utf8')) } catch { return {} } }

/** Toàn bộ giá trị (chuỗi) sau khi gộp các nguồn */
function loadRaw() {
  const baked = readJson(path.join(ROOT, 'dist', 'app-config.json'))
  const fromFile = parseEnvFile(path.join(ROOT, '.env'))
  const fromProcess = Object.fromEntries(Object.entries(process.env).filter(([k]) => k.startsWith('MEMORABLE_') || k === 'BACKEND_DIR'))
  return { ...DEFAULTS, ...baked, ...fromFile, ...fromProcess }
}

const trimUrl = (u) => String(u || '').trim().replace(/\/+$/, '')
const num = (v, d) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : d }
/** Giây cho phép 0 (= không giới hạn) */
const secOr = (v, d) => { const n = Number(v); return v !== undefined && v !== '' && Number.isFinite(n) && n >= 0 ? n : d }
/** Đường dẫn là một CÂU HỎI AI (chờ lâu được): dùng MEMORABLE_ASK_TIMEOUT_SEC thay cho hạn thường. Giữ khớp với src/lib/timeouts.ts */
const QUESTION_PATH = /^\/(ai\/|agents\/\d+\/chat|agents\/conversations|research|executive\/advisor|knowledge\/(compare|gap-drafts|ask)|knowledge-questions|field-experience|incidents\/explain|chat|tts\/?$)/
const isQuestionPath = (p) => QUESTION_PATH.test(String(p || ''))

function loadConfig() {
  const r = loadRaw()
  return {
    raw: r,
    server: trimUrl(r.MEMORABLE_SERVER) || DEFAULTS.MEMORABLE_SERVER,
    legacyServers: String(r.MEMORABLE_LEGACY_SERVERS || '').split(/[,\s]+/).map(trimUrl).filter(Boolean),
    devServer: trimUrl(r.MEMORABLE_DEV_SERVER),
    timeoutMs: num(r.MEMORABLE_TIMEOUT_SEC, 30) * 1000,
    askTimeoutMs: secOr(r.MEMORABLE_ASK_TIMEOUT_SEC, 0) * 1000,
    downloadTimeoutMs: num(r.MEMORABLE_DOWNLOAD_TIMEOUT_SEC, 120) * 1000,
    uploadTimeoutMs: num(r.MEMORABLE_UPLOAD_TIMEOUT_SEC, 900) * 1000,
    maxUploadBytes: num(r.MEMORABLE_MAX_UPLOAD_MB, 25) * 1024 * 1024,
    maxAudioBytes: num(r.MEMORABLE_MAX_AUDIO_MB, 25) * 1024 * 1024,
  }
}

/** Các giá trị MEMORABLE_* đưa vào bản build (không có bí mật) */
function publicValues() {
  const r = loadRaw()
  return Object.fromEntries(Object.entries(r).filter(([k]) => k.startsWith('MEMORABLE_')))
}

/**
 * Khóa bí mật (chỉ dùng trong tiến trình chính của Electron / script Node).
 * Đọc từ biến môi trường hệ điều hành hoặc .env; KHÔNG nằm trong publicValues(), nên không vào giao diện hay bản build.
 * Bản cài không chứa .env: cần đặt biến môi trường trên máy chạy, hoặc dùng khóa phía máy chủ.
 */
const SECRET_NAMES = ['ANTHROPIC_API_KEY']
function getSecret(name) {
  if (!SECRET_NAMES.includes(name)) throw new Error('Khóa không được khai báo: ' + name)
  const v = process.env[name] || parseEnvFile(path.join(ROOT, '.env'))[name] || ''
  return String(v).trim()
}

module.exports = { loadConfig, publicValues, getSecret, parseEnvFile, isQuestionPath, DEFAULTS, ROOT }
