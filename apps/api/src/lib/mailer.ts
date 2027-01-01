/**
 * 发邮件：阿里云邮件推送（Direct Mail，新加坡）SingleSendMail，签名算法和 SoulFrame 相同。
 * 没配置时（本地开发）：不真正发送，验证码打印在服务器窗口；生产环境没配置则拒绝发送。
 */
import { createHmac, randomUUID } from 'node:crypto';
import { config, isProd } from '../config.ts';

export interface Mail { to: string; subject: string; text: string; html?: string }
type Log = { info: (o: object, msg: string) => void; error?: (o: object, msg: string) => void };

export const mailConfigured = () => !!(config.mail.ak && config.mail.sk && config.mail.account);

export class MailError extends Error {
  constructor(public code: string, message: string) { super(message); }
}

/** 阿里云 RPC 的百分号编码：除 A-Z a-z 0-9 - _ . ~ 外全部编码，空格为 %20 */
export const aliEncode = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

export function aliRpcSignature(method: 'GET' | 'POST', params: Record<string, string>, secret: string) {
  const canonical = Object.keys(params).sort().map((k) => `${aliEncode(k)}=${aliEncode(params[k])}`).join('&');
  const toSign = `${method}&${aliEncode('/')}&${aliEncode(canonical)}`;
  return createHmac('sha1', `${secret}&`).update(toSign).digest('base64');
}

async function singleSendMail(m: Mail) {
  const c = config.mail;
  const params: Record<string, string> = {
    Action: 'SingleSendMail', Version: '2015-11-23', Format: 'JSON', RegionId: c.region,
    AccessKeyId: c.ak, SignatureMethod: 'HMAC-SHA1', SignatureVersion: '1.0', SignatureNonce: randomUUID(),
    Timestamp: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
    AccountName: c.account, AddressType: '1', ReplyToAddress: 'false', FromAlias: c.fromAlias.slice(0, 14),
    ToAddress: m.to, Subject: m.subject.slice(0, 100), TextBody: m.text, ...(m.html ? { HtmlBody: m.html } : {}),
  };
  params.Signature = aliRpcSignature('POST', params, c.sk);
  const body = Object.entries(params).map(([k, v]) => `${aliEncode(k)}=${aliEncode(v)}`).join('&');
  const base = c.baseUrl || `https://dm.${c.region}.aliyuncs.com`;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 15_000);
  let res: Response;
  try {
    res = await fetch(`${base}/`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body, signal: ctl.signal });
  } catch (e) {
    throw new MailError((e as Error).name === 'AbortError' ? 'RequestTimeout' : 'NetworkError', (e as Error).message);
  } finally { clearTimeout(timer); }
  const text = await res.text();
  let out: { Code?: string; Message?: string; EnvId?: string } = {};
  try { out = JSON.parse(text); } catch { /* 非 JSON */ }
  if (!res.ok || (out.Code && !out.EnvId)) throw new MailError(out.Code ?? `HTTP_${res.status}`, out.Message ?? text.slice(0, 300));
}

export async function sendMail(m: Mail, log: Log) {
  if (mailConfigured()) {
    try { await singleSendMail(m); } catch (e) {
      const err = e as MailError;
      (log.error ?? log.info)({ to: m.to, code: err.code }, `邮件发送失败：${err.code} ${err.message}`);
      throw err;
    }
    return;
  }
  if (isProd) throw new MailError('NotConfigured', '生产环境没有配置邮件服务');
  log.info({ to: m.to }, `【开发模式·未真正发送】${m.subject}：${m.text}`);
}

// ---------------------------------------------------------------- 登录验证码邮件（高棉语 / 中文 / 英文）
export type MailLang = 'km' | 'zh' | 'en';
export const mailLang = (x: unknown): MailLang => (x === 'zh' || x === 'en' ? x : 'km');

const T: Record<MailLang, { subject: string; title: string; intro: string; valid: string; ignore: string }> = {
  km: {
    subject: 'លេខកូដចូលគណនី SoulPlay', title: 'លេខកូដចូលគណនីរបស់លោកអ្នក', intro: 'សូមបញ្ចូលលេខកូដខាងក្រោម ដើម្បីចូលគណនី៖',
    valid: 'លេខកូដនេះមានសុពលភាព 10 នាទី។ សូមកុំចែករំលែកលេខកូដនេះជាមួយអ្នកដទៃ។',
    ignore: 'ប្រសិនបើលោកអ្នកមិនបានស្នើសុំលេខកូដនេះទេ សូមរំលងអ៊ីមែលនេះ។',
  },
  zh: {
    subject: 'SoulPlay 登录验证码', title: '你的登录验证码', intro: '请输入下面的验证码完成登录：',
    valid: '验证码 10 分钟内有效，请勿告诉他人。', ignore: '如果这不是你本人的操作，请忽略这封邮件。',
  },
  en: {
    subject: 'Your SoulPlay sign-in code', title: 'Your sign-in code', intro: 'Enter this code to sign in:',
    valid: 'The code is valid for 10 minutes. Do not share it with anyone.', ignore: 'If you did not request this, you can ignore this email.',
  },
};

export function loginCodeMail(to: string, code: string, lang: MailLang): Mail {
  const t = T[lang];
  const html = `<!doctype html><html lang="${lang}"><body style="margin:0;background:#f4f2f7;font-family:Arial,'Noto Sans Khmer',sans-serif;color:#1d1a2b">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f2f7;padding:32px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:14px;overflow:hidden">
<tr><td style="background:#0b0b10;padding:22px 28px;color:#ffffff;font-size:20px;font-weight:bold">Soul<span style="color:#ff3d7f">Play</span></td></tr>
<tr><td style="padding:28px">
<div style="font-size:18px;font-weight:bold;margin-bottom:10px">${t.title}</div>
<div style="font-size:14px;line-height:1.7;color:#4b4760;margin-bottom:18px">${t.intro}</div>
<div style="font-size:34px;font-weight:bold;letter-spacing:8px;color:#ff3d7f;background:#fff0f5;border-radius:10px;padding:16px 0;text-align:center">${code}</div>
<div style="font-size:13px;line-height:1.7;color:#4b4760;margin-top:18px">${t.valid}</div>
<div style="font-size:13px;line-height:1.7;color:#8a8699;margin-top:8px">${t.ignore}</div>
</td></tr></table></td></tr></table></body></html>`;
  return { to, subject: t.subject, text: `${t.intro} ${code}. ${t.valid} ${t.ignore}`, html };
}
