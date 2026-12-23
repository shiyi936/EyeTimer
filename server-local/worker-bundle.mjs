// src/dashboard.ts
var DASHBOARD_HTML = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <title>EyeTimer \u591A\u7AEF\u62A4\u773C\u770B\u677F</title>
  <style>
    :root {
      --bg: #f3f7f4;
      --card: #ffffff;
      --text: #1b2a22;
      --muted: #62756a;
      --accent: #2f7d57;
      --accent-soft: #e3f1ea;
      --warn: #c77d18;
      --warn-soft: #fdf2e1;
      --danger: #b8423a;
      --border: #dce6df;
    }
    @media (prefers-color-scheme: dark) {
      :root {
        --bg: #111814;
        --card: #1a241f;
        --text: #e7f0eb;
        --muted: #93a89c;
        --accent: #5ab888;
        --accent-soft: #1f3329;
        --warn: #e09f3e;
        --warn-soft: #332919;
        --danger: #e06c64;
        --border: #2a3a31;
      }
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
      background: var(--bg);
      color: var(--text);
      min-height: 100vh;
      padding: 20px 16px 40px;
    }
    .container { max-width: 680px; margin: 0 auto; display: flex; flex-direction: column; gap: 16px; }
    header { display: flex; align-items: center; justify-content: space-between; }
    header h1 { font-size: 20px; font-weight: 700; display: flex; align-items: center; gap: 8px; }
    .badge {
      padding: 4px 10px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 600;
      background: var(--accent-soft);
      color: var(--accent);
    }
    .badge.due, .badge.snoozed { background: var(--warn-soft); color: var(--warn); }
    .card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 18px;
      padding: 20px;
    }
    .timer-wrap { text-align: center; padding: 12px 0; }
    .timer-label { font-size: 13px; color: var(--muted); margin-bottom: 6px; }
    .timer-value { font-size: 52px; font-weight: 700; font-variant-numeric: tabular-nums; letter-spacing: 1px; }
    .progress-bar {
      width: 100%; height: 10px; border-radius: 999px;
      background: var(--accent-soft); overflow: hidden; margin-top: 16px;
    }
    .progress-fill { height: 100%; background: var(--accent); transition: width 0.4s ease; }
    .progress-fill.due { background: var(--warn); }
    .actions { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; margin-top: 18px; }
    button {
      border: 1px solid var(--border);
      background: var(--card);
      color: var(--text);
      border-radius: 12px;
      padding: 12px 14px;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
    }
    button.primary { background: var(--accent); color: #fff; border-color: var(--accent); }
    button.warn { background: var(--warn-soft); color: var(--warn); border-color: transparent; }
    button:active { opacity: 0.85; }
    .stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; text-align: center; }
    .stat-num { font-size: 22px; font-weight: 700; font-variant-numeric: tabular-nums; }
    .stat-label { font-size: 12px; color: var(--muted); margin-top: 2px; }
    .section-title { font-size: 14px; font-weight: 700; margin-bottom: 12px; color: var(--muted); }
    .device-list { display: flex; flex-direction: column; gap: 8px; }
    .device-item {
      display: flex; align-items: center; justify-content: space-between;
      padding: 10px 12px; border-radius: 12px; background: var(--bg);
      font-size: 13px;
    }
    .dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; margin-right: 6px; background: var(--muted); }
    .dot.active { background: var(--accent); }
    .dot.resting { background: var(--warn); }
    .form-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; }
    label { display: flex; flex-direction: column; gap: 6px; font-size: 13px; color: var(--muted); }
    input, select {
      border: 1px solid var(--border); border-radius: 10px;
      background: var(--bg); color: var(--text);
      padding: 9px 10px; font-size: 14px;
    }
    .token-row { display: flex; gap: 8px; margin-bottom: 10px; }
    .token-row input { flex: 1; }
    .hint { font-size: 12px; color: var(--muted); margin-top: 8px; line-height: 1.5; }
    .error { color: var(--danger); font-size: 13px; margin-top: 8px; }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <h1>EyeTimer</h1>
      <span id="phaseBadge" class="badge">\u52A0\u8F7D\u4E2D</span>
    </header>

    <div class="card">
      <div class="timer-wrap">
        <div id="timerLabel" class="timer-label">\u8DDD\u4E0B\u6B21\u4F11\u606F</div>
        <div id="timerValue" class="timer-value">--:--</div>
        <div class="progress-bar"><div id="progressFill" class="progress-fill" style="width:0%"></div></div>
      </div>
      <div class="actions">
        <button class="primary" onclick="doAction('/api/rest/complete')">\u5B8C\u6210\u4F11\u606F\u5E76\u6E05\u96F6</button>
        <button class="warn" onclick="doAction('/api/rest/start')">\u7ACB\u5373\u5F00\u59CB\u4F11\u606F</button>
        <button onclick="doAction('/api/snooze')">\u7A0D\u540E\u63D0\u9192</button>
        <button onclick="doAction('/api/skip')">\u8DF3\u8FC7\u672C\u6B21</button>
      </div>
      <div id="errorMsg" class="error"></div>
    </div>

    <div class="card">
      <div class="section-title">\u4ECA\u65E5\u7EDF\u8BA1</div>
      <div class="stats">
        <div><div id="statActive" class="stat-num">0m</div><div class="stat-label">\u7D2F\u8BA1\u7528\u773C</div></div>
        <div><div id="statRest" class="stat-num">0</div><div class="stat-label">\u5B8C\u6210\u4F11\u606F</div></div>
        <div><div id="statSkip" class="stat-num">0</div><div class="stat-label">\u8DF3\u8FC7\u6B21\u6570</div></div>
      </div>
    </div>

    <div class="card">
      <div class="section-title">\u5DF2\u8FDE\u63A5\u8BBE\u5907</div>
      <div id="deviceList" class="device-list"><div class="hint">\u6682\u65E0\u8BBE\u5907\u5FC3\u8DF3</div></div>
    </div>

    <div class="card">
      <div class="section-title">\u81EA\u5B9A\u4E49\u62A4\u773C\u89C4\u5219</div>
      <div class="form-grid">
        <label>\u5DE5\u4F5C\u65F6\u957F\uFF08\u5206\u949F\uFF09<input id="workMin" type="number" min="1" max="240" /></label>
        <label>\u4F11\u606F\u65F6\u957F\uFF08\u79D2\uFF09<input id="restSec" type="number" min="5" max="3600" /></label>
        <label>\u95F2\u7F6E\u6682\u505C\uFF08\u79D2\uFF09<input id="idleSec" type="number" min="30" max="1800" /></label>
        <label>\u7A0D\u540E\u63D0\u9192\uFF08\u5206\u949F\uFF09<input id="snoozeMin" type="number" min="1" max="60" /></label>
        <label>\u63D0\u9192\u5F3A\u5EA6
          <select id="reminderLevel">
            <option value="light">\u8F7B\u63D0\u9192\uFF08\u901A\u77E5/\u63D0\u793A\u97F3\uFF09</option>
            <option value="medium">\u4E2D\u63D0\u9192\uFF08\u60AC\u6D6E\u5012\u8BA1\u65F6\uFF09</option>
            <option value="strong">\u5F3A\u63D0\u9192\uFF08\u5168\u5C4F\u906E\u7F69\uFF09</option>
          </select>
        </label>
        <label>\u9274\u6743 Token\uFF08\u53EF\u9009\uFF09<input id="apiToken" type="password" placeholder="\u672A\u8BBE\u7F6E\u5219\u7559\u7A7A" /></label>
      </div>
      <div class="actions" style="margin-top:14px;">
        <button class="primary" onclick="saveSettings()">\u4FDD\u5B58\u89C4\u5219</button>
        <button onclick="fetchStatus()">\u7ACB\u5373\u5237\u65B0</button>
      </div>
      <div class="hint">\u63D0\u793A\uFF1AWindows / iPhone / iPad \u5BA2\u6237\u7AEF\u586B\u540C\u4E00\u4E2A\u540E\u7AEF\u5730\u5740\u5373\u53EF\u591A\u7AEF\u7D2F\u8BA1\u7528\u773C\u65F6\u957F\u3002</div>
    </div>
  </div>

  <script>
    const tokenInput = document.getElementById('apiToken');
    tokenInput.value = localStorage.getItem('eyetimer_token') || '';
    tokenInput.addEventListener('change', () => localStorage.setItem('eyetimer_token', tokenInput.value.trim()));

    let latestState = null;
    let formInitialized = false;

    function headers() {
      const h = { 'Content-Type': 'application/json' };
      const t = (tokenInput.value || '').trim();
      if (t) h['Authorization'] = 'Bearer ' + t;
      return h;
    }

    function fmtMMSS(sec) {
      sec = Math.max(0, Math.floor(sec));
      const m = Math.floor(sec / 60);
      const s = sec % 60;
      return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
    }

    function fmtDuration(sec) {
      const m = Math.floor(sec / 60);
      if (m < 60) return m + 'm';
      return Math.floor(m / 60) + 'h ' + (m % 60) + 'm';
    }

    async function fetchStatus() {
      try {
        const res = await fetch('/api/status', { headers: headers() });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        latestState = data;
        document.getElementById('errorMsg').textContent = '';
        render(data);
      } catch (e) {
        document.getElementById('errorMsg').textContent = '\u540C\u6B65\u5931\u8D25\uFF1A' + e.message;
      }
    }

    function render(data) {
      const s = data.state;
      const badge = document.getElementById('phaseBadge');
      const label = document.getElementById('timerLabel');
      const val = document.getElementById('timerValue');
      const fill = document.getElementById('progressFill');

      const map = {
        working: '\u7528\u773C\u4E2D',
        due: '\u8BE5\u4F11\u606F\u5566',
        resting: '\u4F11\u606F\u5012\u8BA1\u65F6',
        snoozed: '\u7A0D\u540E\u63D0\u9192'
      };
      badge.textContent = map[s.phase] || s.phase;
      badge.className = 'badge ' + s.phase;

      if (s.phase === 'resting') {
        const remain = Math.max(0, Math.ceil((s.restEndAt - data.serverTime) / 1000));
        label.textContent = '\u6B63\u5728\u4F11\u606F\uFF0C\u8BF7\u8FDC\u773A\u653E\u677E';
        val.textContent = fmtMMSS(remain);
        const pct = Math.min(100, ((s.restDurationSec - remain) / Math.max(1, s.restDurationSec)) * 100);
        fill.style.width = pct + '%';
        fill.className = 'progress-fill';
      } else if (s.phase === 'snoozed') {
        const remain = Math.max(0, Math.ceil((s.snoozeUntil - data.serverTime) / 1000));
        label.textContent = '\u7A0D\u540E\u63D0\u9192\u5012\u8BA1\u65F6';
        val.textContent = fmtMMSS(remain);
        fill.style.width = '100%';
        fill.className = 'progress-fill due';
      } else {
        const remain = Math.max(0, s.workDurationSec - s.accumulatedSec);
        label.textContent = s.phase === 'due' ? '\u5DF2\u5230\u8FBE\u4F11\u606F\u65F6\u95F4' : '\u8DDD\u4E0B\u6B21\u4F11\u606F';
        val.textContent = fmtMMSS(remain);
        const pct = Math.min(100, (s.accumulatedSec / Math.max(1, s.workDurationSec)) * 100);
        fill.style.width = pct + '%';
        fill.className = 'progress-fill' + (s.phase === 'due' ? ' due' : '');
      }

      document.getElementById('statActive').textContent = fmtDuration(s.todayActiveSec);
      document.getElementById('statRest').textContent = s.todayRestCount;
      document.getElementById('statSkip').textContent = s.todaySkipCount;

      const list = document.getElementById('deviceList');
      if (!data.devices || data.devices.length === 0) {
        list.innerHTML = '<div class="hint">\u6682\u65E0\u8BBE\u5907\u5FC3\u8DF3</div>';
      } else {
        list.innerHTML = data.devices.map(d => {
          const ago = Math.max(0, Math.floor((data.serverTime - d.heartbeatAt) / 1000));
          const dotClass = d.online && d.status === 'active' ? 'active' : (d.status === 'resting' ? 'resting' : '');
          const statusText = d.online ? (d.status === 'active' ? '\u6D3B\u8DC3' : d.status === 'resting' ? '\u4F11\u606F\u4E2D' : '\u95F2\u7F6E') : '\u79BB\u7EBF';
          return '<div class="device-item">' +
            '<div><span class="dot ' + dotClass + '"></span><strong>' + escapeHtml(d.deviceName) + '</strong> <span style="color:var(--muted)">(' + escapeHtml(d.platform) + ')</span></div>' +
            '<div style="color:var(--muted)">' + statusText + ' \xB7 ' + ago + 's\u524D</div>' +
          '</div>';
        }).join('');
      }

      if (!formInitialized) {
        document.getElementById('workMin').value = Math.round(s.workDurationSec / 60);
        document.getElementById('restSec').value = s.restDurationSec;
        document.getElementById('idleSec').value = s.idleThresholdSec;
        document.getElementById('snoozeMin').value = Math.round(s.snoozeDurationSec / 60);
        document.getElementById('reminderLevel').value = s.reminderLevel;
        formInitialized = true;
      }
    }

    function escapeHtml(str) {
      return String(str).replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
    }

    async function doAction(path) {
      try {
        const res = await fetch(path, {
          method: 'POST',
          headers: headers(),
          body: JSON.stringify({ deviceId: 'web-dashboard' })
        });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        latestState = data;
        render(data);
      } catch (e) {
        document.getElementById('errorMsg').textContent = '\u64CD\u4F5C\u5931\u8D25\uFF1A' + e.message;
      }
    }

    async function saveSettings() {
      const payload = {
        workDurationSec: Math.max(60, Number(document.getElementById('workMin').value || 45) * 60),
        restDurationSec: Math.max(5, Number(document.getElementById('restSec').value || 300)),
        idleThresholdSec: Math.max(30, Number(document.getElementById('idleSec').value || 180)),
        snoozeDurationSec: Math.max(60, Number(document.getElementById('snoozeMin').value || 5) * 60),
        reminderLevel: document.getElementById('reminderLevel').value
      };
      try {
        const res = await fetch('/api/settings', {
          method: 'POST',
          headers: headers(),
          body: JSON.stringify(payload)
        });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        latestState = data;
        render(data);
      } catch (e) {
        document.getElementById('errorMsg').textContent = '\u4FDD\u5B58\u5931\u8D25\uFF1A' + e.message;
      }
    }

    fetchStatus();
    setInterval(fetchStatus, 10000);
  </script>
