# HANDOFF — SoulPlay（机器向上下文，写得密是故意的）
rev: 2027-01-01 · sync002（账号 + 后台框架 + 设置中心后台）· 读者：新会话的 Claude / 任何开发者
阅读顺序：§0 规则 → §1 环境 → §4 同步 → 和任务相关的章节。代码是事实，本文档可能滞后。产品方案见 docs/PLAN.md。
同步计数：**last used sync002; next sync003**（每次同步都要更新）

## 0. 规则（老板的要求，违反 = 失败）
R1 语言：回复老板一律中文。代码注释用中文。
R2 先确认：任何修改 / 问题 → 先用中文写出方案（具体文件 / 行为）→ 等老板明确同意 → 再改（"以后都是这样"）。纯问题 / 调研直接回答。
R3 多语言：App 所有文字进词典 `apps/mobile/src/i18n/{km,zh,en}.ts`，km 是基准（key 以 km.ts 为准），`node scripts/check-i18n.mjs` 检查。高棉语要礼貌（លោកអ្នក）、自然，不要照中文直译。后台（以后）同样三语。
R4 密钥：API Key / AK-SK / SSH / 密码 / PayWay 生产密钥 / 签名证书，绝不进聊天、代码、文档、记忆、提交。只在服务器 .env（老板自己填）。绝不读 .env（.env.example 可以）。非机密可以写：桶名、空间名、域名、广告位 ID、商户号、IP。
R5 安全：权限在服务端校验；价格公式 / 成本 / 分成规则只给后台；付费视频不可下载、不可解析（HLS 加密 + 签名 URL + 水印）；别人的资源返回 404（不暴露是否存在）；SoulPlay 内容不含 NSFW（商店上架要求），和 SoulFrame 的 NSFW 桶 / 密钥完全隔离。
R6 Claude 的限制：不碰服务器（没有 SSH，不要索取密钥 / 密码）；不替老板输入密码、验证码，不替老板同意条款；只读 `D:\AI-Director-Studio` 永不碰。
R7 包名 `ai.soulframe.soulplay` 上架后不能改。
R8 创作者：发布前必须点「我已阅读并同意」《创作者协议》（不是默认同意），记录版本 / 时间 / IP / 设备；协议改版要重签。创作者必须实名（证件 + 手持照，人工审核），证件加密私有存放、只有审核员可看且每次查看记日志。侵权：投诉入口 + 先下架冻结收益 + 申诉 + 追回，协议里创作者担责并赔偿；发布即授予平台全球、免费、非独家的分发 / 推广 / 翻译配音 / 广告变现许可（版权仍归创作者）。协议草案（中文）：https://claude.ai/artifact/7AESpNPcKNUWQjdfftsL2w ，上线前须柬埔寨律师审核，再出英文 / 高棉语版。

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
  - SESSION_DAYS, ADMIN_SESSION_HOURS, BOOTSTRAP_ADMIN_EMAILS（老板邮箱 ljjljj7576@gmail.com）, DEV_SHOW_CODES；
  - 邮件（和 SoulFrame 共用阿里云邮件推送，发信域名 mail.soulframe.com.ai）：ALIBABA_CLOUD_ACCESS_KEY_ID / SECRET, DM_ACCOUNT_NAME, DM_FROM_ALIAS, DM_REGION, DM_BASE_URL；
  - 测试用 SP_SKIP_ENV_FILE。

