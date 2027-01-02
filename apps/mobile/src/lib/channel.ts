/**
 * 安装包渠道（打包时决定，运行时不能改）：
 * - apk  ：官网下载的安装包。「充值」按钮打开 SoulFrame 充值网页（PayWay 付款）。
 * - play ：Google Play 上架版。不显示任何充值入口和充值链接（Google Play 政策）。
 * 打包命令见 eas.json：eas build -p android --profile apk / --profile play
 */
export type Channel = 'apk' | 'play';
export const CHANNEL: Channel = process.env.EXPO_PUBLIC_CHANNEL === 'play' ? 'play' : 'apk';
export const canRecharge = CHANNEL === 'apk';
