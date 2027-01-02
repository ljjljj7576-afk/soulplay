# HANDOFF — SoulPlay（机器向上下文，写得密是故意的）
rev: 2027-01-02 · sync004（App 全部页面 + 网页版 soulframe.com.ai/play/）· 读者：新会话的 Claude / 任何开发者
阅读顺序：§0 规则 → §1 环境 → §4 同步 → 和任务相关的章节。代码是事实，本文档可能滞后。产品方案见 docs/PLAN.md。
同步计数：**last used sync004; next sync005**（每次同步都要更新）

## 0. 规则（老板的要求，违反 = 失败）
R1 语言：回复老板一律中文。代码注释用中文。
R2 先确认：任何修改 / 问题 → 先用中文写出方案（具体文件 / 行为）→ 等老板明确同意 → 再改（"以后都是这样"）。纯问题 / 调研直接回答。
R3 多语言：App 所有文字进词典 `apps/mobile/src/i18n/{km,zh,en}.ts`，km 是基准（key 以 km.ts 为准），`node scripts/check-i18n.mjs` 检查。高棉语要礼貌（លោកអ្នក）、自然，不要照中文直译。后台在 SoulFrame 里，同样三语。错误提示的 key 和文字照抄 SoulFrame（apps/web/src/i18n），两边说法一致。
R4 密钥：API Key / AK-SK / SSH / 密码 / PayWay 生产密钥 / 签名证书，绝不进聊天、代码、文档、记忆、提交。只在服务器 .env（老板自己填）。绝不读 .env（.env.example 可以）。非机密可以写：桶名、空间名、域名、广告位 ID、商户号、IP。
R5 安全：权限在服务端校验；价格公式 / 成本 / 分成规则只给后台；付费视频不可下载、不可解析（HLS 加密 + 签名 URL + 水印）；别人的资源返回 404（不暴露是否存在）；SoulPlay 内容不含 NSFW（商店上架要求），和 SoulFrame 的 NSFW 桶 / 密钥完全隔离。
R6 Claude 的限制：不碰服务器（没有 SSH，不要索取密钥 / 密码）；不替老板输入密码、验证码，不替老板同意条款；只读 `D:\AI-Director-Studio` 永不碰。
R7 包名 `ai.soulframe.soulplay` 上架后不能改。
R8 创作者：发布前必须点「我已阅读并同意」《创作者协议》（不是默认同意），记录版本 / 时间 / IP / 设备；协议改版要重签。创作者必须实名（证件 + 手持照，人工审核），证件加密私有存放、只有审核员可看且每次查看记日志。侵权：投诉入口 + 先下架冻结收益 + 申诉 + 追回，协议里创作者担责并赔偿；发布即授予平台全球、免费、非独家的分发 / 推广 / 翻译配音 / 广告变现许可（版权仍归创作者）。协议草案（中文）：https://claude.ai/artifact/7AESpNPcKNUWQjdfftsL2w ，上线前须柬埔寨律师审核，再出英文 / 高棉语版。
R9 钱：和 SoulFrame 同一个钱包（积分，1 积分 = 0.01 美元）。短剧只能用 paid（充值）+ earnings（收益）；bonus（赠送）只能在 SoulFrame 生成视频。充值：官网 APK 版打开 SoulFrame 充值网页；**Google Play 版不能出现任何充值入口、链接或提示文字**（`lib/channel.ts` 的 canRecharge）。