## 2. 架构
- Monorepo：
  - `apps/api`：Fastify5 + pg + zod + tsx，ESM，import 带 .ts；
  - `apps/mobile`：Expo SDK 58 + React Native 0.88 + Expo Router，路由在 `src/app/`；
  - `apps/admin`：后台网页（Vite 6 + React 19），正式地址 soulframe.com.ai/play/admin/，开发端口 5183（/api 代理到 8797）；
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
- 账号（002）：users（email 小写唯一、nickname、lang、status active|blocked）、sessions（只存凭证 SHA-256；client app|admin|web；App 30 天、后台 12 小时）、email_codes（6 位，10 分钟，错 5 次作废；同邮箱 60 秒 1 次 / 小时 10 次，同 IP 小时 30 次）、user_roles、audit_log（只增不改）。
  - 接口：POST /auth/email-code（开发模式没配邮件返回 devCode）、POST /auth/email-login {email, code, client, device?, lang?} → {token, me}（client=admin：必须有角色；陌生邮箱不建号；BOOTSTRAP_ADMIN_EMAILS 首次登录授超管并记审计）、POST /auth/logout、GET/PATCH /me（nickname, lang）。
  - 鉴权：`lib/auth.ts` currentUser / requireUser / requireStaff（必须后台会话 + 有角色）/ requirePerm(perm) / audit()。所有请求用 Authorization: Bearer。
  - 角色权限 `lib/perms.ts`（后台 apps/admin 里有一份同样的 canGrant）：superadmin 全部；admin = 除 finance.manage；reviewer = content.review / creator.review / complaint.manage；finance = finance.manage / audit.view；operator = ads.manage / ops.manage。超管、管理员只能由超管授予；不能去掉自己的超管；至少留一个超管；角色全收回 → 后台会话立即失效；封禁要写原因、封禁后全部会话失效、不能封禁比自己高的人。
  - 后台接口 `routes/admin.ts`（前缀 /api/v1/admin）：me、badges（BADGES 数组：sec + perm + 计数 SQL，以后每个模块加一行）、GET settings（含每组最后修改人和时间）、PUT settings/:key（advisory lock + 字段级 diff 记审计，没改动不记）、GET users（q / staff=1 / page）、PUT users/:id/roles、PUT users/:id/status、GET audit（action 前缀筛选）。
- 后台网页（apps/admin）：`App.tsx` 外壳（#/overview|settings|users|audit，按权限显示菜单 + 红点 `lib/badges.ts` 20 秒一次）；`pages/Settings.tsx` 6 个标签各自保存，服务端 details.fields 对应输入框标红，比例按百分比显示；`pages/Users.tsx`；`pages/Audit.tsx`（diff 显示为「字段: 旧 → 新」）。三语 `src/i18n/{zh,en,km}.ts`，zh 为基准，`node scripts/check-i18n.mjs`；语言存 localStorage sp.admin.lang。凭证存 localStorage sp.admin.token，401 自动回登录页。
- App：
  - 登录：`src/app/login.tsx`（模态页，邮箱 → 6 位码，60 秒重发，开发模式自动填码）；`lib/session.tsx`（凭证存 expo-secure-store `sp.token`，启动时 GET /me，只有 401 才清凭证）；「我的」登录后显示邮箱 / 昵称 / 退出，切语言同步 PATCH /me。
  - 根布局 `src/app/_layout.tsx`：字体 Noto Sans Khmer → ConfigProvider（缓存立即可用 + ETag 刷新 + 回前台刷新）→ I18nProvider（后台 enabled 语言 / 用户选择存 AsyncStorage `sp.lang` / 系统语言 / 默认 km）→ 低于 minVersion 显示强制更新页。
  - 标签页 `(tabs)`：index = 竖屏滑动 Feed；theater；me。
  - Feed（`features/feed/Feed.tsx`）：FlatList 分页，只有当前 ± 1 条创建播放器（expo-video），`withAds()` 按 ads.feedEvery 插广告位。现在用 `demo.ts` 演示数据（接上 /feed 后删除）。
  - 文字一律用 `components/Txt`（高棉文字体 + 1.6 倍行高）。
  - 接口地址 `app.json → extra.apiBase`，开发时用 EXPO_PUBLIC_API_BASE 覆盖。

