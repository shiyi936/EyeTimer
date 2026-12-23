import { DASHBOARD_HTML } from './dashboard';

export interface Env {
  DB: D1Database;
  API_TOKEN?: string;
  DEFAULT_USER_ID?: string;
  TZ_OFFSET_MINUTES?: string;
}

type Phase = 'working' | 'due' | 'resting' | 'snoozed';
type DeviceStatus = 'active' | 'idle' | 'resting' | 'paused';
type ReminderLevel = 'light' | 'medium' | 'strong';

interface SyncStateRow {
  user_id: string;
  phase: Phase;
  accumulated_sec: number;
  last_tick_at: number;
  last_rest_at: number;
  rest_started_at: number;
  rest_end_at: number;
  snooze_until: number;
  work_duration_sec: number;
  rest_duration_sec: number;
  idle_threshold_sec: number;
  snooze_duration_sec: number;
  heartbeat_interval_sec: number;
  reminder_level: ReminderLevel;
  auto_start_rest: number;
  today_key: string;
  today_active_sec: number;
  today_rest_count: number;
  today_skip_count: number;
  updated_at: number;
}

interface DeviceRow {
  user_id: string;
  device_id: string;
  device_name: string;
  platform: string;
  status: DeviceStatus;
  app_version: string;
  heartbeat_at: number;
}

const MAX_DELTA_SEC = 120; // 单次心跳最大计入秒数，防止设备休眠很久后误累加

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-User-Id',
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
    },
  });
}