## 1. 环境 / 拓扑
- 老板电脑（事实来源）：`D:\SoulPlay`（Windows）。桥接工具 `device_{list_dir,stage_files,commit_files}`。
- Claude 工作副本：`/home/claude/SoulPlay`（≤30 天会过期）；GitHub 克隆 `/home/claude/soulplay`。输出 `/mnt/user-data/outputs/soulplay-syncN/`。
- GIT：私有仓库 github.com/ljjljj7576-afk/soulplay，分支 main。
- **后端在 SoulFrame 里**（`D:\SoulFrame-AI-V2`，仓库 soulframe-ai-v2，见它的 docs/HANDOFF.md「SoulPlay backend in SoulFrame」）。本仓库只有 App + 文档。sync001–002 做的独立 apps/api、apps/admin 在 sync003 删除（git 历史里还有）。
- 服务器：SoulFrame 那台 BytePlus ECS（柔佛，145.223.167.103）。同一套 SoulFrame 代码用 `SERVICE_ROLE=play` 再跑一个进程给 App（端口 8788，只开放 `/api/v1/(play|auth|me|wallets|notifications)`，其他 404），已上线（SoulFrame sync175）。正式公开上线前换第二台服务器 + 托管 PostgreSQL。视频流量绝不走服务器。
- 存储：火山视频点播空间 `soulplay` + TOS 私有桶 `soulplay-assets`，都在 ap-southeast-1（柔佛），用单独子账号密钥（只授权这两个资源）。
- 域名（DNS 在 BytePlus DNS）：
  - `soulframe.com.ai/play/`：**网页版**（本仓库 Expo 网页导出，放在 SoulFrame 仓库 `apps/play-web`，接口走同站 `/api/v1`）。用户协议 / 隐私政策页还没做（上架 Google Play 前必须有）；
  - `play-api.soulframe.com.ai`：App 接口，A 记录 → 145.223.167.103（已加）；
  - `play-cdn.soulframe.com.ai`：点播 CDN，CNAME 已解析，DigiCert 证书已绑定（到期 2027-07-18）；点播控制台要配：协议 HTTPS、URL 鉴权 A 型（打开 M3U8 分片鉴权）、响应头 `Access-Control-Allow-Origin: https://soulframe.com.ai`（电脑浏览器用 hls.js 要跨域）。播放地址由服务端 GetPlayInfo 拿，点播自动签名；
  - `play-static`：暂不做（封面字幕走接口签名直连私有桶）。

## 2. 架构（App：apps/mobile）
- Expo SDK 58 + React Native 0.88 + Expo Router，路由在 `src/app/`。
- 接口：`lib/api.ts`，地址 `app.json → extra.apiBase`（`https://play-api.soulframe.com.ai/api/v1`），开发 / 预览用 EXPO_PUBLIC_API_BASE 覆盖。所有请求带 `Authorization: Bearer <token>`。错误 JSON `{error:{code,message_key,details}}`（SoulFrame 格式），details 里的 left / sec 会填进提示。
- 渠道：`lib/channel.ts`，打包时由 `EXPO_PUBLIC_CHANNEL` 决定（eas.json 两个 profile：`apk` 出 APK、`play` 出 AAB）。
- 远程配置：`lib/config.tsx` 读 SoulFrame `GET /play/config`（ETag；缓存 key `sp.config.v2`；回前台刷新）。字段和 SoulFrame `apps/api/src/lib/playSettings.ts` 的 publicPlayConfig 一致：languages / unlock（defaultEpisodeCredits…）/ ads / vip.plans（credits）/ app（rechargeUrl…）。SoulFrame 加字段 → 这里的 RemoteConfig / DEFAULT_CONFIG 同步。后台：SoulFrame 管理控制台「SoulPlay 短剧 → SoulPlay 设置」。
- 登录：`src/app/login.tsx`（模态页，邮箱 → 6 位码，60 秒重发，开发模式服务器返回 devCode 自动填）；`lib/session.tsx`：POST `/auth/email-login` {email, code, client:'app'} → accessToken；凭证存 `lib/tokenStore.ts`（手机 expo-secure-store `sp.token`；网页版 sessionStorage）；启动 GET /me，只有 401 才清凭证；GET /wallets 取余额，回前台刷新；改昵称 PATCH /me/profile {displayName}。App 令牌不能进 SoulFrame 后台（服务端限制）。
- 根布局 `src/app/_layout.tsx`：字体 Noto Sans Khmer → (网页版电脑上居中最宽 480：Frame / lib/layout.ts useAppSize) → ConfigProvider → I18nProvider（后台 enabled 语言；用户选择存 AsyncStorage `sp.lang`；没选过一律用后台默认 km，**不跟系统语言**——柬埔寨很多手机系统是英文）→ 强制更新页 → SessionProvider → PrefsProvider（播放设置，`lib/prefs.tsx`，AsyncStorage `sp.prefs.v1`：清晰度 auto/360p/540p/720p，auto = 省流量 540P 否则 720P；省流量；跳过片头片尾；倍速）。
- 接口封装 `lib/play.ts`（SoulFrame routes/play.ts，见 SoulFrame HANDOFF「SoulPlay viewer side」）：feed / theater / list / series / play / progress / favorite / like / history / removeHistory / favorites / likes；useLoad、usePaged、compact（万 / ម៉ឺន / K）。
- 页面：`(tabs)/index` = `features/feed/Feed.tsx`（顶部 追剧 / 各分类（config.categories）/ 推荐，每个是竖屏一屏一部剧，`FeedCard`：右侧追剧 / 点赞 / 分享 / 选集，左下榜单 / 剧名 / 标签 / 简介 / AI 标注，底部「看完整剧」）；`(tabs)/theater`（横幅、热播 / 新剧 / 追剧榜、分类网格）；`(tabs)/me`（账号、可用积分、VIP 未开通、充值（只 APK）、语言入口、历史（全部 / 未看完 / 已看完 + 管理删除）/ 追剧 / 点赞）；`watch/[id]?ep&t`（一部剧所有集上下滑，看完自动下一集，顶部返回 / 剧名 / 设置，右侧追剧 / 点赞 / 分享 / 横版全屏，底部选集 + 倍速 / 清晰度，睡眠定时）；`series/[id]`（详情）；`search?category`；`language`；`login`。
- 播放：`features/player/PlayerCore.tsx`（一集：封面 → /play 地址 → Video；点按暂停、长按 2 倍速、可拖进度条、跳过片头片尾、登录后每 10 秒报进度、start 计播放、锁定集显示「即将开放」、saveHistory=false 时只计播放）；`Video.tsx`（expo-video）/ `Video.web.tsx`（浏览器原生 HLS，否则 hls.js；不让有声自动播放时先静音并提示点一下开声音）。面板 `features/watch/EpisodeSheet.tsx`（30 集一段）、`SettingsSheet.tsx`。图标 `components/Icon.tsx`（react-native-svg），`Cover`、`Sheet`、`Fade`（叠横条的渐变遮罩）。
- 广告位（ads.feedEvery）这一期没接 AdMob，首页暂不插广告。
- 文字一律用 `components/Txt`（高棉文字体 + 1.6 倍行高）。

