#!/usr/bin/env bash
# 导出 SoulPlay 网页版（放在 soulframe.com.ai/play/）。
# 用法：bash scripts/export-web.sh <SoulFrame 仓库路径>
#   导出到 <SoulFrame>/apps/play-web/，接口走同一个网站的 /api/v1（SoulFrame 主进程，不跨域）。
#   然后在 SoulFrame 仓库提交 apps/play-web，服务器 update.sh 之后就生效。
set -euo pipefail
SF=${1:?"请给出 SoulFrame 仓库路径，例如 ../../../SoulFrame-AI-V2"}
OUT="$SF/apps/play-web"
cd "$(dirname "$0")/.."
rm -rf "$OUT"
EXPO_PUBLIC_API_BASE=/api/v1 EXPO_PUBLIC_CHANNEL=apk npx expo export --platform web --output-dir "$OUT"
printf '# SoulPlay 网页版（自动生成，不要手改）\n\n由 SoulPlay 仓库 `apps/mobile/scripts/export-web.sh` 导出。Nginx 把 soulframe.com.ai/play/ 指到这里（infra/nginx/soulplay-web.snippet）。\n' > "$OUT/README.md"
echo "✅ 已导出到 $OUT"
