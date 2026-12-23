import assert from 'node:assert/strict';
import test from 'node:test';
import worker from './_bundle.mjs';

/**
 * 极简内存版 D1Database mock，仅覆盖 EyeTimer 后端使用的 SQL 语句
 */
function createMockD1() {
  const syncStates = new Map();
  const devices = new Map(); // key: `${user_id}::${device_id}`
  const restLogs = [];
  let nextLogId = 1;

  function makeStmt(sql, params = []) {
    const stmt = {
      bind(...args) {
        return makeStmt(sql, args);
      },
      async run() {
        const s = sql.replace(/\s+/g, ' ').trim();
        if (s.startsWith('INSERT OR IGNORE INTO sync_state')) {
          const [user_id, last_tick_at, today_key, updated_at] = params;
          if (!syncStates.has(user_id)) {
            syncStates.set(user_id, {
              user_id,
              phase: 'working',
              accumulated_sec: 0,
              last_tick_at,
              last_rest_at: 0,
              rest_started_at: 0,
              rest_end_at: 0,
              snooze_until: 0,
              work_duration_sec: 2700,
              rest_duration_sec: 300,
              idle_threshold_sec: 180,
              snooze_duration_sec: 300,
              heartbeat_interval_sec: 30,
              reminder_level: 'strong',
              auto_start_rest: 0,
              today_key,
              today_active_sec: 0,
              today_rest_count: 0,
              today_skip_count: 0,
              updated_at,
            });
          }
          return { success: true };
        }
        if (s.startsWith('INSERT INTO devices')) {
          const hasFixedVersion = s.includes("'shortcut'");
          const [user_id, device_id, device_name, platform, status, ...rest] = params;
          const app_version = hasFixedVersion ? 'shortcut' : rest[0];
          const heartbeat_at = hasFixedVersion ? rest[0] : rest[1];
          devices.set(`${user_id}::${device_id}`, {
            user_id,
            device_id,
            device_name,
            platform,
            status,
            app_version,
            heartbeat_at,
          });
          return { success: true };
        }
        if (s.startsWith('INSERT INTO rest_logs')) {
          const hasSkipLiteral = s.includes("'skip', 0");
          const hasAutoLiteral = s.includes("'rest_complete', ?");
          const user_id = params[0];
          const device_id = params[1];
          let event_type;
          let duration_sec;
          let accumulated_before_sec;
          let created_at;
          if (hasSkipLiteral) {
            event_type = 'skip';
            duration_sec = 0;
            accumulated_before_sec = params[2];
            created_at = params[3];
          } else if (s.includes("'snooze'")) {
            event_type = 'snooze';
            duration_sec = params[2];
            accumulated_before_sec = params[3];
            created_at = params[4];
          } else if (hasAutoLiteral) {
            event_type = 'rest_complete';
            duration_sec = params[2];
            accumulated_before_sec = params[3];
            created_at = params[4];
          } else {
            event_type = 'rest_complete';
            duration_sec = params[2];
            accumulated_before_sec = params[3];
            created_at = params[4];
          }
          restLogs.push({
            id: nextLogId++,
            user_id,
            device_id,
            event_type,
            duration_sec,
            accumulated_before_sec,
            created_at,
          });
          return { success: true };
        }
        if (s.startsWith('UPDATE sync_state SET today_key = ?')) {
          const [today_key, updated_at, user_id] = params;
          const row = syncStates.get(user_id);
          if (row) {
            Object.assign(row, {
              today_key,
              today_active_sec: 0,
              today_rest_count: 0,
              today_skip_count: 0,
              updated_at,
            });
          }
          return { success: true };
        }
        if (s.startsWith('UPDATE sync_state SET phase = ?, accumulated_sec = ?, last_tick_at = ?')) {
          const [
            phase,
            accumulated_sec,
            last_tick_at,
            last_rest_at,
            rest_started_at,
            rest_end_at,
            snooze_until,
            today_active_sec,
            today_rest_count,
            today_skip_count,
            updated_at,
            user_id,
          ] = params;
          const row = syncStates.get(user_id);
          if (row) {
            Object.assign(row, {
              phase,
              accumulated_sec,
              last_tick_at,
              last_rest_at,
              rest_started_at,
              rest_end_at,
              snooze_until,
              today_active_sec,
              today_rest_count,
              today_skip_count,
              updated_at,
            });
          }
          return { success: true };
        }
        if (s.includes("SET phase = 'resting', rest_started_at = ?")) {
          const [rest_started_at, rest_end_at, last_tick_at, updated_at, user_id] = params;
          const row = syncStates.get(user_id);
          if (row) {
            Object.assign(row, {
              phase: 'resting',
              rest_started_at,
              rest_end_at,
              snooze_until: 0,
              last_tick_at,
              updated_at,
            });
          }
          return { success: true };
        }
        if (s.includes("today_rest_count = today_rest_count + 1, last_tick_at = ?")) {
          const [last_rest_at, last_tick_at, updated_at, user_id] = params;
          const row = syncStates.get(user_id);
          if (row) {
            Object.assign(row, {
              phase: 'working',
              accumulated_sec: 0,
              last_rest_at,
              rest_started_at: 0,
              rest_end_at: 0,
              snooze_until: 0,
              today_rest_count: row.today_rest_count + 1,
              last_tick_at,
              updated_at,
            });
          }
          return { success: true };
        }
        if (s.includes("today_rest_count = today_rest_count + 1, updated_at = ?")) {
          const [last_rest_at, updated_at, user_id] = params;
          const row = syncStates.get(user_id);
          if (row) {
            Object.assign(row, {
              phase: 'working',
              accumulated_sec: 0,
              last_rest_at,
              rest_started_at: 0,
              rest_end_at: 0,
              snooze_until: 0,
              today_rest_count: row.today_rest_count + 1,
              updated_at,
            });
          }
          return { success: true };
        }
        if (s.includes("SET phase = 'snoozed', snooze_until = ?")) {
          const [snooze_until, last_tick_at, updated_at, user_id] = params;
          const row = syncStates.get(user_id);
          if (row) {
            Object.assign(row, {
              phase: 'snoozed',
              snooze_until,
              rest_started_at: 0,
              rest_end_at: 0,
              last_tick_at,
              updated_at,
            });
          }
          return { success: true };
        }
        if (s.includes('today_skip_count = today_skip_count + 1')) {
          const [last_tick_at, updated_at, user_id] = params;
          const row = syncStates.get(user_id);
          if (row) {
            Object.assign(row, {
              phase: 'working',
              accumulated_sec: 0,
              rest_started_at: 0,
              rest_end_at: 0,
              snooze_until: 0,
              today_skip_count: row.today_skip_count + 1,
              last_tick_at,
              updated_at,
            });
          }
          return { success: true };
        }
        if (s.includes('SET work_duration_sec = ?, rest_duration_sec = ?')) {
          const [
            work_duration_sec,
            rest_duration_sec,
            idle_threshold_sec,
            snooze_duration_sec,
            heartbeat_interval_sec,
            reminder_level,
            auto_start_rest,
            updated_at,
            user_id,
          ] = params;
          const row = syncStates.get(user_id);
          if (row) {
            Object.assign(row, {
              work_duration_sec,
              rest_duration_sec,
              idle_threshold_sec,
              snooze_duration_sec,
              heartbeat_interval_sec,
              reminder_level,
              auto_start_rest,
              updated_at,
            });
          }
          return { success: true };
        }
        throw new Error(`Unhandled run SQL: ${s}`);
      },
      async first() {
        const s = sql.replace(/\s+/g, ' ').trim();
        if (s.startsWith('SELECT * FROM sync_state WHERE user_id = ?')) {
          const row = syncStates.get(params[0]);
          return row ? { ...row } : null;
        }
        throw new Error(`Unhandled first SQL: ${s}`);
      },
      async all() {
        const s = sql.replace(/\s+/g, ' ').trim();
        if (s.startsWith('SELECT * FROM devices WHERE user_id = ?')) {
          const user_id = params[0];
          const results = [...devices.values()]
            .filter((d) => d.user_id === user_id)
            .sort((a, b) => b.heartbeat_at - a.heartbeat_at)
            .map((d) => ({ ...d }));
          return { results };
        }
        if (s.includes('FROM rest_logs WHERE user_id = ?')) {
          const [user_id, limit] = params;
          const results = restLogs
            .filter((r) => r.user_id === user_id)
            .sort((a, b) => b.created_at - a.created_at)
            .slice(0, limit)
            .map((r) => ({
              id: r.id,
              deviceId: r.device_id,
              eventType: r.event_type,
              durationSec: r.duration_sec,
              accumulatedBeforeSec: r.accumulated_before_sec,
              createdAt: r.created_at,
            }));
          return { results };
        }
        throw new Error(`Unhandled all SQL: ${s}`);
      },
    };
    return stmt;
  }

  return {
    prepare(sql) {
      return makeStmt(sql);
    },
  };
}