## 3. 命令
- 网页版：`bash apps/mobile/scripts/export-web.sh <SoulFrame 仓库路径>` → 导出到 SoulFrame `apps/play-web`，在 SoulFrame 提交，服务器 update.sh 后生效（第一次会自动给 Nginx 加 /play/）。
- App：`cd apps/mobile && npm install --legacy-peer-deps && npx expo start`（手机装 Expo Go 扫码；用到 Expo Go 不带的原生模块后改用开发版 / EAS 云编译）。类型检查 `npx tsc --noEmit`；词典检查 `node scripts/check-i18n.mjs`；打包验证 `npx expo export --platform android`。
- 打包：官网 APK `npx eas-cli@latest build -p android --profile apk`；Google Play `npx eas-cli@latest build -p android --profile play`。
- 本地连真接口：先按 SoulFrame 文档启动 SoulFrame API（可加 `SERVICE_ROLE=play` 模拟 play-api），再 `EXPO_PUBLIC_API_BASE=http://<电脑IP>:8787/api/v1 npx expo start`。网页版依赖 react-dom / react-native-web / hls.js 已在 package.json；网页请求带 Origin，本地预览要把地址加进 SoulFrame 的 ALLOWED_ORIGINS。Claude 的本地端到端预览：/tmp/spprev/run.mts（真 API + 假火山 + 本地 HLS + 同源网关 :9500/play/）+ Playwright 脚本 t3.mjs。
- Claude 沙盒：装 Expo 包用 `EXPO_OFFLINE=1 npx expo install <pkg>`（api.expo.dev 访问不了）；`@expo/agent-cli lint` 也要外网，跳过。

## 4. 同步流程（和 SoulFrame 一样）
1. 对比工作副本和克隆，列出改动文件（含新文件、删除的文件）。
2. 拷贝到 `/mnt/user-data/outputs/soulplay-syncNNN/`。
3. 老板电脑上已有的文件先 stage，和 git HEAD 比较（去掉 \r），确认老板没改过。
4. 用 `device_commit_files` 写入（已有文件带 expectedMtimeMs）。桥接不能删文件：要删的文件告诉老板手动删。
5. 拷贝进克隆，提交并推送：`git add -A && git commit && git -c push.negotiate=true push`。
- 注意：桥接不允许往 D: 写 `.env*` / `.npmrc`。

