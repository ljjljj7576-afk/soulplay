-- 账号、登录会话、邮箱验证码、后台角色、审计日志

CREATE TABLE IF NOT EXISTS users (
  id             BIGSERIAL PRIMARY KEY,
  email          TEXT UNIQUE,                  -- 小写保存；以后手机号 / Google / Facebook 登录另加字段
  nickname       TEXT NOT NULL DEFAULT '',
  lang           TEXT NOT NULL DEFAULT 'km' CHECK (lang ~ '^[a-z]{2}(-[A-Z]{2})?$'),
  status         TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','blocked')),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_login_at  TIMESTAMPTZ
);

-- 登录凭证只存哈希（SHA-256），数据库泄露也拿不到可用的凭证
CREATE TABLE IF NOT EXISTS sessions (
  id            BIGSERIAL PRIMARY KEY,
  user_id       BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash    TEXT NOT NULL UNIQUE,
  client        TEXT NOT NULL CHECK (client IN ('app','admin','web')),
  device        TEXT,
  ip            TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at    TIMESTAMPTZ NOT NULL,
  revoked_at    TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions (user_id);

CREATE TABLE IF NOT EXISTS email_codes (
  id          BIGSERIAL PRIMARY KEY,
  email       TEXT NOT NULL,
  code_hash   TEXT NOT NULL,
  attempts    INT NOT NULL DEFAULT 0,
  ip          TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at  TIMESTAMPTZ NOT NULL,
  used_at     TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS email_codes_email_idx ON email_codes (email, created_at DESC);
CREATE INDEX IF NOT EXISTS email_codes_ip_idx ON email_codes (ip, created_at DESC);

-- 后台角色（一个人可以有多个角色）
CREATE TABLE IF NOT EXISTS user_roles (
  user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role        TEXT NOT NULL CHECK (role IN ('superadmin','admin','reviewer','finance','operator')),
  granted_by  BIGINT REFERENCES users(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, role)
);

-- 审计日志：只增不改
CREATE TABLE IF NOT EXISTS audit_log (
  id           BIGSERIAL PRIMARY KEY,
  actor_id     BIGINT REFERENCES users(id),
  action       TEXT NOT NULL,
  target_type  TEXT,
  target_id    TEXT,
  detail       JSONB NOT NULL DEFAULT '{}',
  ip           TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS audit_created_idx ON audit_log (created_at DESC);
CREATE INDEX IF NOT EXISTS audit_action_idx ON audit_log (action, created_at DESC);

-- settings.updated_by 以前是文本，保持不变（存用户 id 的文本）