async function req(env, path, { method = 'GET', body, headers = {} } = {}) {
  const init = {
    method,
    headers: { 'Content-Type': 'application/json', ...headers },
  };
  if (body !== undefined) {
    init.body = JSON.stringify(body);
  }
  return worker.fetch(new Request(`https://example.com${path}`, init), env);
}

test('health check and dashboard return 200', async () => {
  const env = { DB: createMockD1(), DEFAULT_USER_ID: 'u1', TZ_OFFSET_MINUTES: '480' };
  const h = await req(env, '/api/health');
  assert.equal(h.status, 200);
  const hJson = await h.json();
  assert.equal(hJson.ok, true);

  const d = await req(env, '/');
  assert.equal(d.status, 200);
  const html = await d.text();
  assert.ok(html.includes('EyeTimer'));
});

test('bearer token auth blocks unauthorized requests', async () => {
  const env = { DB: createMockD1(), API_TOKEN: 'secret123', DEFAULT_USER_ID: 'u1' };
  const r1 = await req(env, '/api/status');
  assert.equal(r1.status, 401);

  const r2 = await req(env, '/api/status', {
    headers: { Authorization: 'Bearer secret123' },
  });
  assert.equal(r2.status, 200);
});

test('multi-device active heartbeats do not double-count elapsed time', async () => {
  const origNow = Date.now;
  let now = 1_760_000_000_000;
  Date.now = () => now;
  try {
    const env = { DB: createMockD1(), DEFAULT_USER_ID: 'u1', TZ_OFFSET_MINUTES: '480' };

    // t=0: 两台设备同时活跃
    await req(env, '/api/heartbeat', {
      method: 'POST',
      body: { deviceId: 'win-1', deviceName: 'Windows', platform: 'windows', status: 'active' },
    });
    await req(env, '/api/heartbeat', {
      method: 'POST',
      body: { deviceId: 'ios-1', deviceName: 'iPhone', platform: 'ios', status: 'active' },
    });

    // t=+30s: 两台设备再次上报心跳
    now += 30_000;
    const rWin = await (
      await req(env, '/api/heartbeat', {
        method: 'POST',
        body: { deviceId: 'win-1', deviceName: 'Windows', platform: 'windows', status: 'active' },
      })
    ).json();
    const rIos = await (
      await req(env, '/api/heartbeat', {
        method: 'POST',
        body: { deviceId: 'ios-1', deviceName: 'iPhone', platform: 'ios', status: 'active' },
      })
    ).json();

    assert.equal(rWin.state.accumulatedSec, 30);
    assert.equal(rIos.state.accumulatedSec, 30);
    assert.equal(rIos.devices.length, 2);

    // 模拟设备睡眠 1 小时后唤醒：因所有设备均已超时离线，睡眠期间计入 0s
    now += 3_600_000;
    const rWake = await (
      await req(env, '/api/heartbeat', {
        method: 'POST',
        body: { deviceId: 'win-1', deviceName: 'Windows', platform: 'windows', status: 'active' },
      })
    ).json();
    assert.equal(rWake.state.accumulatedSec, 30);
  } finally {
    Date.now = origNow;
  }
});

