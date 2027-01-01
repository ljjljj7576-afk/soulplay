# HANDOFF — SoulPlay（机器向上下文，写得密是故意的）
rev: 2027-01-01 · sync001（项目框架）· 读者：新会话的 Claude / 任何开发者
阅读顺序：§0 规则 → §1 环境 → §4 同步 → 和任务相关的章节。代码是事实，本文档可能滞后。产品方案见 docs/PLAN.md。
同步计数：**last used sync001; next sync002**（每次同步都要更新）

## 0. 规则（老板的要求，违反 = 失败）
R1 语言：回复老板一律中文。代码注释用中文。
R2 先确认：任何修改 / 问题 → 先用中文写出方案（具体文件 / 行为）→ 等老板明确同意 → 再改（"以后都是这样"）。纯问题 / 调研直接回答。
R3 多语言：App 所有文字进词典 `apps/mobile/src/i18n/{km,zh,en}.ts`，km 是基准（key 以 km.ts 为准），`node scripts/check-i18n.mjs` 检查。高棉语要礼貌（លោកអ្នក）、自然，不要照中文直译。后台（以后）同样三语。
R4 密钥：API Key / AK-SK / SSH / 密码 / PayWay 生产密钥 / 签名证书，绝不进聊天、代码、文档、记忆、提交。只在服务器 .env（老板自己填）。绝不读 .env（.env.example 可以）。非机密可以写：桶名、空间名、域名、广告位 ID、商户号、IP。
R5 安全：权限在服务端校验；价格公式 / 成本 / 分成规则只给后台；付费视频不可下载、不可解析（HLS 加密 + 签名 URL + 水印）；别人的资源返回 404（不暴露是否存在）；SoulPlay 内容不含 NSFW（商店上架要求），和 SoulFrame 的 NSFW 桶 / 密钥完全隔离。
R6 Claude 的限制：不碰服务器（没有 SSH，不要索取密钥 / 密码）；不替老板输入密码、验证码，不替老板同意条款；只读 `D:\AI-Director-Studio` 永不碰。
R7 包名 `ai.soulframe.soulplay` 上架后不能改。

## 1. 环境 / 拓扑
- 老板电脑（事实来源）：`D:\SoulPlay`（Windows）。桥接工具 `device_{list_dir,stage_files,commit_files}`。
- Claude 工作副本：`/home/claude/SoulPlay`（≤30 天会过期）；GitHub 克隆 `/home/claude/soulplay`。输出 `/mnt/user-data/outputs/soulplay-syncN/`。
- GIT：私有仓库 github.com/ljjljj7576-afk/soulplay，分支 main。
- 姊妹项目：SoulFrame AI V2（`D:\SoulFrame-AI-V2`，仓库 soulframe-ai-v2），账号以后互通；后台的交互和权限模型照搬 SoulFrame。
- 服务器：开发阶段和 SoulFrame 共用那台 BytePlus ECS（柔佛，2C4G，10M 带宽），独立进程（端口 8797）+ 独立数据库 `soulplay`；正式上线前单独买一台。视频流量绝不走服务器。
- 存储：火山视频点播新空间 `soulplay` + TOS 私有桶 `soulplay-assets`，都在 ap-southeast-1（柔佛），用单独子账号密钥（只授权这两个资源）。
- 域名：
  - `soulframe.com.ai/play/`：介绍、APK、网页版、协议；
  - `play-api.soulframe.com.ai`：接口，A 记录；
  - `play-cdn.soulframe.com.ai`：点播 CDN，CNAME + HTTPS；
  - `play-static.soulframe.com.ai`：TOS CDN，CNAME + HTTPS。
  - DNS 在 BytePlus DNS。
- 环境变量名（值只在 .env，见 apps/api/.env.example）：
  - NODE_ENV, API_HOST, API_PORT, DATABASE_URL, ALLOWED_ORIGINS, PUBLIC_BASE；
  - VOD_{ACCESS_KEY_ID, SECRET_ACCESS_KEY, REGION, SPACE, PLAY_DOMAIN, URL_AUTH_KEY}；
  - TOS_{ACCESS_KEY_ID, SECRET_ACCESS_KEY, REGION, ENDPOINT, BUCKET, CDN_DOMAIN}；
  - 测试用 SP_SKIP_ENV_FILE。

## 2. 架构
- Monorepo：
  - `apps/api`：Fastify5 + pg + zod + tsx，ESM，import 带 .ts；
  - `apps/mobile`：Expo SDK 58 + React Native 0.88 + Expo Router，路由在 `src/app/`；
  - `apps/admin`：以后加，Vite + React，沿用 SoulFrame 后台组件；
  - `docs/`。
