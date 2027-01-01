/**
 * 后台角色和权限（和 SoulFrame 同一套思路）：权限一律在服务端检查。
 * 后台网页版 apps/admin/src/lib/perms.ts 有一份相同的列表，改这里要同步改那里。
 */
export const ROLES = ['superadmin', 'admin', 'reviewer', 'finance', 'operator'] as const;
export type Role = (typeof ROLES)[number];

export const PERMS = [
  'settings.manage',   // 设置中心
  'user.manage',       // 用户列表、封禁
  'role.manage',       // 分配角色
  'audit.view',        // 审计日志
  'content.review',    // 剧集审核、定价
  'creator.review',    // 创作者实名审核
  'complaint.manage',  // 侵权投诉
  'finance.manage',    // 结算、提现
  'ads.manage',        // 自营广告
  'ops.manage',        // 首页运营位
] as const;
export type Perm = (typeof PERMS)[number];

const ROLE_PERMS: Record<Role, readonly Perm[]> = {
  superadmin: PERMS,
  admin: ['settings.manage', 'user.manage', 'role.manage', 'audit.view', 'content.review', 'creator.review', 'complaint.manage', 'ads.manage', 'ops.manage'],
  reviewer: ['content.review', 'creator.review', 'complaint.manage'],
  finance: ['finance.manage', 'audit.view'],
  operator: ['ads.manage', 'ops.manage'],
};

export function permsOf(roles: readonly string[]): Perm[] {
  const out = new Set<Perm>();
  for (const r of roles) for (const p of ROLE_PERMS[r as Role] ?? []) out.add(p);
  return [...out];
}

/** 谁能授予哪些角色：超级管理员 / 管理员只能由超级管理员授予；管理员可以授予其余三个 */
export function canGrant(actorRoles: readonly string[], role: Role): boolean {
  if (actorRoles.includes('superadmin')) return true;
  if (role === 'superadmin' || role === 'admin') return false;
  return actorRoles.includes('admin');
}
