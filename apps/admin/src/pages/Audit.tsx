/** 审计日志：只读，按操作类型筛选 */
import { useEffect, useState } from 'react';
import { api, ApiError } from '../lib/api';
import { t, useLang } from '../i18n';

type Row = { id: number; action: string; targetType: string | null; targetId: string | null; detail: Record<string, unknown>; ip: string | null; createdAt: string; actorEmail: string | null };
const FILTERS = ['', 'settings', 'role', 'user', 'admin'];

/** 把 detail 变成一行可读的文字 */
function describe(r: Row) {
  const d = r.detail ?? {};
  if (Array.isArray(d.changes)) return (d.changes as { path: string; from: unknown; to: unknown }[]).map((c) => `${c.path}: ${JSON.stringify(c.from)} → ${JSON.stringify(c.to)}`).join('；');
  if (d.add || d.remove) return `+${(d.add as string[] ?? []).map((x) => t(`role.${x}`)).join(',') || '-'}  −${(d.remove as string[] ?? []).map((x) => t(`role.${x}`)).join(',') || '-'}`;
  if (d.reason) return `${t('audit.reason')}：${d.reason}`;
  if (d.role) return t(`role.${d.role}`);
  return '';
}

export function Audit() {
  useLang();
  const [action, setAction] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ items: Row[]; total: number; size: number } | null>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    const qs = new URLSearchParams({ page: String(page) });
    if (action) qs.set('action', action);
    api.get<{ items: Row[]; total: number; size: number }>(`/admin/audit?${qs}`).then(setData).catch((e) => setErr(e instanceof ApiError ? t(e.messageKey) : t('errors.internal')));
  }, [action, page]);

  const pages = data ? Math.max(1, Math.ceil(data.total / data.size)) : 1;
  return (
    <section>
      <h2 className="sec-title">{t('nav.audit')}</h2>
      <div className="toolbar">
        <select value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }}>
          {FILTERS.map((f) => <option key={f} value={f}>{t(f ? `audit.filter.${f}` : 'audit.filter.all')}</option>)}
        </select>
      </div>
      {!!err && <div className="error">{err}</div>}
      <div className="table-wrap card"><table className="table">
        <thead><tr><th>{t('audit.time')}</th><th>{t('audit.actor')}</th><th>{t('audit.action')}</th><th>{t('audit.target')}</th><th>{t('audit.detail')}</th><th>IP</th></tr></thead>
        <tbody>
          {data?.items.map((r) => (
            <tr key={r.id}>
              <td className="small nowrap">{new Date(r.createdAt).toLocaleString()}</td>
              <td>{r.actorEmail ?? '-'}</td>
              <td>{t(`audit.act.${r.action}`)}</td>
              <td className="small">{r.targetType ? `${r.targetType} ${r.targetId ?? ''}` : '-'}</td>
              <td className="small detail">{describe(r)}</td>
              <td className="small muted">{r.ip ?? ''}</td>
            </tr>
          ))}
          {data && !data.items.length && <tr><td colSpan={6} className="muted center">{t('common.empty')}</td></tr>}
        </tbody>
      </table></div>
      {pages > 1 && (
        <div className="pager">
          <button className="btn ghost small" disabled={page <= 1} onClick={() => setPage(page - 1)}>‹</button>
          <span>{page} / {pages}</span>
          <button className="btn ghost small" disabled={page >= pages} onClick={() => setPage(page + 1)}>›</button>
        </div>
      )}
    </section>
  );
}