</body>
</html>`;

// src/index.ts
var MAX_DELTA_SEC = 120;
var CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-User-Id"
};
function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...CORS_HEADERS
    }
  });
}
function getTodayKey(nowMs, tzOffsetMinutes) {
  const shifted = new Date(nowMs + tzOffsetMinutes * 60 * 1e3);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const d = String(shifted.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
function isAuthorized(request, env) {
  const expected = (env.API_TOKEN || "").trim();
  if (!expected)
    return true;
  const auth = request.headers.get("Authorization") || "";
  if (auth === `Bearer ${expected}`)
    return true;
  const url = new URL(request.url);
  if (url.searchParams.get("token") === expected)
    return true;
  return false;
}
function getUserId(request, env) {
  const headerUser = (request.headers.get("X-User-Id") || "").trim();
  if (headerUser && /^[a-zA-Z0-9_-]{1,64}$/.test(headerUser)) {
    return headerUser;
  }
  return (env.DEFAULT_USER_ID || "default").trim() || "default";
}
function clampInt(value, fallback, min, max) {
  if (value === null || value === void 0 || value === "")
    return fallback;
  const n = Number(value);
  if (!Number.isFinite(n))
    return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}
async function ensureState(db, userId, nowMs, tzOffsetMinutes) {
  const todayKey = getTodayKey(nowMs, tzOffsetMinutes);
  await db.prepare(
    `INSERT OR IGNORE INTO sync_state (
        user_id, last_tick_at, today_key, updated_at
      ) VALUES (?, ?, ?, ?)`
  ).bind(userId, nowMs, todayKey, nowMs).run();
  const row = await db.prepare("SELECT * FROM sync_state WHERE user_id = ?").bind(userId).first();
  if (!row) {
    throw new Error("Failed to load sync_state");
  }
  if (row.today_key !== todayKey) {
    row.today_key = todayKey;
    row.today_active_sec = 0;
    row.today_rest_count = 0;
    row.today_skip_count = 0;
    await db.prepare(
      `UPDATE sync_state
         SET today_key = ?, today_active_sec = 0, today_rest_count = 0, today_skip_count = 0, updated_at = ?
         WHERE user_id = ?`
    ).bind(todayKey, nowMs, userId).run();
  }
  return row;
}
async function advanceState(db, state, nowMs) {
  const activeTimeoutMs = Math.max(state.heartbeat_interval_sec * 2.5, 90) * 1e3;
  const { results } = await db.prepare("SELECT * FROM devices WHERE user_id = ? ORDER BY heartbeat_at DESC").bind(state.user_id).all();
  const devices = results || [];
  const anyActive = devices.some(
    (d) => d.status === "active" && nowMs - d.heartbeat_at <= activeTimeoutMs
  );
  let changed = false;
  if (state.phase === "resting" && state.rest_end_at > 0 && nowMs >= state.rest_end_at) {
    const restDur = Math.max(0, Math.round((state.rest_end_at - state.rest_started_at) / 1e3));
    await db.prepare(
      `INSERT INTO rest_logs (user_id, device_id, event_type, duration_sec, accumulated_before_sec, created_at)
         VALUES (?, ?, 'rest_complete', ?, ?, ?)`
    ).bind(state.user_id, "auto", restDur, state.accumulated_sec, nowMs).run();
    state.phase = "working";
    state.accumulated_sec = 0;
    state.last_rest_at = nowMs;
    state.rest_started_at = 0;
    state.rest_end_at = 0;
    state.today_rest_count += 1;
    changed = true;
  }
  if (state.phase === "snoozed" && state.snooze_until > 0 && nowMs >= state.snooze_until) {
    state.phase = "due";
    state.snooze_until = 0;
    changed = true;
  }
  const elapsedSec = state.last_tick_at > 0 ? Math.floor((nowMs - state.last_tick_at) / 1e3) : 0;
  if (state.phase === "working" && anyActive && elapsedSec > 0) {
    const delta = Math.min(elapsedSec, MAX_DELTA_SEC);
    state.accumulated_sec += delta;
    state.today_active_sec += delta;
    if (state.accumulated_sec >= state.work_duration_sec) {
      if (state.auto_start_rest === 1) {
        state.phase = "resting";
        state.rest_started_at = nowMs;
        state.rest_end_at = nowMs + state.rest_duration_sec * 1e3;
      } else {
        state.phase = "due";
      }
    }
    changed = true;
  }
  if (elapsedSec > 0 || changed) {
    state.last_tick_at = nowMs;
    state.updated_at = nowMs;
    await db.prepare(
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
    ).bind(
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
    ).run();
  }
  return { state, devices, activeTimeoutMs };
}
function buildPayload(state, devices, activeTimeoutMs, nowMs) {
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
      updatedAt: state.updated_at
    },
    devices: devices.map((d) => ({
      deviceId: d.device_id,
      deviceName: d.device_name,
      platform: d.platform,
      status: d.status,
      appVersion: d.app_version,
      heartbeatAt: d.heartbeat_at,
      online: nowMs - d.heartbeat_at <= activeTimeoutMs
    }))
  };
}
async function readJsonBody(request) {
  try {
    const data = await request.json();
    if (data && typeof data === "object") {
      return data;
    }
    return {};
  } catch {
    return {};
  }
}
var src_default = {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }
    const url = new URL(request.url);
    const path = url.pathname;
    if (request.method === "GET" && (path === "/" || path === "/index.html")) {
      return new Response(DASHBOARD_HTML, {
        status: 200,
        headers: { "Content-Type": "text/html; charset=utf-8" }
      });
    }
    if (request.method === "GET" && path === "/api/health") {
      return jsonResponse({ ok: true, serverTime: Date.now() });
    }
    if (!isAuthorized(request, env)) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }
    const nowMs = Date.now();
    const tzOffsetMinutes = clampInt(env.TZ_OFFSET_MINUTES, 480, -720, 840);
    const userId = getUserId(request, env);
    try {
      if (request.method === "GET" && path === "/api/status") {
        const rawState = await ensureState(env.DB, userId, nowMs, tzOffsetMinutes);
        const { state, devices, activeTimeoutMs } = await advanceState(env.DB, rawState, nowMs);
        return jsonResponse(buildPayload(state, devices, activeTimeoutMs, nowMs));
      }
      if (request.method === "POST" && path === "/api/heartbeat") {
        const body = await readJsonBody(request);
        const deviceId = String(body.deviceId || "unknown").trim().slice(0, 80);
        const deviceName = String(body.deviceName || "\u672A\u547D\u540D\u8BBE\u5907").trim().slice(0, 80);
        const platform = String(body.platform || "unknown").trim().slice(0, 32);
        const appVersion = String(body.appVersion || "").trim().slice(0, 32);
        const rawStatus = String(body.status || "active");
        const status = rawStatus === "active" || rawStatus === "idle" || rawStatus === "resting" || rawStatus === "paused" ? rawStatus : "idle";
        const rawState = await ensureState(env.DB, userId, nowMs, tzOffsetMinutes);
        await advanceState(env.DB, rawState, nowMs);
        await env.DB.prepare(
          `INSERT INTO devices (user_id, device_id, device_name, platform, status, app_version, heartbeat_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(user_id, device_id) DO UPDATE SET
               device_name = excluded.device_name,
               platform = excluded.platform,
               status = excluded.status,
               app_version = excluded.app_version,
               heartbeat_at = excluded.heartbeat_at`
        ).bind(userId, deviceId, deviceName, platform, status, appVersion, nowMs).run();
        const refreshedState = await ensureState(env.DB, userId, nowMs, tzOffsetMinutes);
        const { state, devices, activeTimeoutMs } = await advanceState(env.DB, refreshedState, nowMs);
        return jsonResponse(buildPayload(state, devices, activeTimeoutMs, nowMs));
      }
      if (request.method === "POST" && path === "/api/shortcut") {
        const body = await readJsonBody(request);
        const deviceId = String(body.deviceId || "ios-shortcut").trim().slice(0, 80);
        const deviceName = String(body.deviceName || "iPhone/iPad").trim().slice(0, 80);
        const platform = String(body.platform || "ios").trim().slice(0, 32);
        const action = String(body.action || "status");
        const rawState = await ensureState(env.DB, userId, nowMs, tzOffsetMinutes);
        await advanceState(env.DB, rawState, nowMs);
        if (action === "start" || action === "stop") {
          const status = action === "start" ? "active" : "idle";
          await env.DB.prepare(
            `INSERT INTO devices (user_id, device_id, device_name, platform, status, app_version, heartbeat_at)
               VALUES (?, ?, ?, ?, ?, 'shortcut', ?)
               ON CONFLICT(user_id, device_id) DO UPDATE SET
                 device_name = excluded.device_name,
                 platform = excluded.platform,
                 status = excluded.status,
                 heartbeat_at = excluded.heartbeat_at`
          ).bind(userId, deviceId, deviceName, platform, status, nowMs).run();
        } else if (action === "rest") {
          await env.DB.prepare(
            `UPDATE sync_state
               SET phase = 'working', accumulated_sec = 0, last_rest_at = ?, rest_started_at = 0,
                   rest_end_at = 0, snooze_until = 0, today_rest_count = today_rest_count + 1, updated_at = ?
               WHERE user_id = ?`
          ).bind(nowMs, nowMs, userId).run();
        }
        const refreshedState = await ensureState(env.DB, userId, nowMs, tzOffsetMinutes);
        const { state, devices, activeTimeoutMs } = await advanceState(env.DB, refreshedState, nowMs);
        return jsonResponse(buildPayload(state, devices, activeTimeoutMs, nowMs));
      }
      if (request.method === "POST" && path === "/api/rest/start") {
        const rawState = await ensureState(env.DB, userId, nowMs, tzOffsetMinutes);
        await env.DB.prepare(
          `UPDATE sync_state
             SET phase = 'resting', rest_started_at = ?, rest_end_at = ?, snooze_until = 0, last_tick_at = ?, updated_at = ?
             WHERE user_id = ?`
        ).bind(nowMs, nowMs + rawState.rest_duration_sec * 1e3, nowMs, nowMs, userId).run();
        const refreshed = await ensureState(env.DB, userId, nowMs, tzOffsetMinutes);
        const { state, devices, activeTimeoutMs } = await advanceState(env.DB, refreshed, nowMs);
        return jsonResponse(buildPayload(state, devices, activeTimeoutMs, nowMs));
      }
      if (request.method === "POST" && path === "/api/rest/complete") {
        const body = await readJsonBody(request);
        const deviceId = String(body.deviceId || "unknown").trim().slice(0, 80);
        const rawState = await ensureState(env.DB, userId, nowMs, tzOffsetMinutes);
        const restDur = rawState.rest_started_at > 0 ? Math.max(0, Math.round((nowMs - rawState.rest_started_at) / 1e3)) : rawState.rest_duration_sec;
        await env.DB.prepare(
          `INSERT INTO rest_logs (user_id, device_id, event_type, duration_sec, accumulated_before_sec, created_at)
             VALUES (?, ?, 'rest_complete', ?, ?, ?)`
        ).bind(userId, deviceId, restDur, rawState.accumulated_sec, nowMs).run();
        await env.DB.prepare(
          `UPDATE sync_state
             SET phase = 'working', accumulated_sec = 0, last_rest_at = ?, rest_started_at = 0,
                 rest_end_at = 0, snooze_until = 0, today_rest_count = today_rest_count + 1,
                 last_tick_at = ?, updated_at = ?
             WHERE user_id = ?`
        ).bind(nowMs, nowMs, nowMs, userId).run();
        const refreshed = await ensureState(env.DB, userId, nowMs, tzOffsetMinutes);
        const { state, devices, activeTimeoutMs } = await advanceState(env.DB, refreshed, nowMs);
        return jsonResponse(buildPayload(state, devices, activeTimeoutMs, nowMs));
      }
      if (request.method === "POST" && path === "/api/snooze") {
        const body = await readJsonBody(request);
        const deviceId = String(body.deviceId || "unknown").trim().slice(0, 80);
        const rawState = await ensureState(env.DB, userId, nowMs, tzOffsetMinutes);
        const snoozeSec = clampInt(body.durationSec, rawState.snooze_duration_sec, 60, 3600);
        await env.DB.prepare(
          `INSERT INTO rest_logs (user_id, device_id, event_type, duration_sec, accumulated_before_sec, created_at)
             VALUES (?, ?, 'snooze', ?, ?, ?)`
        ).bind(userId, deviceId, snoozeSec, rawState.accumulated_sec, nowMs).run();
        await env.DB.prepare(
          `UPDATE sync_state
             SET phase = 'snoozed', snooze_until = ?, rest_started_at = 0, rest_end_at = 0, last_tick_at = ?, updated_at = ?
             WHERE user_id = ?`
        ).bind(nowMs + snoozeSec * 1e3, nowMs, nowMs, userId).run();
        const refreshed = await ensureState(env.DB, userId, nowMs, tzOffsetMinutes);
        const { state, devices, activeTimeoutMs } = await advanceState(env.DB, refreshed, nowMs);
        return jsonResponse(buildPayload(state, devices, activeTimeoutMs, nowMs));
      }
      if (request.method === "POST" && path === "/api/skip") {
        const body = await readJsonBody(request);
        const deviceId = String(body.deviceId || "unknown").trim().slice(0, 80);
        const rawState = await ensureState(env.DB, userId, nowMs, tzOffsetMinutes);
        await env.DB.prepare(
          `INSERT INTO rest_logs (user_id, device_id, event_type, duration_sec, accumulated_before_sec, created_at)
             VALUES (?, ?, 'skip', 0, ?, ?)`
        ).bind(userId, deviceId, rawState.accumulated_sec, nowMs).run();
        await env.DB.prepare(
          `UPDATE sync_state
             SET phase = 'working', accumulated_sec = 0, rest_started_at = 0, rest_end_at = 0,
                 snooze_until = 0, today_skip_count = today_skip_count + 1, last_tick_at = ?, updated_at = ?
             WHERE user_id = ?`
        ).bind(nowMs, nowMs, userId).run();
        const refreshed = await ensureState(env.DB, userId, nowMs, tzOffsetMinutes);
        const { state, devices, activeTimeoutMs } = await advanceState(env.DB, refreshed, nowMs);
        return jsonResponse(buildPayload(state, devices, activeTimeoutMs, nowMs));
      }
      if (request.method === "POST" && path === "/api/settings") {
        const body = await readJsonBody(request);
        const rawState = await ensureState(env.DB, userId, nowMs, tzOffsetMinutes);
        const workDurationSec = clampInt(body.workDurationSec, rawState.work_duration_sec, 60, 14400);
        const restDurationSec = clampInt(body.restDurationSec, rawState.rest_duration_sec, 5, 3600);
        const idleThresholdSec = clampInt(body.idleThresholdSec, rawState.idle_threshold_sec, 30, 3600);
        const snoozeDurationSec = clampInt(body.snoozeDurationSec, rawState.snooze_duration_sec, 60, 3600);
        const heartbeatIntervalSec = clampInt(body.heartbeatIntervalSec, rawState.heartbeat_interval_sec, 10, 120);
        const rawLevel = String(body.reminderLevel || rawState.reminder_level);
        const reminderLevel = rawLevel === "light" || rawLevel === "medium" || rawLevel === "strong" ? rawLevel : rawState.reminder_level;
        const autoStartRest = typeof body.autoStartRest === "boolean" ? body.autoStartRest ? 1 : 0 : rawState.auto_start_rest;
        await env.DB.prepare(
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
        ).bind(
          workDurationSec,
          restDurationSec,
          idleThresholdSec,
          snoozeDurationSec,
          heartbeatIntervalSec,
          reminderLevel,
          autoStartRest,
          nowMs,
          userId
        ).run();
        const refreshed = await ensureState(env.DB, userId, nowMs, tzOffsetMinutes);
        const { state, devices, activeTimeoutMs } = await advanceState(env.DB, refreshed, nowMs);
        return jsonResponse(buildPayload(state, devices, activeTimeoutMs, nowMs));
      }
      if (request.method === "GET" && path === "/api/history") {
        const limit = clampInt(url.searchParams.get("limit"), 30, 1, 100);
        const { results } = await env.DB.prepare(
          `SELECT id, device_id AS deviceId, event_type AS eventType, duration_sec AS durationSec,
                    accumulated_before_sec AS accumulatedBeforeSec, created_at AS createdAt
             FROM rest_logs
             WHERE user_id = ?
             ORDER BY created_at DESC
             LIMIT ?`
        ).bind(userId, limit).all();
        return jsonResponse({ logs: results || [] });
      }
      return jsonResponse({ error: "Not Found" }, 404);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Internal Server Error";
      return jsonResponse({ error: msg }, 500);
    }
  }
};
export {
  src_default as default
};
