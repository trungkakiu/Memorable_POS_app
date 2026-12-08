#!/usr/bin/env bash
# Triển khai giao diện Memorable trên máy chủ aaPanel. Chạy TRÊN MÁY CHỦ, do GitHub Actions gọi qua SSH.
# Sao lưu thư mục web → thay assets/, index.html, app-config.json… (giữ .user.ini, .well-known, 404/502.html)
# → kiểm trang trả 200, hỏng thì quay về bản cũ.
# Dùng: server-deploy-web.sh <đường dẫn memorable-web.tgz> <mã phiên bản>
set -euo pipefail
PKG="${1:?thiếu đường dẫn gói}"
REV="${2:-unknown}"
WEB=/www/wwwroot/kienthuc.traduoc.ai
STAMP=$(date +%Y%m%d-%H%M%S)
BK=/www/backup/memorable-auto-web-$STAMP
log() { echo "[$(date +%H:%M:%S)] $*"; }

log "Sao lưu giao diện vào $BK"
mkdir -p "$BK" && tar -czf "$BK/dist.tgz" -C "$WEB" . && echo "$REV" > "$BK/REVISION"

log "Thay giao diện ($REV)"
rm -rf "$WEB/assets"
tar -xzf "$PKG" -C "$WEB"
rm -f "$WEB/__qa_roles.json"
chown -R www:www "$WEB/assets" "$WEB/index.html" 2>/dev/null || true
echo "$REV" > "$WEB/REVISION.txt"

code=$(curl -s -o /dev/null -w '%{http_code}' -H 'Host: kienthuc.traduoc.ai' https://127.0.0.1/ -k || true)
if [ "$code" = "200" ] || curl -fsS -o /dev/null https://kienthuc.traduoc.ai/; then
  log "TRIỂN KHAI GIAO DIỆN XONG: $REV (sao lưu: $BK)"
else
  log "Trang không trả lời — QUAY VỀ bản cũ"
  rm -rf "$WEB/assets" && tar -xzf "$BK/dist.tgz" -C "$WEB"
  exit 1
fi
