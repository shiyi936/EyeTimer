-- EyeTimer 多端护眼同步数据库结构 (Cloudflare D1 / SQLite)

CREATE TABLE IF NOT EXISTS sync_state (
  user_id TEXT PRIMARY KEY,
  phase TEXT NOT NULL DEFAULT 'working', -- working | due | resting | snoozed
  accumulated_sec INTEGER NOT NULL DEFAULT 0,
  last_tick_at INTEGER NOT NULL DEFAULT 0,
  last_rest_at INTEGER NOT NULL DEFAULT 0,
  rest_started_at INTEGER NOT NULL DEFAULT 0,
  rest_end_at INTEGER NOT NULL DEFAULT 0,
  snooze_until INTEGER NOT NULL DEFAULT 0,
  -- 自定义规则配置
  work_duration_sec INTEGER NOT NULL DEFAULT 2700,   -- 默认 45 分钟
  rest_duration_sec INTEGER NOT NULL DEFAULT 300,    -- 默认 5 分钟
  idle_threshold_sec INTEGER NOT NULL DEFAULT 180,   -- 默认闲置 3 分钟暂停
  snooze_duration_sec INTEGER NOT NULL DEFAULT 300,  -- 默认稍后 5 分钟
  heartbeat_interval_sec INTEGER NOT NULL DEFAULT 30,-- 心跳间隔
  reminder_level TEXT NOT NULL DEFAULT 'strong',     -- light | medium | strong
  auto_start_rest INTEGER NOT NULL DEFAULT 0,        -- 0=手动确认开始休息 1=到点自动进入休息
  -- 当日统计
  today_key TEXT NOT NULL DEFAULT '',
  today_active_sec INTEGER NOT NULL DEFAULT 0,
  today_rest_count INTEGER NOT NULL DEFAULT 0,
  today_skip_count INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS devices (
  user_id TEXT NOT NULL,
  device_id TEXT NOT NULL,
  device_name TEXT NOT NULL DEFAULT '未命名设备',
  platform TEXT NOT NULL DEFAULT 'unknown', -- windows | ios | ipados | web | macos | android
  status TEXT NOT NULL DEFAULT 'idle',      -- active | idle | resting | paused
  app_version TEXT NOT NULL DEFAULT '',
  heartbeat_at INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, device_id)
);

CREATE TABLE IF NOT EXISTS rest_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  device_id TEXT NOT NULL DEFAULT '',
  event_type TEXT NOT NULL, -- rest_complete | skip | snooze | reset
  duration_sec INTEGER NOT NULL DEFAULT 0,
  accumulated_before_sec INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_devices_user_hb ON devices (user_id, heartbeat_at);
CREATE INDEX IF NOT EXISTS idx_rest_logs_user_created ON rest_logs (user_id, created_at DESC);
