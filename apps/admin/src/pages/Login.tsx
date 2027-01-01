/** 后台登录：邮箱验证码（只有后台人员能登录） */
import { useEffect, useState, type ReactNode } from 'react';
import { api, ApiError, setToken, type Me } from '../lib/api';
import { t, useLang } from '../i18n';

export function Login({ onLoggedIn, langPicker }: { onLoggedIn: (m: Me) => void; langPicker: ReactNode }) {
  const lang = useLang();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [wait, setWait] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  const msg = (e: unknown) => (e instanceof ApiError ? t(e.messageKey, { left: String(e.details?.left ?? '') }) : t('errors.internal'));

  const send = async () => {
    setBusy(true); setErr('');
    try {
      const r = await api.post<{ devCode?: string }>('/auth/email-code', { email: email.trim(), lang });
      setSent(true); setWait(60);
      if (r.devCode) setCode(r.devCode);
    } catch (e) { setErr(msg(e)); } finally { setBusy(false); }
  };

  const login = async () => {
    setBusy(true); setErr('');
    try {
      const r = await api.post<{ token: string; me: Me }>('/auth/email-login', { email: email.trim(), code, client: 'admin', device: navigator.userAgent.slice(0, 200) });
      setToken(r.token);
      onLoggedIn(r.me);
    } catch (e) { setErr(msg(e)); } finally { setBusy(false); }
  };

  return (
    <div className="login-wrap">
      <div className="login-lang">{langPicker}</div>
      <form className="card login" onSubmit={(e) => { e.preventDefault(); if (sent) login(); else send(); }}>
        <div className="brand big">Soul<b>Play</b></div>
        <div className="muted">{t('login.title')}</div>
        <label className="field">
          <span>{t('login.email')}</span>
          <input type="email" required value={email} disabled={sent || busy} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
        </label>
        {sent && (
          <label className="field">
            <span>{t('login.code')}</span>
            <input inputMode="numeric" pattern="\d{6}" maxLength={6} required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} autoComplete="one-time-code" autoFocus />
          </label>
        )}
        {!!err && <div className="error">{err}</div>}
        <button className="btn" disabled={busy}>{sent ? t('login.submit') : t('login.send')}</button>
        {sent && (
          <div className="row between small">
            <button type="button" className="link" onClick={() => { setSent(false); setCode(''); }}>{t('login.changeEmail')}</button>
            <button type="button" className="link" disabled={wait > 0 || busy} onClick={send}>{wait > 0 ? t('login.resendIn', { s: wait }) : t('login.resend')}</button>
          </div>
        )}
        <div className="muted small">{t('login.staffOnly')}</div>
      </form>
    </div>
  );
}
