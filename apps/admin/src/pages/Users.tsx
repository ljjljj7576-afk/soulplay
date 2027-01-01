/** 用户与角色：搜索、只看员工、分配角色（按授权规则）、封禁 / 解封（封禁必须写原因） */
import { useEffect, useState } from 'react';
import { api, ApiError, type Me } from '../lib/api';
import { t, useLang } from '../i18n';

const ROLES = ['superadmin', 'admin', 'reviewer', 'finance', 'operator'] as const;
type Row = { id: number; email: string; nickname: string; lang: string; status: 'active' | 'blocked'; createdAt: string; lastLoginAt: string | null; roles: string[] };

/** 和服务端 lib/perms.ts 的 canGrant 一致（只用于界面显示，服务端会再检查） */
const canGrant = (mine: string[], role: string) => mine.includes('superadmin') || (role !== 'superadmin' && role !== 'admin' && mine.includes('admin'));

export function Users({ me }: { me: Me }) {
  useLang();
  const [q, setQ] = useState('');
  const [staff, setStaff] = useState(false);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ items: Row[]; total: number; size: number } | null>(null);
  const [edit, setEdit] = useState<Row | null>(null);
  const [err, setErr] = useState('');

  const load = (p = page) => {
    const qs = new URLSearchParams({ page: String(p) });
    if (q.trim()) qs.set('q', q.trim());
    if (staff) qs.set('staff', '1');
    api.get<{ items: Row[]; total: number; size: number }>(`/admin/users?${qs}`).then(setData).catch((e) => setErr(e instanceof ApiError ? t(e.messageKey) : t('errors.internal')));
  };
  useEffect(() => { load(1); setPage(1); }, [staff]);

  const pages = data ? Math.max(1, Math.ceil(data.total / data.size)) : 1;
  const canRoles = me.perms.includes('role.manage');

  return (
    <section>
      <h2 className="sec-title">{t('nav.users')}</h2>
      <form className="toolbar" onSubmit={(e) => { e.preventDefault(); setPage(1); load(1); }}>
        <input placeholder={t('users.search')} value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn small">{t('common.search')}</button>
        <label className="switch"><input type="checkbox" checked={staff} onChange={(e) => setStaff(e.target.checked)} /> {t('users.staffOnly')}</label>
      </form>
      {!!err && <div className="error">{err}</div>}
      <div className="table-wrap card"><table className="table">
        <thead><tr><th>ID</th><th>{t('users.email')}</th><th>{t('users.nickname')}</th><th>{t('users.roles')}</th><th>{t('users.status')}</th><th>{t('users.lastLogin')}</th><th /></tr></thead>
        <tbody>
          {data?.items.map((u) => (
            <tr key={u.id}>
              <td>{u.id}</td>
              <td>{u.email}</td>
              <td>{u.nickname || '-'}</td>
              <td>{u.roles.length ? u.roles.map((r) => <span key={r} className="tag">{t(`role.${r}`)}</span>) : <span className="muted">-</span>}</td>
              <td>{u.status === 'blocked' ? <span className="tag red">{t('users.blocked')}</span> : <span className="tag green">{t('users.active')}</span>}</td>
              <td className="muted small">{u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : '-'}</td>
              <td><button className="link" onClick={() => setEdit(u)}>{t('common.edit')}</button></td>
            </tr>
          ))}
          {data && !data.items.length && <tr><td colSpan={7} className="muted center">{t('common.empty')}</td></tr>}
        </tbody>
      </table></div>
      {pages > 1 && (
        <div className="pager">
          <button className="btn ghost small" disabled={page <= 1} onClick={() => { setPage(page - 1); load(page - 1); }}>‹</button>
          <span>{page} / {pages}</span>
          <button className="btn ghost small" disabled={page >= pages} onClick={() => { setPage(page + 1); load(page + 1); }}>›</button>
        </div>
      )}
      {edit && <EditUser row={edit} me={me} canRoles={canRoles} onClose={(changed) => { setEdit(null); if (changed) load(); }} />}
    </section>
  );
}

function EditUser({ row, me, canRoles, onClose }: { row: Row; me: Me; canRoles: boolean; onClose: (changed: boolean) => void }) {
  const [roles, setRoles] = useState<string[]>(row.roles);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const self = row.id === me.id;

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true); setErr('');
    try { await fn(); onClose(true); } catch (e) { setErr(e instanceof ApiError ? t(e.messageKey) : t('errors.internal')); } finally { setBusy(false); }
  };

  return (
    <div className="modal-back" onClick={() => onClose(false)}>
      <div className="modal card" onClick={(e) => e.stopPropagation()}>
        <div className="card-title">{row.email}</div>
        {canRoles && (
          <>
            <div className="subhead">{t('users.roles')}</div>
            <div className="chips">
              {ROLES.map((r) => {
                const allowed = canGrant(me.roles, r) && !(self && r === 'superadmin');
                return (
                  <label key={r} className={`chip${roles.includes(r) ? ' on' : ''}${allowed ? '' : ' disabled'}`}>
                    <input type="checkbox" disabled={!allowed || busy} checked={roles.includes(r)} onChange={(e) => setRoles(e.target.checked ? [...roles, r] : roles.filter((x) => x !== r))} /> {t(`role.${r}`)}
                  </label>
                );
              })}
            </div>
            <p className="muted small">{t('users.roleHint')}</p>
            <button className="btn small" disabled={busy || JSON.stringify([...roles].sort()) === JSON.stringify([...row.roles].sort())}
              onClick={() => run(() => api.put(`/admin/users/${row.id}/roles`, { roles }))}>{t('users.saveRoles')}</button>
          </>
        )}
        {!self && (
          <>
            <div className="subhead">{t('users.status')}</div>
            {row.status === 'active' ? (
              <div className="row">
                <input placeholder={t('users.blockReason')} value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
                <button className="btn danger small" disabled={busy || !reason.trim()} onClick={() => run(() => api.put(`/admin/users/${row.id}/status`, { status: 'blocked', reason: reason.trim() }))}>{t('users.block')}</button>
              </div>
            ) : (
              <button className="btn small" disabled={busy} onClick={() => run(() => api.put(`/admin/users/${row.id}/status`, { status: 'active' }))}>{t('users.unblock')}</button>
            )}
          </>
        )}
        {!!err && <div className="error">{err}</div>}
        <div className="form-foot"><button className="btn ghost" onClick={() => onClose(false)}>{t('common.close')}</button></div>
      </div>
    </div>
  );
}