## 5. 待办（第一期顺序；后端都写在 SoulFrame）
1. ~~账号 + 设置中心~~（SoulFrame sync173 + 本仓库 sync003）。待接：Google / Facebook 登录（老板先建应用拿客户端 ID）。
2. ~~play-api 独立进程~~（SoulFrame sync175）。
3. ~~剧集管理 + 转码~~（SoulFrame sync176）、~~观众接口 + App 全部页面 + 网页版~~（SoulFrame sync177 + 本仓库 sync004）。待老板实测：真实视频上传 → 转码 → 手机 / 电脑播放。
4. 解锁和 VIP（积分扣款只扣 paid + earnings、激励广告解锁、每日上限）。
5. 创作者申请（实名 + 协议签署记录）、上传、审核（定价）、侵权投诉（见 R8）。
6. 收益记账（四个来源）+ 防刷 + 结算（并入 SoulFrame 收益钱包和提现）。
7. AdMob + 自营广告后台。
8. 官网 `/play/` 现在是网页版；还要做：APK 下载、用户协议、隐私政策、创作者协议页面。
9. 推送、数据看板。

## 6. 开发日志
- **sync001**（2027-01-01）：项目框架（独立 apps/api、App 三个标签页、高棉语默认 + 中英词典、远程配置、强制更新页、竖屏 Feed 演示、我的页）。
- **sync002**（2027-01-01）：独立账号系统 + 独立后台 apps/admin（sync003 已删除，功能并入 SoulFrame）。基础设施（老板在 BytePlus 完成）：DNS `play-api` A 记录、`play-cdn` CNAME、DigiCert 证书。
- **sync003**（2027-01-02）：老板决定 SoulPlay 是 SoulFrame 的功能模块（同账号、同钱包、同后台）。
  - 删除 apps/api、apps/admin。
  - App：接口改为 SoulFrame（`/play/config`、`/auth/email-login` client=app、`/me`、`/wallets`、`/me/profile`）；新增 lib/channel.ts + eas.json（apk / play 两种包）、lib/tokenStore.ts；「我的」显示可用积分（充值 + 收益）、赠送积分说明、充值按钮（只 APK 版，打开 `rechargeUrl`）、VIP 积分价；错误提示换成 SoulFrame 的 key 和文字。
  - 验证：tsc、词典（61 key × 3）通过；网页预览连本地真 SoulFrame API（SERVICE_ROLE=play）实测登录 → 余额 1,550（1,200 + 350，不含赠送 500）→ 重开保持登录；Play 版确认没有充值按钮和提示；高棉语 / 中文 / 英文界面正常。
  - SoulFrame 同步改动（SoulFrame sync174）：play 进程放行 `/wallets`。
- **sync004**（2027-01-02）：老板「先全部做好，再统一测试」。
  - App 全部页面按设计稿（见 §2）：首页刷剧（追剧 / AI 真人剧 / AI 漫剧 / 推荐）、看剧页、选集面板、播放设置、剧详情、剧场（横幅 + 三个榜单 + 分类）、搜索、我的（历史 / 追剧 / 点赞）、语言设置。删 demo.ts。
  - 新依赖：react-native-svg（图标，Expo 自带模块）、hls.js + react-dom + react-native-web（网页版）。app.json：web.output single、experiments.baseUrl `/play`。
  - 语言：默认 km，不跟系统语言；后台默认开启 km / zh / en（SoulFrame play.languages）。
  - 网页版：`scripts/export-web.sh` 导出到 SoulFrame `apps/play-web`，电脑上居中 480 宽。
  - 验证：tsc、词典 135 key × 3；本地端到端（真 SoulFrame API + 假点播 + 本地 HLS 三档）Playwright 手机 / 电脑尺寸：刷剧自动播放、暂停、下滑、选集、锁定集、追剧 / 点赞、看剧页、设置、详情、剧场、我的、追剧 tab 接着上次第 2 集 13 秒、搜索，中 / 高棉两种语言，无报错。
  - SoulFrame 同步改动：sync177（观众接口、迁移 062 / 063、网页版和 Nginx、官网 SoulPlay 改 LIVE）。
