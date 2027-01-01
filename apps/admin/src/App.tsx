/** 后台外壳：登录 → 左侧菜单（按权限显示，带红点）→ 各页面。路由用 #/页面 */
import { useCallback, useEffect, useState } from 'react';
import { api, getToken, setToken, UNAUTH_EVENT, type Me } from './lib/api';
import { useBadges } from './lib/badges';
import { LANGS, setLang, t, useLang, type Lang } from './i18n';
import { Login } from './pages/Login';
import { Overview } from './pages/Overview';
import { Settings } from './pages/Settings';
import { Users } from './pages/Users';
import { Audit } from './pages/Audit';

type Sec = 'overview' | 'settings' | 'users' | 'audit';
const MENU: { group: string; items: { id: Sec; perm?: string }[] }[] = [
  { group: 'nav.group.main', items: [{ id: 'overview' }] },
  { group: 'nav.group.system', items: [{ id: 'settings', perm: 'settings.manage' }, { id: 'users', perm: 'user.manage' }, { id: 'audit', perm: 'audit.view' }] },
];

const secOfHash = (): Sec => {
  const s = location.hash.replace(/^#\/?/, '').split('/')[0];
  return (['overview', 'settings', 'users', 'audit'] as Sec[]).includes(s as Sec) ? (s as Sec) : 'overview';
};

export function App() {
  const lang = useLang();
  const [me, setMe] = useState<Me | null>(null);
  const [checking, setChecking] = useState(!!getToken());
  const [sec, setSec] = useState<Sec>(secOfHash());
  const badges = useBadges(!!me);

  const signOut = useCallback(async (callServer = true) => {
    if (callServer) await api.post('/auth/logout').catch(() => {});
    setToken(null);
    setMe(null);
  }, []);

  useEffect(() => {
    if (!getToken()) return;
    api.get<Me>('/admin/me').then(setMe).catch(() => setToken(null)).finally(() => setChecking(false));
  }, []);
  useEffect(() => {
    const onUnauth = () => { setToken(null); setMe(null); };
    const onHash = () => setSec(secOfHash());
    window.addEventListener(UNAUTH_EVENT, onUnauth);
    window.addEventListener('hashchange', onHash);
    return () => { window.removeEventListener(UNAUTH_EVENT, onUnauth); window.removeEventListener('hashchange', onHash); };
  }, []);

  const langPicker = (
    <select className="lang" value={lang} onChange={(e) => setLang(e.target.value as Lang)} aria-label={t('common.language')}>
      {LANGS.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
    </select>
  );

  if (checking) return <div className="center muted">…</div>;
  if (!me) return <Login onLoggedIn={setMe} langPicker={langPicker} />;

  const can = (perm?: string) => !perm || me.perms.includes(perm);
  const visible = MENU.map((g) => ({ ...g, items: g.items.filter((i) => can(i.perm)) })).filter((g) => g.items.length);
  const current = visible.some((g) => g.items.some((i) => i.id === sec)) ? sec : 'overview';

  return (
    <div className="shell">
      <header className="top">
        <div className="brand">Soul<b>Play</b> <span className="muted">{t('app.admin')}</span></div>
        <div className="top-right">
          {langPicker}
          <span className="muted small">{me.email} · {me.roles.map((r) => t(`role.${r}`)).join(' / ')}</span>
          <button className="btn ghost small" onClick={() => signOut()}>{t('app.logout')}</button>
        </div>
      </header>
      <div className="layout">
        <nav className="nav">
          {visible.map((g) => (
            <div className="nav-group" key={g.group}>
              <div className="nav-title">{t(g.group)}</div>
              {g.items.map((i) => (
                <a key={i.id} href={`#/${i.id}`} className={`nav-item${current === i.id ? ' on' : ''}`}>
                  <span>{t(`nav.${i.id}`)}</span>
                  {!!badges.counts[i.id] && <i className="badge">{badges.counts[i.id] > 99 ? '99+' : badges.counts[i.id]}</i>}
                </a>
              ))}
            </div>
          ))}
        </nav>
        <main className="main">
          {current === 'overview' && <Overview me={me} />}
          {current === 'settings' && <Settings />}
          {current === 'users' && <Users me={me} />}
          {current === 'audit' && <Audit />}
        </main>
      </div>
    </div>
  );
}