function getTodayKey(nowMs: number, tzOffsetMinutes: number): string {
  const shifted = new Date(nowMs + tzOffsetMinutes * 60 * 1000);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const d = String(shifted.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isAuthorized(request: Request, env: Env): boolean {
  const expected = (env.API_TOKEN || '').trim();
  if (!expected) return true;
  const auth = request.headers.get('Authorization') || '';
  if (auth === `Bearer ${expected}`) return true;
  const url = new URL(request.url);
  if (url.searchParams.get('token') === expected) return true;
  return false;
}

function getUserId(request: Request, env: Env): string {
  const headerUser = (request.headers.get('X-User-Id') || '').trim();
  if (headerUser && /^[a-zA-Z0-9_-]{1,64}$/.test(headerUser)) {
    return headerUser;
  }
  return (env.DEFAULT_USER_ID || 'default').trim() || 'default';
}

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
  if (value === null || value === undefined || value === '') return fallback;
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

async function ensureState(db: D1Database, userId: string, nowMs: number, tzOffsetMinutes: number): Promise<SyncStateRow> {
  const todayKey = getTodayKey(nowMs, tzOffsetMinutes);
  await db
    .prepare(
      `INSERT OR IGNORE INTO sync_state (
        user_id, last_tick_at, today_key, updated_at
      ) VALUES (?, ?, ?, ?)`
    )
    .bind(userId, nowMs, todayKey, nowMs)
    .run();

  const row = await db
    .prepare('SELECT * FROM sync_state WHERE user_id = ?')
    .bind(userId)
    .first<SyncStateRow>();

  if (!row) {
    throw new Error('Failed to load sync_state');
  }

  // 跨天重置当日统计
  if (row.today_key !== todayKey) {
    row.today_key = todayKey;
    row.today_active_sec = 0;
    row.today_rest_count = 0;
    row.today_skip_count = 0;
    await db
      .prepare(
        `UPDATE sync_state
         SET today_key = ?, today_active_sec = 0, today_rest_count = 0, today_skip_count = 0, updated_at = ?
         WHERE user_id = ?`
      )
      .bind(todayKey, nowMs, userId)
      .run();
  }

  return row;
}

async function advanceState(
  db: D1Database,
  state: SyncStateRow,
  nowMs: number
): Promise<{ state: SyncStateRow; devices: DeviceRow[]; activeTimeoutMs: number }> {
  const activeTimeoutMs = Math.max(state.heartbeat_interval_sec * 2.5, 90) * 1000;

  const { results } = await db
    .prepare('SELECT * FROM devices WHERE user_id = ? ORDER BY heartbeat_at DESC')
    .bind(state.user_id)
    .all<DeviceRow>();
  const devices = results || [];

  const anyActive = devices.some(
    (d) => d.status === 'active' && nowMs - d.heartbeat_at <= activeTimeoutMs
  );

  let changed = false;

  // 处理休息倒计时自动结束
  if (state.phase === 'resting' && state.rest_end_at > 0 && nowMs >= state.rest_end_at) {
    const restDur = Math.max(0, Math.round((state.rest_end_at - state.rest_started_at) / 1000));
    await db
      .prepare(
        `INSERT INTO rest_logs (user_id, device_id, event_type, duration_sec, accumulated_before_sec, created_at)
         VALUES (?, ?, 'rest_complete', ?, ?, ?)`
      )
      .bind(state.user_id, 'auto', restDur, state.accumulated_sec, nowMs)
      .run();

    state.phase = 'working';
    state.accumulated_sec = 0;
    state.last_rest_at = nowMs;
    state.rest_started_at = 0;
    state.rest_end_at = 0;
    state.today_rest_count += 1;
    changed = true;
  }

  // 处理稍后提醒到期
  if (state.phase === 'snoozed' && state.snooze_until > 0 && nowMs >= state.snooze_until) {
    state.phase = 'due';
    state.snooze_until = 0;
    changed = true;
  }

  // 多端防重复累计：同一时间段只要有任意一台设备处于活跃状态，就只按真实流逝秒数 +delta
  const elapsedSec = state.last_tick_at > 0 ? Math.floor((nowMs - state.last_tick_at) / 1000) : 0;
  if (state.phase === 'working' && anyActive && elapsedSec > 0) {
    const delta = Math.min(elapsedSec, MAX_DELTA_SEC);
    state.accumulated_sec += delta;
    state.today_active_sec += delta;
    if (state.accumulated_sec >= state.work_duration_sec) {
      if (state.auto_start_rest === 1) {
        state.phase = 'resting';
        state.rest_started_at = nowMs;
        state.rest_end_at = nowMs + state.rest_duration_sec * 1000;
      } else {
        state.phase = 'due';
      }
    }
    changed = true;
  }

  if (elapsedSec > 0 || changed) {
    state.last_tick_at = nowMs;
    state.updated_at = nowMs;
    await db
      .prepare(
        `UPDATE sync_state SET
          phase = ?,
          accumulated_sec = ?,
          last_tick_at = ?,
          last_rest_at = ?,
          rest_started_at = ?,
          rest_end_at = ?,
          snooze_until = ?,
          today_active_sec = ?,
          today_rest_count = ?,
          today_skip_count = ?,
          updated_at = ?
        WHERE user_id = ?`
      )
      .bind(
        state.phase,
        state.accumulated_sec,
        state.last_tick_at,
        state.last_rest_at,
        state.rest_started_at,
        state.rest_end_at,
        state.snooze_until,
        state.today_active_sec,
        state.today_rest_count,
        state.today_skip_count,
        state.updated_at,
        state.user_id
      )
      .run();
  }

  return { state, devices, activeTimeoutMs };
}

function buildPayload(
  state: SyncStateRow,
  devices: DeviceRow[],
  activeTimeoutMs: number,
  nowMs: number
) {
  return {
    serverTime: nowMs,
    state: {
      userId: state.user_id,
      phase: state.phase,
      accumulatedSec: state.accumulated_sec,
      lastRestAt: state.last_rest_at,
      restStartedAt: state.rest_started_at,
      restEndAt: state.rest_end_at,
      snoozeUntil: state.snooze_until,
      workDurationSec: state.work_duration_sec,
      restDurationSec: state.rest_duration_sec,
      idleThresholdSec: state.idle_threshold_sec,
      snoozeDurationSec: state.snooze_duration_sec,
      heartbeatIntervalSec: state.heartbeat_interval_sec,
      reminderLevel: state.reminder_level,
      autoStartRest: state.auto_start_rest === 1,
      todayKey: state.today_key,
      todayActiveSec: state.today_active_sec,
      todayRestCount: state.today_rest_count,
      todaySkipCount: state.today_skip_count,
      updatedAt: state.updated_at,
    },
    devices: devices.map((d) => ({
      deviceId: d.device_id,
      deviceName: d.device_name,
      platform: d.platform,
      status: d.status,
      appVersion: d.app_version,
      heartbeatAt: d.heartbeat_at,
      online: nowMs - d.heartbeat_at <= activeTimeoutMs,
    })),
  };
}

async function readJsonBody(request: Request): Promise<Record<string, unknown>> {
  try {
    const data = await request.json();
    if (data && typeof data === 'object') {
      return data as Record<string, unknown>;
    }
    return {};
  } catch {
    return {};
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const path = url.pathname;

    // 根路径返回内置 Web 看板
    if (request.method === 'GET' && (path === '/' || path === '/index.html')) {
      return new Response(DASHBOARD_HTML, {
        status: 200,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      });
    }

    if (request.method === 'GET' && path === '/api/health') {
      return jsonResponse({ ok: true, serverTime: Date.now() });
    }

    if (!isAuthorized(request, env)) {
      return jsonResponse({ error: 'Unauthorized' }, 401);
    }

    const nowMs = Date.now();
    const tzOffsetMinutes = clampInt(env.TZ_OFFSET_MINUTES, 480, -720, 840);
    const userId = getUserId(request, env);

    try {
      // 查询当前同步状态
      if (request.method === 'GET' && path === '/api/status') {
        const rawState = await ensureState(env.DB, userId, nowMs, tzOffsetMinutes);
        const { state, devices, activeTimeoutMs } = await advanceState(env.DB, rawState, nowMs);
        return jsonResponse(buildPayload(state, devices, activeTimeoutMs, nowMs));
      }

      // 设备心跳上报（同时推进多端累计计时）
      if (request.method === 'POST' && path === '/api/heartbeat') {
        const body = await readJsonBody(request);
        const deviceId = String(body.deviceId || 'unknown').trim().slice(0, 80);
        const deviceName = String(body.deviceName || '未命名设备').trim().slice(0, 80);
        const platform = String(body.platform || 'unknown').trim().slice(0, 32);
        const appVersion = String(body.appVersion || '').trim().slice(0, 32);
        const rawStatus = String(body.status || 'active');
        const status: DeviceStatus =
          rawStatus === 'active' || rawStatus === 'idle' || rawStatus === 'resting' || rawStatus === 'paused'
            ? rawStatus
            : 'idle';

        // 先按旧状态推进流逝时间，再更新本设备最新状态，避免“刚唤醒就把整段睡眠算进来”
        const rawState = await ensureState(env.DB, userId, nowMs, tzOffsetMinutes);
        await advanceState(env.DB, rawState, nowMs);

        await env.DB
          .prepare(
            `INSERT INTO devices (user_id, device_id, device_name, platform, status, app_version, heartbeat_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(user_id, device_id) DO UPDATE SET
               device_name = excluded.device_name,
               platform = excluded.platform,
               status = excluded.status,
               app_version = excluded.app_version,
               heartbeat_at = excluded.heartbeat_at`
          )
          .bind(userId, deviceId, deviceName, platform, status, appVersion, nowMs)
          .run();

        const refreshedState = await ensureState(env.DB, userId, nowMs, tzOffsetMinutes);
        const { state, devices, activeTimeoutMs } = await advanceState(env.DB, refreshedState, nowMs);
        return jsonResponse(buildPayload(state, devices, activeTimeoutMs, nowMs));
      }

      // iPhone / iPad 快捷指令 Webhook
      if (request.method === 'POST' && path === '/api/shortcut') {
        const body = await readJsonBody(request);
        const deviceId = String(body.deviceId || 'ios-shortcut').trim().slice(0, 80);
        const deviceName = String(body.deviceName || 'iPhone/iPad').trim().slice(0, 80);
        const platform = String(body.platform || 'ios').trim().slice(0, 32);
        const action = String(body.action || 'status');

        const rawState = await ensureState(env.DB, userId, nowMs, tzOffsetMinutes);
        await advanceState(env.DB, rawState, nowMs);

        if (action === 'start' || action === 'stop') {
          const status: DeviceStatus = action === 'start' ? 'active' : 'idle';
          await env.DB
            .prepare(
              `INSERT INTO devices (user_id, device_id, device_name, platform, status, app_version, heartbeat_at)
               VALUES (?, ?, ?, ?, ?, 'shortcut', ?)
               ON CONFLICT(user_id, device_id) DO UPDATE SET
                 device_name = excluded.device_name,
                 platform = excluded.platform,
                 status = excluded.status,
                 heartbeat_at = excluded.heartbeat_at`
            )
            .bind(userId, deviceId, deviceName, platform, status, nowMs)
            .run();
        } else if (action === 'rest') {
          await env.DB
            .prepare(
              `UPDATE sync_state
               SET phase = 'working', accumulated_sec = 0, last_rest_at = ?, rest_started_at = 0,
                   rest_end_at = 0, snooze_until = 0, today_rest_count = today_rest_count + 1, updated_at = ?
               WHERE user_id = ?`
            )
            .bind(nowMs, nowMs, userId)
            .run();
        }

        const refreshedState = await ensureState(env.DB, userId, nowMs, tzOffsetMinutes);
        const { state, devices, activeTimeoutMs } = await advanceState(env.DB, refreshedState, nowMs);
        return jsonResponse(buildPayload(state, devices, activeTimeoutMs, nowMs));
      }

      // 开始休息
      if (request.method === 'POST' && path === '/api/rest/start') {
        const rawState = await ensureState(env.DB, userId, nowMs, tzOffsetMinutes);
        await env.DB
          .prepare(
            `UPDATE sync_state
             SET phase = 'resting', rest_started_at = ?, rest_end_at = ?, snooze_until = 0, last_tick_at = ?, updated_at = ?
             WHERE user_id = ?`
          )
          .bind(nowMs, nowMs + rawState.rest_duration_sec * 1000, nowMs, nowMs, userId)
          .run();

        const refreshed = await ensureState(env.DB, userId, nowMs, tzOffsetMinutes);
        const { state, devices, activeTimeoutMs } = await advanceState(env.DB, refreshed, nowMs);
        return jsonResponse(buildPayload(state, devices, activeTimeoutMs, nowMs));
      }

      // 完成休息并清零
      if (request.method === 'POST' && path === '/api/rest/complete') {
        const body = await readJsonBody(request);
        const deviceId = String(body.deviceId || 'unknown').trim().slice(0, 80);
        const rawState = await ensureState(env.DB, userId, nowMs, tzOffsetMinutes);
        const restDur = rawState.rest_started_at > 0
          ? Math.max(0, Math.round((nowMs - rawState.rest_started_at) / 1000))
          : rawState.rest_duration_sec;

        await env.DB
          .prepare(
            `INSERT INTO rest_logs (user_id, device_id, event_type, duration_sec, accumulated_before_sec, created_at)
             VALUES (?, ?, 'rest_complete', ?, ?, ?)`
          )
          .bind(userId, deviceId, restDur, rawState.accumulated_sec, nowMs)
          .run();

        await env.DB
          .prepare(
            `UPDATE sync_state
             SET phase = 'working', accumulated_sec = 0, last_rest_at = ?, rest_started_at = 0,
                 rest_end_at = 0, snooze_until = 0, today_rest_count = today_rest_count + 1,
                 last_tick_at = ?, updated_at = ?
             WHERE user_id = ?`
          )
          .bind(nowMs, nowMs, nowMs, userId)
          .run();

        const refreshed = await ensureState(env.DB, userId, nowMs, tzOffsetMinutes);
        const { state, devices, activeTimeoutMs } = await advanceState(env.DB, refreshed, nowMs);
        return jsonResponse(buildPayload(state, devices, activeTimeoutMs, nowMs));
      }

      // 稍后提醒
      if (request.method === 'POST' && path === '/api/snooze') {
        const body = await readJsonBody(request);
        const deviceId = String(body.deviceId || 'unknown').trim().slice(0, 80);
        const rawState = await ensureState(env.DB, userId, nowMs, tzOffsetMinutes);
        const snoozeSec = clampInt(body.durationSec, rawState.snooze_duration_sec, 60, 3600);

        await env.DB
          .prepare(
            `INSERT INTO rest_logs (user_id, device_id, event_type, duration_sec, accumulated_before_sec, created_at)
             VALUES (?, ?, 'snooze', ?, ?, ?)`
          )
          .bind(userId, deviceId, snoozeSec, rawState.accumulated_sec, nowMs)
          .run();

        await env.DB
          .prepare(
            `UPDATE sync_state
             SET phase = 'snoozed', snooze_until = ?, rest_started_at = 0, rest_end_at = 0, last_tick_at = ?, updated_at = ?
             WHERE user_id = ?`
          )
          .bind(nowMs + snoozeSec * 1000, nowMs, nowMs, userId)
          .run();

        const refreshed = await ensureState(env.DB, userId, nowMs, tzOffsetMinutes);
        const { state, devices, activeTimeoutMs } = await advanceState(env.DB, refreshed, nowMs);
        return jsonResponse(buildPayload(state, devices, activeTimeoutMs, nowMs));
      }

      // 跳过本次休息
      if (request.method === 'POST' && path === '/api/skip') {
        const body = await readJsonBody(request);
        const deviceId = String(body.deviceId || 'unknown').trim().slice(0, 80);
        const rawState = await ensureState(env.DB, userId, nowMs, tzOffsetMinutes);

        await env.DB
          .prepare(
            `INSERT INTO rest_logs (user_id, device_id, event_type, duration_sec, accumulated_before_sec, created_at)
             VALUES (?, ?, 'skip', 0, ?, ?)`
          )
          .bind(userId, deviceId, rawState.accumulated_sec, nowMs)
          .run();

        await env.DB
          .prepare(
            `UPDATE sync_state
             SET phase = 'working', accumulated_sec = 0, rest_started_at = 0, rest_end_at = 0,
                 snooze_until = 0, today_skip_count = today_skip_count + 1, last_tick_at = ?, updated_at = ?
             WHERE user_id = ?`
          )
          .bind(nowMs, nowMs, userId)
          .run();

        const refreshed = await ensureState(env.DB, userId, nowMs, tzOffsetMinutes);
        const { state, devices, activeTimeoutMs } = await advanceState(env.DB, refreshed, nowMs);
        return jsonResponse(buildPayload(state, devices, activeTimeoutMs, nowMs));
      }

      // 更新自定义规则
      if (request.method === 'POST' && path === '/api/settings') {
        const body = await readJsonBody(request);
        const rawState = await ensureState(env.DB, userId, nowMs, tzOffsetMinutes);

        const workDurationSec = clampInt(body.workDurationSec, rawState.work_duration_sec, 60, 14400);
        const restDurationSec = clampInt(body.restDurationSec, rawState.rest_duration_sec, 5, 3600);
        const idleThresholdSec = clampInt(body.idleThresholdSec, rawState.idle_threshold_sec, 30, 3600);
        const snoozeDurationSec = clampInt(body.snoozeDurationSec, rawState.snooze_duration_sec, 60, 3600);
        const heartbeatIntervalSec = clampInt(body.heartbeatIntervalSec, rawState.heartbeat_interval_sec, 10, 120);
        const rawLevel = String(body.reminderLevel || rawState.reminder_level);
        const reminderLevel: ReminderLevel =
          rawLevel === 'light' || rawLevel === 'medium' || rawLevel === 'strong'
            ? rawLevel
            : rawState.reminder_level;
        const autoStartRest =
          typeof body.autoStartRest === 'boolean' ? (body.autoStartRest ? 1 : 0) : rawState.auto_start_rest;

        await env.DB
          .prepare(
            `UPDATE sync_state SET
              work_duration_sec = ?,
              rest_duration_sec = ?,
              idle_threshold_sec = ?,
              snooze_duration_sec = ?,
              heartbeat_interval_sec = ?,
              reminder_level = ?,
              auto_start_rest = ?,
              updated_at = ?
            WHERE user_id = ?`
          )
          .bind(
            workDurationSec,
            restDurationSec,
            idleThresholdSec,
            snoozeDurationSec,
            heartbeatIntervalSec,
            reminderLevel,
            autoStartRest,
            nowMs,
            userId
          )
          .run();

        const refreshed = await ensureState(env.DB, userId, nowMs, tzOffsetMinutes);
        const { state, devices, activeTimeoutMs } = await advanceState(env.DB, refreshed, nowMs);
        return jsonResponse(buildPayload(state, devices, activeTimeoutMs, nowMs));
      }

      // 获取最近休息记录
      if (request.method === 'GET' && path === '/api/history') {
        const limit = clampInt(url.searchParams.get('limit'), 30, 1, 100);
        const { results } = await env.DB
          .prepare(
            `SELECT id, device_id AS deviceId, event_type AS eventType, duration_sec AS durationSec,
                    accumulated_before_sec AS accumulatedBeforeSec, created_at AS createdAt
             FROM rest_logs
             WHERE user_id = ?
             ORDER BY created_at DESC
             LIMIT ?`
          )
          .bind(userId, limit)
          .all();
        return jsonResponse({ logs: results || [] });
      }

      return jsonResponse({ error: 'Not Found' }, 404);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Internal Server Error';
      return jsonResponse({ error: msg }, 500);
    }
  },
};