test('full lifecycle: settings -> due -> snooze -> rest -> complete -> skip -> history -> shortcut', async () => {
  const origNow = Date.now;
  let now = 1_760_000_000_000;
  Date.now = () => now;
  try {
    const env = { DB: createMockD1(), DEFAULT_USER_ID: 'u1', TZ_OFFSET_MINUTES: '480' };

    // 自定义规则：60秒工作、20秒休息、60秒稍后提醒
    const sResp = await (
      await req(env, '/api/settings', {
        method: 'POST',
        body: { workDurationSec: 60, restDurationSec: 20, snoozeDurationSec: 60, reminderLevel: 'medium' },
      })
    ).json();
    assert.equal(sResp.state.workDurationSec, 60);
    assert.equal(sResp.state.reminderLevel, 'medium');

    // 通过 iOS 快捷指令开始用眼
    await req(env, '/api/shortcut', {
      method: 'POST',
      body: { deviceId: 'ipad-1', deviceName: 'iPad', platform: 'ipados', action: 'start' },
    });

    // 推进 65 秒，触发 due
    now += 65_000;
    const dueResp = await (await req(env, '/api/status')).json();
    assert.equal(dueResp.state.phase, 'due');
    assert.equal(dueResp.state.accumulatedSec, 65);

    // 稍后提醒 60s
    const snzResp = await (await req(env, '/api/snooze', { method: 'POST', body: { deviceId: 'ipad-1' } })).json();
    assert.equal(snzResp.state.phase, 'snoozed');

    // 61 秒后重新变为 due
    now += 61_000;
    const reDue = await (await req(env, '/api/status')).json();
    assert.equal(reDue.state.phase, 'due');

    // 开始并完成休息
    await req(env, '/api/rest/start', { method: 'POST', body: { deviceId: 'ipad-1' } });
    now += 20_000;
    const doneRest = await (await req(env, '/api/status')).json();
    assert.equal(doneRest.state.phase, 'working');
    assert.equal(doneRest.state.accumulatedSec, 0);
    assert.equal(doneRest.state.todayRestCount, 1);

    // 跳过一次
    const skipResp = await (await req(env, '/api/skip', { method: 'POST', body: { deviceId: 'ipad-1' } })).json();
    assert.equal(skipResp.state.todaySkipCount, 1);

    // 快捷指令一键停止与完成休息
    await req(env, '/api/shortcut', {
      method: 'POST',
      body: { deviceId: 'ipad-1', action: 'stop' },
    });
    const scRest = await (
      await req(env, '/api/shortcut', {
        method: 'POST',
        body: { deviceId: 'ipad-1', action: 'rest' },
      })
    ).json();
    assert.equal(scRest.state.todayRestCount, 2);

    // 查询历史记录
    const hist = await (await req(env, '/api/history')).json();
    assert.equal(hist.logs.length, 3); // snooze + rest_complete + skip
  } finally {
    Date.now = origNow;
  }
});
