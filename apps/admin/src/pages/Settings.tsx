/**
 * 设置中心：6 个标签，每个标签单独保存（PUT /admin/settings/:key）。
 * 保存失败时，服务端返回出错字段（details.fields），对应输入框标红。
 * 比例在界面上按百分比显示，保存时换回 0–1。
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, ApiError } from '../lib/api';
import { t, useLang } from '../i18n';

type Obj = Record<string, unknown>;
type Localized = Record<string, string>;
type Vip = { id: string; days: number; usd: number; name: Localized; storeProductId: string; enabled: boolean };
type Pack = { id: string; coins: number; bonus: number; usd: number; storeProductId: string; enabled: boolean };
type All = {
  languages: { default: string; enabled: string[] };
  unlock: { defaultFreeEpisodes: number; defaultEpisodeCoins: number; adUnlockEpisodes: number; dailyAdUnlockCap: number };
  ads: { feedEvery: number; splash: boolean; pause: boolean; rewarded: boolean; admob: Record<string, string | boolean> };
  store: { vipPlans: Vip[]; coinPacks: Pack[] };
  creator: { unlockShare: number; adShare: number; vipPoolShare: number; playReward: { enabled: boolean; usdPer1000: number; minWatchSec: number }; holdDays: number; minWithdrawUsd: number };
  app: { latestVersion: string; minVersion: string; apkUrl: string; announcement: Localized; termsUrl: string; privacyUrl: string };
};
type Key = keyof All;
const TABS: Key[] = ['languages', 'unlock', 'ads', 'store', 'creator', 'app'];
/** App 目前有词典的语言（加新语言要先加 App 词典） */
const APP_LANGS = [{ code: 'km', name: 'ភាសាខ្មែរ' }, { code: 'zh', name: '中文' }, { code: 'en', name: 'English' }];

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
function setIn(o: Obj, path: (string | number)[], v: unknown) {
  let cur: Obj = o;
  for (let i = 0; i < path.length - 1; i++) cur = cur[path[i]] as Obj;
  cur[path[path.length - 1]] = v;
}

