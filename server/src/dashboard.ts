// 内置轻量级 Web 看板：方便在任意电脑/手机/平板浏览器直接查看、控制与测试多端同步

export const DASHBOARD_HTML = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <title>EyeTimer 多端护眼看板</title>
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
      <span id="phaseBadge" class="badge">加载中</span>
    </header>

    <div class="card">
      <div class="timer-wrap">
        <div id="timerLabel" class="timer-label">距下次休息</div>
        <div id="timerValue" class="timer-value">--:--</div>
        <div class="progress-bar"><div id="progressFill" class="progress-fill" style="width:0%"></div></div>
      </div>
      <div class="actions">
        <button class="primary" onclick="doAction('/api/rest/complete')">完成休息并清零</button>
        <button class="warn" onclick="doAction('/api/rest/start')">立即开始休息</button>
        <button onclick="doAction('/api/snooze')">稍后提醒</button>
        <button onclick="doAction('/api/skip')">跳过本次</button>
      </div>
      <div id="errorMsg" class="error"></div>
    </div>

    <div class="card">
      <div class="section-title">今日统计</div>
      <div class="stats">
        <div><div id="statActive" class="stat-num">0m</div><div class="stat-label">累计用眼</div></div>
        <div><div id="statRest" class="stat-num">0</div><div class="stat-label">完成休息</div></div>
        <div><div id="statSkip" class="stat-num">0</div><div class="stat-label">跳过次数</div></div>
      </div>
    </div>

    <div class="card">
      <div class="section-title">已连接设备</div>
      <div id="deviceList" class="device-list"><div class="hint">暂无设备心跳</div></div>
    </div>

    <div class="card">
      <div class="section-title">自定义护眼规则</div>
      <div class="form-grid">
        <label>工作时长（分钟）<input id="workMin" type="number" min="1" max="240" /></label>
        <label>休息时长（秒）<input id="restSec" type="number" min="5" max="3600" /></label>
        <label>闲置暂停（秒）<input id="idleSec" type="number" min="30" max="1800" /></label>
        <label>稍后提醒（分钟）<input id="snoozeMin" type="number" min="1" max="60" /></label>
        <label>提醒强度
          <select id="reminderLevel">
            <option value="light">轻提醒（通知/提示音）</option>
            <option value="medium">中提醒（悬浮倒计时）</option>
            <option value="strong">强提醒（全屏遮罩）</option>
          </select>
        </label>
        <label>鉴权 Token（可选）<input id="apiToken" type="password" placeholder="未设置则留空" /></label>
      </div>
      <div class="actions" style="margin-top:14px;">
        <button class="primary" onclick="saveSettings()">保存规则</button>
        <button onclick="fetchStatus()">立即刷新</button>
      </div>
      <div class="hint">提示：Windows / iPhone / iPad 客户端填同一个后端地址即可多端累计用眼时长。</div>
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
        document.getElementById('errorMsg').textContent = '同步失败：' + e.message;
      }
    }

    function render(data) {
      const s = data.state;
      const badge = document.getElementById('phaseBadge');
      const label = document.getElementById('timerLabel');
      const val = document.getElementById('timerValue');
      const fill = document.getElementById('progressFill');

      const map = {
        working: '用眼中',
        due: '该休息啦',
        resting: '休息倒计时',
        snoozed: '稍后提醒'
      };
      badge.textContent = map[s.phase] || s.phase;
      badge.className = 'badge ' + s.phase;

      if (s.phase === 'resting') {
        const remain = Math.max(0, Math.ceil((s.restEndAt - data.serverTime) / 1000));
        label.textContent = '正在休息，请远眺放松';
        val.textContent = fmtMMSS(remain);
        const pct = Math.min(100, ((s.restDurationSec - remain) / Math.max(1, s.restDurationSec)) * 100);
        fill.style.width = pct + '%';
        fill.className = 'progress-fill';
      } else if (s.phase === 'snoozed') {
        const remain = Math.max(0, Math.ceil((s.snoozeUntil - data.serverTime) / 1000));
        label.textContent = '稍后提醒倒计时';
        val.textContent = fmtMMSS(remain);
        fill.style.width = '100%';
        fill.className = 'progress-fill due';
      } else {
        const remain = Math.max(0, s.workDurationSec - s.accumulatedSec);
        label.textContent = s.phase === 'due' ? '已到达休息时间' : '距下次休息';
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
        list.innerHTML = '<div class="hint">暂无设备心跳</div>';
      } else {
        list.innerHTML = data.devices.map(d => {
          const ago = Math.max(0, Math.floor((data.serverTime - d.heartbeatAt) / 1000));
          const dotClass = d.online && d.status === 'active' ? 'active' : (d.status === 'resting' ? 'resting' : '');
          const statusText = d.online ? (d.status === 'active' ? '活跃' : d.status === 'resting' ? '休息中' : '闲置') : '离线';
          return '<div class="device-item">' +
            '<div><span class="dot ' + dotClass + '"></span><strong>' + escapeHtml(d.deviceName) + '</strong> <span style="color:var(--muted)">(' + escapeHtml(d.platform) + ')</span></div>' +
            '<div style="color:var(--muted)">' + statusText + ' · ' + ago + 's前</div>' +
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
        document.getElementById('errorMsg').textContent = '操作失败：' + e.message;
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
        document.getElementById('errorMsg').textContent = '保存失败：' + e.message;
      }
    }

    fetchStatus();
    setInterval(fetchStatus, 10000);
  </script>
</body>
</html>`;