## 3. 命令
- 接口：`cd apps/api && npm i && npm run dev`（8797）；测试 `DATABASE_URL=postgres://…/soulplay_test SP_SKIP_ENV_FILE=1 BOOTSTRAP_ADMIN_EMAILS=boss@test.local npx tsx --test test/api.test.ts`（测试里 login() 会先删该邮箱旧验证码，绕开 60 秒限制）；类型检查 `npx tsc --noEmit`。
- 后台：`cd apps/admin && npm i && npm run dev`（http://localhost:5183/play/admin/ ，先启动接口）；检查 `npx tsc --noEmit`、`node scripts/check-i18n.mjs`、`npx vite build`。
- App：`cd apps/mobile && npm i && npx expo start`（apps/mobile/.npmrc 设了 legacy-peer-deps，Expo 58 的 react-dom 可选依赖会冲突；桥接不允许往 D: 写 .npmrc，D: 上没有它时用 `npm install --legacy-peer-deps`）（手机装 Expo Go 扫码；用到 Expo Go 不带的原生模块后改用开发版 / EAS 云编译）。类型检查 `npx tsc --noEmit`；词典检查 `node scripts/check-i18n.mjs`；打包验证 `npx expo export --platform android`。
- Claude 沙盒：装 Expo 包用 `EXPO_OFFLINE=1 npx expo install <pkg>`（api.expo.dev 访问不了）；eslint 自动配置也需要外网，跳过。

## 4. 同步流程（和 SoulFrame 一样）
1. 对比工作副本和克隆，列出改动文件（含新文件）。
2. 拷贝到 `/mnt/user-data/outputs/soulplay-syncNNN/`。
3. 老板电脑上已有的文件先 stage，和 git HEAD 比较（去掉 \r），确认老板没改过。
4. 用 `device_commit_files` 写入（已有文件带 expectedMtimeMs）。
5. 拷贝进克隆，提交并推送：`git add -A && git commit && git -c push.negotiate=true push`。
- 注意：桥接不允许往 D: 写 `.env*` 文件，`.env.example` 只在 GitHub 里有。

## 5. 待办（第一期顺序）
1. ~~账号（邮箱验证码）+ 后台框架 + 设置中心后台~~（sync002 完成）。待接：Google / Facebook 登录（老板先建应用拿客户端 ID）、手机号短信（以后）、SoulFrame 账号互通
2. 剧集接口（/feed、剧详情、分集播放地址签名）+ 点播上传转码回调
3. 解锁和钱包（金币、VIP、激励广告解锁、每日上限）+ Google 内购 + PayWay
4. 创作者申请（实名 + 协议签署记录）、上传、审核（定价）、侵权投诉（见 R8）
5. 收益记账（四个来源）+ 防刷 + 结算 + 提现
6. AdMob + 自营广告后台
7. 推送、数据看板

## 6. 开发日志
- **sync001**（2027-01-01）：项目框架。
  - apps/api：配置、错误、数据库和迁移（001：settings / series / episodes / episode_tracks）、设置中心、`/health`、`/config`（ETag）、跨站保护，测试 5 项通过。
  - apps/mobile：Expo Router 三个标签页、高棉语默认 + 中英词典、远程配置（缓存 + 刷新）、强制更新页、竖屏滑动 Feed（演示数据 + 广告位占位）、我的页（VIP / 金币档位来自后台配置、语言切换、协议链接）；tsc 干净，Android 打包通过。
  - docs：PLAN.md、HANDOFF.md。
- **sync002**（2027-01-01）：账号 + 后台框架 + 设置中心后台。
  - api：迁移 002；邮箱验证码登录（阿里云邮件，三语邮件模板，高棉语默认）、会话哈希、角色权限、后台接口（设置 / 用户角色 / 封禁 / 审计 / 红点框架）；测试 7 项通过。
  - admin：新建后台网页（三语、深色、和 SoulFrame 一样的左菜单 + 红点），设置中心 6 个标签、用户与角色、审计日志；tsc / 词典 / 打包通过，浏览器实测登录、保存、标红、审计、高棉语界面无报错。
  - mobile：登录页、登录状态（加密存储）、「我的」登录 / 退出 / 语言同步；tsc / 词典 / Android 打包通过。
  - 基础设施（老板在 BytePlus 完成）：DNS `play-api` A 记录、`play-cdn` CNAME（点播空间 soulplay，加速区域港澳台及海外，CNAME 已解析成功）；证书中心已下单 DigiCert RapidSSL DV 单域名 `play-cdn.soulframe.com.ai`（199 天，约每半年续一次，DNS 验证记录已自动添加，等签发）→ 签发后：点播域名管理「SSL 证书」列配置 + 空间「域名设置」协议改 https；URL 鉴权等接口写好再开。`play-static` 暂不做（封面字幕先走接口签名直连私有桶）。