export function Settings() {
  useLang();
  const [data, setData] = useState<All | null>(null);
  const [meta, setMeta] = useState<Record<string, { updatedAt: string; updatedBy: string | null }>>({});
  const [tab, setTab] = useState<Key>('languages');
  const [draft, setDraft] = useState<All | null>(null);
  const [bad, setBad] = useState<string[]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = () => api.get<{ settings: All; meta: typeof meta }>('/admin/settings').then((r) => {
    setData(r.settings); setDraft(clone(r.settings)); setMeta(r.meta);
  }).catch((e) => setMsg({ ok: false, text: e instanceof ApiError ? t(e.messageKey) : t('errors.internal') }));
  useEffect(() => { load(); }, []);

  const dirty = useMemo(() => !!data && !!draft && JSON.stringify(data[tab]) !== JSON.stringify(draft[tab]), [data, draft, tab]);

  if (!draft || !data) return <section><h2 className="sec-title">{t('nav.settings')}</h2>{msg ? <div className="error">{msg.text}</div> : <div className="muted">…</div>}</section>;

  const set = (path: (string | number)[], v: unknown) => {
    const d = clone(draft);
    setIn(d as unknown as Obj, [tab, ...path], v);
    setDraft(d); setMsg(null);
  };
  const isBad = (path: string) => bad.some((b) => b === path || b.startsWith(path + '.'));

  const save = async () => {
    setBusy(true); setBad([]); setMsg(null);
    try {
      const r = await api.put<{ value: unknown; changed: number }>(`/admin/settings/${tab}`, draft[tab]);
      const nd = clone(data); (nd as unknown as Obj)[tab] = r.value; setData(nd);
      const dd = clone(draft); (dd as unknown as Obj)[tab] = clone(r.value); setDraft(dd);
      setMsg({ ok: true, text: r.changed ? t('settings.saved') : t('settings.noChange') });
      load();
    } catch (e) {
      if (e instanceof ApiError) {
        const fields = (e.details?.fields as string[] | undefined) ?? [];
        setBad(fields);
        setMsg({ ok: false, text: fields.length ? t('errors.fieldsHint') : t(e.messageKey) });
      } else setMsg({ ok: false, text: t('errors.internal') });
    } finally { setBusy(false); }
  };
  const reset = () => { const d = clone(draft); (d as unknown as Obj)[tab] = clone(data[tab]); setDraft(d); setBad([]); setMsg(null); };

  const m = meta[tab];
  return (
    <section>
      <h2 className="sec-title">{t('nav.settings')}</h2>
      <p className="muted small">{t('settings.intro')}</p>
      <div className="tabs">
        {TABS.map((k) => <button key={k} className={`tab${tab === k ? ' on' : ''}`} onClick={() => { if (!dirty || confirm(t('settings.discard'))) { reset(); setTab(k); } }}>{t(`settings.tab.${k}`)}</button>)}
      </div>
      <div className="card form">
        {tab === 'languages' && <Languages v={draft.languages} set={set} isBad={isBad} />}
        {tab === 'unlock' && <>
          <Num label="settings.unlock.free" v={draft.unlock.defaultFreeEpisodes} on={(v) => set(['defaultFreeEpisodes'], v)} bad={isBad('defaultFreeEpisodes')} min={0} max={50} />
          <Num label="settings.unlock.coins" v={draft.unlock.defaultEpisodeCoins} on={(v) => set(['defaultEpisodeCoins'], v)} bad={isBad('defaultEpisodeCoins')} min={0} />
          <Num label="settings.unlock.adEpisodes" v={draft.unlock.adUnlockEpisodes} on={(v) => set(['adUnlockEpisodes'], v)} bad={isBad('adUnlockEpisodes')} min={1} max={10} />
          <Num label="settings.unlock.dailyCap" v={draft.unlock.dailyAdUnlockCap} on={(v) => set(['dailyAdUnlockCap'], v)} bad={isBad('dailyAdUnlockCap')} min={0} max={500} />
        </>}
        {tab === 'ads' && <>
          <Num label="settings.ads.feedEvery" v={draft.ads.feedEvery} on={(v) => set(['feedEvery'], v)} bad={isBad('feedEvery')} min={0} max={100} />
          <Bool label="settings.ads.rewarded" v={draft.ads.rewarded} on={(v) => set(['rewarded'], v)} />
          <Bool label="settings.ads.splash" v={draft.ads.splash} on={(v) => set(['splash'], v)} />
          <Bool label="settings.ads.pause" v={draft.ads.pause} on={(v) => set(['pause'], v)} />
          <div className="subhead">AdMob</div>
          <Bool label="settings.ads.admobEnabled" v={!!draft.ads.admob.enabled} on={(v) => set(['admob', 'enabled'], v)} />
          {(['rewardedUnitAndroid', 'feedUnitAndroid', 'splashUnitAndroid', 'rewardedUnitIos', 'feedUnitIos', 'splashUnitIos'] as const).map((k) => (
            <Text key={k} label={`settings.ads.${k}`} v={String(draft.ads.admob[k] ?? '')} on={(v) => set(['admob', k], v)} bad={isBad(`admob.${k}`)} placeholder="ca-app-pub-…" />
          ))}
        </>}
        {tab === 'store' && <Store v={draft.store} set={set} isBad={isBad} />}
        {tab === 'creator' && <>
          <Pct label="settings.creator.unlockShare" v={draft.creator.unlockShare} on={(v) => set(['unlockShare'], v)} bad={isBad('unlockShare')} />
          <Pct label="settings.creator.adShare" v={draft.creator.adShare} on={(v) => set(['adShare'], v)} bad={isBad('adShare')} />
          <Pct label="settings.creator.vipPoolShare" v={draft.creator.vipPoolShare} on={(v) => set(['vipPoolShare'], v)} bad={isBad('vipPoolShare')} />
          <div className="subhead">{t('settings.creator.playReward')}</div>
          <Bool label="settings.creator.playRewardEnabled" v={draft.creator.playReward.enabled} on={(v) => set(['playReward', 'enabled'], v)} />
          <Num label="settings.creator.usdPer1000" v={draft.creator.playReward.usdPer1000} on={(v) => set(['playReward', 'usdPer1000'], v)} bad={isBad('playReward.usdPer1000')} min={0} step={0.01} />
          <Num label="settings.creator.minWatchSec" v={draft.creator.playReward.minWatchSec} on={(v) => set(['playReward', 'minWatchSec'], v)} bad={isBad('playReward.minWatchSec')} min={1} max={600} />
          <div className="subhead">{t('settings.creator.settlement')}</div>
          <Num label="settings.creator.holdDays" v={draft.creator.holdDays} on={(v) => set(['holdDays'], v)} bad={isBad('holdDays')} min={0} max={90} />
          <Num label="settings.creator.minWithdrawUsd" v={draft.creator.minWithdrawUsd} on={(v) => set(['minWithdrawUsd'], v)} bad={isBad('minWithdrawUsd')} min={0} step={0.01} />
          <p className="muted small">{t('settings.creator.privateNote')}</p>
        </>}
        {tab === 'app' && <>
          <Text label="settings.app.latestVersion" v={draft.app.latestVersion} on={(v) => set(['latestVersion'], v)} bad={isBad('latestVersion')} placeholder="1.0.0" />
          <Text label="settings.app.minVersion" v={draft.app.minVersion} on={(v) => set(['minVersion'], v)} bad={isBad('minVersion')} placeholder="1.0.0" hint="settings.app.minVersionHint" />
          <Text label="settings.app.apkUrl" v={draft.app.apkUrl} on={(v) => set(['apkUrl'], v)} bad={isBad('apkUrl')} placeholder="https://soulframe.com.ai/play/download/soulplay.apk" />
          <Text label="settings.app.termsUrl" v={draft.app.termsUrl} on={(v) => set(['termsUrl'], v)} bad={isBad('termsUrl')} />
          <Text label="settings.app.privacyUrl" v={draft.app.privacyUrl} on={(v) => set(['privacyUrl'], v)} bad={isBad('privacyUrl')} />
          <div className="subhead">{t('settings.app.announcement')}</div>
          {APP_LANGS.map((l) => (
            <Field key={l.code} label={l.name} bad={isBad(`announcement.${l.code}`)}>
              <textarea rows={2} maxLength={2000} value={draft.app.announcement[l.code] ?? ''} onChange={(e) => set(['announcement', l.code], e.target.value)} />
            </Field>
          ))}
        </>}

        <div className="form-foot">
          <button className="btn" disabled={busy || !dirty} onClick={save}>{t('common.save')}</button>
          <button className="btn ghost" disabled={busy || !dirty} onClick={reset}>{t('common.reset')}</button>
          {msg && <span className={msg.ok ? 'ok' : 'error'}>{msg.text}</span>}
          {m?.updatedAt && <span className="muted small push">{t('settings.lastUpdated', { at: new Date(m.updatedAt).toLocaleString(), by: m.updatedBy ?? '-' })}</span>}
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- 各标签内容
type SetFn = (path: (string | number)[], v: unknown) => void;

function Languages({ v, set, isBad }: { v: All['languages']; set: SetFn; isBad: (p: string) => boolean }) {
  const toggle = (code: string) => {
    const on = v.enabled.includes(code);
    if (on && v.enabled.length === 1) return; // 至少留一个
    const next = on ? v.enabled.filter((x) => x !== code) : [...v.enabled, code];
    // 一次写入整个分组（分两次写会互相覆盖）
    set([], { enabled: next, default: next.includes(v.default) ? v.default : next[0] });
  };
  return <>
    <Field label={t('settings.lang.enabled')} bad={isBad('enabled')} hint="settings.lang.enabledHint">
      <div className="chips">
        {APP_LANGS.map((l) => (
          <label key={l.code} className={`chip${v.enabled.includes(l.code) ? ' on' : ''}`}>
            <input type="checkbox" checked={v.enabled.includes(l.code)} onChange={() => toggle(l.code)} /> {l.name}
          </label>
        ))}
      </div>
    </Field>
    <Field label={t('settings.lang.default')} bad={isBad('default')}>
      <select value={v.default} onChange={(e) => set(['default'], e.target.value)}>
        {APP_LANGS.filter((l) => v.enabled.includes(l.code)).map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
      </select>
    </Field>
  </>;
}

function Store({ v, set, isBad }: { v: All['store']; set: SetFn; isBad: (p: string) => boolean }) {
  const addVip = () => set(['vipPlans'], [...v.vipPlans, { id: `plan${v.vipPlans.length + 1}`, days: 30, usd: 4.99, name: {}, storeProductId: '', enabled: true }]);
  const addPack = () => set(['coinPacks'], [...v.coinPacks, { id: `c${v.coinPacks.length + 1}`, coins: 100, bonus: 0, usd: 0.99, storeProductId: '', enabled: true }]);
  const del = (list: 'vipPlans' | 'coinPacks', i: number) => set([list], v[list].filter((_, j) => j !== i));
  const cell = (list: string, i: number, k: string) => `cell${isBad(`${list}.${i}.${k}`) ? ' bad' : ''}`;
  return <>
    <div className="subhead">{t('settings.store.vip')}</div>
    <div className="table-wrap"><table className="table">
      <thead><tr><th>ID</th><th>{t('settings.store.days')}</th><th>USD</th><th>ភាសាខ្មែរ</th><th>中文</th><th>English</th><th>{t('settings.store.productId')}</th><th>{t('settings.store.enabled')}</th><th /></tr></thead>
      <tbody>{v.vipPlans.map((p, i) => (
        <tr key={i}>
          <td><input className={cell('vipPlans', i, 'id')} value={p.id} onChange={(e) => set(['vipPlans', i, 'id'], e.target.value)} /></td>
          <td><input className={cell('vipPlans', i, 'days')} type="number" min={1} value={p.days} onChange={(e) => set(['vipPlans', i, 'days'], Number(e.target.value))} /></td>
          <td><input className={cell('vipPlans', i, 'usd')} type="number" min={0} step={0.01} value={p.usd} onChange={(e) => set(['vipPlans', i, 'usd'], Number(e.target.value))} /></td>
          {['km', 'zh', 'en'].map((l) => <td key={l}><input value={p.name[l] ?? ''} onChange={(e) => set(['vipPlans', i, 'name', l], e.target.value)} /></td>)}
          <td><input value={p.storeProductId} onChange={(e) => set(['vipPlans', i, 'storeProductId'], e.target.value)} /></td>
          <td><input type="checkbox" checked={p.enabled} onChange={(e) => set(['vipPlans', i, 'enabled'], e.target.checked)} /></td>
          <td><button className="link danger" onClick={() => del('vipPlans', i)}>{t('common.delete')}</button></td>
        </tr>
      ))}</tbody>
    </table></div>
    <button className="btn ghost small" onClick={addVip}>+ {t('settings.store.addVip')}</button>

    <div className="subhead">{t('settings.store.coins')}</div>
    <div className="table-wrap"><table className="table">
      <thead><tr><th>ID</th><th>{t('settings.store.coinsCol')}</th><th>{t('settings.store.bonus')}</th><th>USD</th><th>{t('settings.store.productId')}</th><th>{t('settings.store.enabled')}</th><th /></tr></thead>
      <tbody>{v.coinPacks.map((p, i) => (
        <tr key={i}>
          <td><input className={cell('coinPacks', i, 'id')} value={p.id} onChange={(e) => set(['coinPacks', i, 'id'], e.target.value)} /></td>
          <td><input className={cell('coinPacks', i, 'coins')} type="number" min={1} value={p.coins} onChange={(e) => set(['coinPacks', i, 'coins'], Number(e.target.value))} /></td>
          <td><input className={cell('coinPacks', i, 'bonus')} type="number" min={0} value={p.bonus} onChange={(e) => set(['coinPacks', i, 'bonus'], Number(e.target.value))} /></td>
          <td><input className={cell('coinPacks', i, 'usd')} type="number" min={0} step={0.01} value={p.usd} onChange={(e) => set(['coinPacks', i, 'usd'], Number(e.target.value))} /></td>
          <td><input value={p.storeProductId} onChange={(e) => set(['coinPacks', i, 'storeProductId'], e.target.value)} /></td>
          <td><input type="checkbox" checked={p.enabled} onChange={(e) => set(['coinPacks', i, 'enabled'], e.target.checked)} /></td>
          <td><button className="link danger" onClick={() => del('coinPacks', i)}>{t('common.delete')}</button></td>
        </tr>
      ))}</tbody>
    </table></div>
    <button className="btn ghost small" onClick={addPack}>+ {t('settings.store.addPack')}</button>
    <p className="muted small">{t('settings.store.idHint')}</p>
  </>;
}

// ---------------------------------------------------------------- 通用输入
function Field({ label, bad, hint, children }: { label: string; bad?: boolean; hint?: string; children: ReactNode }) {
  return (
    <div className={`field${bad ? ' bad' : ''}`}>
      <span>{label}</span>
      <div>{children}{hint && <div className="muted small">{t(hint)}</div>}</div>
    </div>
  );
}
function Num({ label, v, on, bad, min, max, step }: { label: string; v: number; on: (v: number) => void; bad?: boolean; min?: number; max?: number; step?: number }) {
  return <Field label={t(label)} bad={bad} hint={`${label}Hint` in HINTS ? `${label}Hint` : undefined}>
    <input type="number" value={Number.isFinite(v) ? v : ''} min={min} max={max} step={step ?? 1} onChange={(e) => on(e.target.value === '' ? NaN : Number(e.target.value))} />
  </Field>;
}
function Pct({ label, v, on, bad }: { label: string; v: number; on: (v: number) => void; bad?: boolean }) {
  return <Field label={t(label)} bad={bad}>
    <span className="inline"><input type="number" min={0} max={100} step={1} value={Math.round(v * 10000) / 100} onChange={(e) => on(Number(e.target.value) / 100)} /> %</span>
  </Field>;
}
function Bool({ label, v, on }: { label: string; v: boolean; on: (v: boolean) => void }) {
  return <Field label={t(label)}><label className="switch"><input type="checkbox" checked={v} onChange={(e) => on(e.target.checked)} /> {v ? t('common.on') : t('common.off')}</label></Field>;
}
function Text({ label, v, on, bad, placeholder, hint }: { label: string; v: string; on: (v: string) => void; bad?: boolean; placeholder?: string; hint?: string }) {
  return <Field label={t(label)} bad={bad} hint={hint}><input value={v} placeholder={placeholder} onChange={(e) => on(e.target.value)} /></Field>;
}
/** 这些数字字段有说明文字（词典里有 …Hint） */
const HINTS: Record<string, true> = { 'settings.unlock.freeHint': true, 'settings.ads.feedEveryHint': true, 'settings.unlock.adEpisodesHint': true };
