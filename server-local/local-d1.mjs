import fs from 'node:fs';
import path from 'node:path';

/**
 * 基于本地 JSON 文件的轻量 D1Database 适配器，供局域网 Node 服务复用 Cloudflare Worker 逻辑
 */
export function createJsonFileD1(filePath) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });

  let data = {
    syncStates: {},
    devices: {},
    restLogs: [],
    nextLogId: 1,
  };

  if (fs.existsSync(filePath)) {
    try {
      const raw = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
      if (raw && typeof raw === 'object') {
        data = {
          syncStates: raw.syncStates || {},
          devices: raw.devices || {},
          restLogs: Array.isArray(raw.restLogs) ? raw.restLogs : [],
          nextLogId: Number(raw.nextLogId) || 1,
        };
      }
    } catch {
      // 损坏的本地状态文件直接从空状态重建
    }
  }

  let writeTimer = null;
  function scheduleSave() {
    if (writeTimer) return;
    writeTimer = setTimeout(() => {
      writeTimer = null;
      const tmp = `${filePath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf-8');
      fs.renameSync(tmp, filePath);
    }, 150);
  }

  function makeStmt(sql, params = []) {
    return {
      bind(...args) {
        return makeStmt(sql, args);
      },
      async run() {
        const s = sql.replace(/\s+/g, ' ').trim();
        if (s.startsWith('INSERT OR IGNORE INTO sync_state')) {
          const [user_id, last_tick_at, today_key, updated_at] = params;
          if (!data.syncStates[user_id]) {
            data.syncStates[user_id] = {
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
            };
            scheduleSave();
          }
          return { success: true };
        }
        if (s.startsWith('INSERT INTO devices')) {
          const hasFixedVersion = s.includes("'shortcut'");
          const [user_id, device_id, device_name, platform, status, ...rest] = params;
          const app_version = hasFixedVersion ? 'shortcut' : rest[0];
          const heartbeat_at = hasFixedVersion ? rest[0] : rest[1];
          data.devices[`${user_id}::${device_id}`] = {
            user_id,
            device_id,
            device_name,
            platform,
            status,
            app_version,
            heartbeat_at,
          };
          scheduleSave();
          return { success: true };
        }
        if (s.startsWith('INSERT INTO rest_logs')) {
          const user_id = params[0];
          const device_id = params[1];
          let event_type = 'rest_complete';
          let duration_sec = 0;
          let accumulated_before_sec = 0;
          let created_at = Date.now();
          if (s.includes("'skip', 0")) {
            event_type = 'skip';
            duration_sec = 0;
            accumulated_before_sec = params[2];
            created_at = params[3];
          } else if (s.includes("'snooze'")) {
            event_type = 'snooze';
            duration_sec = params[2];
            accumulated_before_sec = params[3];
            created_at = params[4];
          } else {
            event_type = 'rest_complete';
            duration_sec = params[2];
            accumulated_before_sec = params[3];
            created_at = params[4];
          }
          data.restLogs.push({
            id: data.nextLogId++,
            user_id,
            device_id,
            event_type,
            duration_sec,
            accumulated_before_sec,
            created_at,
          });
          // 最多保留最近 500 条记录
          if (data.restLogs.length > 500) {
            data.restLogs = data.restLogs.slice(-500);
          }
          scheduleSave();
          return { success: true };
        }
        if (s.startsWith('UPDATE sync_state SET today_key = ?')) {
          const [today_key, updated_at, user_id] = params;
          const row = data.syncStates[user_id];
          if (row) {
            Object.assign(row, {
              today_key,
              today_active_sec: 0,
              today_rest_count: 0,
              today_skip_count: 0,
              updated_at,
            });
            scheduleSave();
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
          const row = data.syncStates[user_id];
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
            scheduleSave();
          }
          return { success: true };
        }
        if (s.includes("SET phase = 'resting', rest_started_at = ?")) {
          const [rest_started_at, rest_end_at, last_tick_at, updated_at, user_id] = params;
          const row = data.syncStates[user_id];
          if (row) {
            Object.assign(row, {
              phase: 'resting',
              rest_started_at,
              rest_end_at,
              snooze_until: 0,
              last_tick_at,
              updated_at,
            });
            scheduleSave();
          }
          return { success: true };
        }
        if (s.includes('today_rest_count = today_rest_count + 1, last_tick_at = ?')) {
          const [last_rest_at, last_tick_at, updated_at, user_id] = params;
          const row = data.syncStates[user_id];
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
            scheduleSave();
          }
          return { success: true };
        }
        if (s.includes('today_rest_count = today_rest_count + 1, updated_at = ?')) {
          const [last_rest_at, updated_at, user_id] = params;
          const row = data.syncStates[user_id];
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
            scheduleSave();
          }
          return { success: true };
        }
        if (s.includes("SET phase = 'snoozed', snooze_until = ?")) {
          const [snooze_until, last_tick_at, updated_at, user_id] = params;
          const row = data.syncStates[user_id];
          if (row) {
            Object.assign(row, {
              phase: 'snoozed',
              snooze_until,
              rest_started_at: 0,
              rest_end_at: 0,
              last_tick_at,
              updated_at,
            });
            scheduleSave();
          }
          return { success: true };
        }
        if (s.includes('today_skip_count = today_skip_count + 1')) {
          const [last_tick_at, updated_at, user_id] = params;
          const row = data.syncStates[user_id];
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
            scheduleSave();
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
          const row = data.syncStates[user_id];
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
            scheduleSave();
          }
          return { success: true };
        }
        throw new Error(`Unhandled run SQL: ${s}`);
      },
      async first() {
        const s = sql.replace(/\s+/g, ' ').trim();
        if (s.startsWith('SELECT * FROM sync_state WHERE user_id = ?')) {
          const row = data.syncStates[params[0]];
          return row ? { ...row } : null;
        }
        throw new Error(`Unhandled first SQL: ${s}`);
      },
      async all() {
        const s = sql.replace(/\s+/g, ' ').trim();
        if (s.startsWith('SELECT * FROM devices WHERE user_id = ?')) {
          const user_id = params[0];
          const results = Object.values(data.devices)
            .filter((d) => d.user_id === user_id)
            .sort((a, b) => b.heartbeat_at - a.heartbeat_at)
            .map((d) => ({ ...d }));
          return { results };
        }
        if (s.includes('FROM rest_logs WHERE user_id = ?')) {
          const [user_id, limit] = params;
          const results = data.restLogs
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
  }

  return {
    prepare(sql) {
      return makeStmt(sql);
    },
  };
}