- 接口前缀 `/api/v1`。错误 JSON `{error:{code,message_key,details}}`；zod 失败 → `VALIDATION` + `errors.fieldsHint` + details.fields（出错字段路径）。`ApiError` / `Err` 在 `src/errors.ts`。
- 数据库：`db.ts`（pool / q / one / tx，从 SoulFrame 拷贝）；迁移 `apps/api/migrations/NNN_*.sql`，由 `lib/migrate.ts` 执行（dev 启动自动跑；生产 `npm run db:migrate`，不存在会自动建库）。最新迁移 001。
- 跨站：带 Origin 的非 GET 请求只接受 ALLOWED_ORIGINS（App 原生请求没有 Origin）。
- **设置中心** `src/lib/settings.ts`：
  - 分组：languages / unlock / ads / store / creator / app，每组一行存在 `settings(key, value jsonb)`；
  - zod schema 带默认值，`getSetting` / `getAllSettings` 读取时补默认，坏数据退回默认，`putSetting` 校验后保存；
  - `publicConfig()` 给 App（不含 creator 分成，停用的套餐不下发）；
  - `GET /api/v1/config` 带 ETag（304）。
  - 加新设置 = 在 SettingsSchemas 加字段（带 default）→ App 端 `src/lib/config.tsx` 的 RemoteConfig / DEFAULT_CONFIG 同步。
- 内容表（001）：
  - `series`：标题 / 简介 jsonb 按语言存；status draft|pending|changes|approved|rejected|offline；审核员定的 free_episodes / episode_coins / full_coins / vip_included / rank_level（NULL = 用设置默认）；
  - `episodes`（series_id + idx 唯一，vod_vid）；
  - `episode_tracks`：多语言通道，kind subtitle|audio + lang + ref，每集每种每语言一条。
- App：
  - 根布局 `src/app/_layout.tsx`：字体 Noto Sans Khmer → ConfigProvider（缓存立即可用 + ETag 刷新 + 回前台刷新）→ I18nProvider（后台 enabled 语言 / 用户选择存 AsyncStorage `sp.lang` / 系统语言 / 默认 km）→ 低于 minVersion 显示强制更新页。
  - 标签页 `(tabs)`：index = 竖屏滑动 Feed；theater；me。
  - Feed（`features/feed/Feed.tsx`）：FlatList 分页，只有当前 ± 1 条创建播放器（expo-video），`withAds()` 按 ads.feedEvery 插广告位。现在用 `demo.ts` 演示数据（接上 /feed 后删除）。
  - 文字一律用 `components/Txt`（高棉文字体 + 1.6 倍行高）。
  - 接口地址 `app.json → extra.apiBase`，开发时用 EXPO_PUBLIC_API_BASE 覆盖。

## 3. 命令
- 接口：`cd apps/api && npm i && npm run dev`（8797）；测试 `DATABASE_URL=postgres://…/soulplay_test SP_SKIP_ENV_FILE=1 npx tsx --test test/api.test.ts`；类型检查 `npx tsc --noEmit`。
- App：`cd apps/mobile && npm i && npx expo start`（手机装 Expo Go 扫码；用到 Expo Go 不带的原生模块后改用开发版 / EAS 云编译）。类型检查 `npx tsc --noEmit`；词典检查 `node scripts/check-i18n.mjs`；打包验证 `npx expo export --platform android`。
- Claude 沙盒：装 Expo 包用 `EXPO_OFFLINE=1 npx expo install <pkg>`（api.expo.dev 访问不了）；eslint 自动配置也需要外网，跳过。

## 4. 同步流程（和 SoulFrame 一样）
1. 对比工作副本和克隆，列出改动文件（含新文件）。
2. 拷贝到 `/mnt/user-data/outputs/soulplay-syncNNN/`。
3. 老板电脑上已有的文件先 stage，和 git HEAD 比较（去掉 \r），确认老板没改过。
4. 用 `device_commit_files` 写入（已有文件带 expectedMtimeMs）。
5. 拷贝进克隆，提交并推送：`git add -A && git commit && git -c push.negotiate=true push`。
- 注意：桥接不允许往 D: 写 `.env*` 文件，`.env.example` 只在 GitHub 里有。

## 5. 待办（第一期顺序）
1. 账号（手机号 / Google / Facebook / SoulFrame 账号登录，会话）+ 后台框架（角色权限、红点、审计）+ 设置中心后台页面
2. 剧集接口（/feed、剧详情、分集播放地址签名）+ 点播上传转码回调
3. 解锁和钱包（金币、VIP、激励广告解锁、每日上限）+ Google 内购 + PayWay
4. 创作者申请、上传、审核（定价）
5. 收益记账（四个来源）+ 防刷 + 结算 + 提现
6. AdMob + 自营广告后台
7. 推送、数据看板

## 6. 开发日志
- **sync001**（2027-01-01）：项目框架。
  - apps/api：配置、错误、数据库和迁移（001：settings / series / episodes / episode_tracks）、设置中心、`/health`、`/config`（ETag）、跨站保护，测试 5 项通过。
  - apps/mobile：Expo Router 三个标签页、高棉语默认 + 中英词典、远程配置（缓存 + 刷新）、强制更新页、竖屏滑动 Feed（演示数据 + 广告位占位）、我的页（VIP / 金币档位来自后台配置、语言切换、协议链接）；tsc 干净，Android 打包通过。
  - docs：PLAN.md、HANDOFF.md。
