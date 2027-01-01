-- SoulPlay 初始结构：设置中心 + 内容（剧 / 集 / 多语言字幕和配音通道）
-- 账号、钱包、解锁、创作者收益在后续迁移里加

CREATE TABLE IF NOT EXISTS settings (
  key         TEXT PRIMARY KEY,
  value       JSONB NOT NULL,
  updated_by  TEXT,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 剧：标题 / 简介按语言存（{"km": "...", "zh": "...", "en": "..."}），缺的语言回退到默认语言
CREATE TABLE IF NOT EXISTS series (
  id              BIGSERIAL PRIMARY KEY,
  creator_id      BIGINT,                      -- NULL = 官方
  status          TEXT NOT NULL DEFAULT 'draft'
                  CHECK (status IN ('draft','pending','changes','approved','rejected','offline')),
  title           JSONB NOT NULL DEFAULT '{}',
  synopsis        JSONB NOT NULL DEFAULT '{}',
  orig_lang       TEXT NOT NULL DEFAULT 'km',  -- 原片语言
  cover_key       TEXT,                        -- TOS 对象键（私有桶，经 CDN 签名访问）
  category        TEXT,
  tags            TEXT[] NOT NULL DEFAULT '{}',
  -- 以下由审核员决定（创作者不能改）；NULL = 用设置中心的默认值
  free_episodes   INT,
  episode_coins   INT,
  full_coins      INT,                         -- 整剧买断价（NULL = 不卖整剧）
  vip_included    BOOLEAN NOT NULL DEFAULT true,
  rank_level      INT NOT NULL DEFAULT 0,
  review_reason   TEXT,
  reviewed_by     TEXT,
  reviewed_at     TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS series_status_idx ON series (status, rank_level DESC, id DESC);
CREATE INDEX IF NOT EXISTS series_creator_idx ON series (creator_id);

CREATE TABLE IF NOT EXISTS episodes (
  id           BIGSERIAL PRIMARY KEY,
  series_id    BIGINT NOT NULL REFERENCES series(id) ON DELETE CASCADE,
  idx          INT NOT NULL CHECK (idx >= 1),
  title        JSONB NOT NULL DEFAULT '{}',
  duration_sec INT,
  vod_vid      TEXT,                           -- 视频点播里的视频 ID（播放地址由服务端签名生成）
  status       TEXT NOT NULL DEFAULT 'uploading'
               CHECK (status IN ('uploading','transcoding','ready','failed')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (series_id, idx)
);

-- 多语言通道：每集可以挂多条字幕 / 配音音轨，以后加新语言只需要加一行
CREATE TABLE IF NOT EXISTS episode_tracks (
  id          BIGSERIAL PRIMARY KEY,
  episode_id  BIGINT NOT NULL REFERENCES episodes(id) ON DELETE CASCADE,
  kind        TEXT NOT NULL CHECK (kind IN ('subtitle','audio')),
  lang        TEXT NOT NULL CHECK (lang ~ '^[a-z]{2}(-[A-Z]{2})?$'),
  ref         TEXT NOT NULL,                   -- 字幕 = TOS 键（WebVTT）；配音 = 点播音轨 ID
  is_default  BOOLEAN NOT NULL DEFAULT false,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (episode_id, kind, lang)
);
