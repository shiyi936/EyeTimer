# EyeTimer 多端护眼时长提示器

适用于 **Windows 电脑 + iPhone / iPad** 的多端累计护眼提醒工具：
- **多端累计计时**：电脑 + 手机 + 平板的用眼时长汇总到云端；同一时间多台设备同时亮着只按真实时间计 1 次，不会双倍叠加。
- **完全自定义规则**：工作时长、休息时长、闲置自动暂停阈值、稍后提醒时长、轻/中/强提醒强度均可自定义，内置 `20-20-20`、`45-5`、`60-10` 快捷预设。
- **Windows 键鼠闲置检测**：基于 `GetLastInputInfo` 原生 API（`dart:ffi`），离开座位自动暂停计时。
- **内置 Web 看板**：部署 Cloudflare Worker 后，直接打开域名即可在任意浏览器查看倒计时、连接设备和修改规则。
- **自动云打包**：GitHub Actions 一键构建 **Windows `.exe`** 和 **未签名 iOS/iPadOS `.ipa`**（下载后用你的签名工具签装即可）。

---

## 目录结构

```text
E:\反重力\EyeTimer
├── server/                      # Cloudflare Workers + D1 同步后端 + 内置 Web 看板
│   ├── schema.sql               # D1 数据库表结构
│   ├── wrangler.toml            # 部署配置
│   └── src/
│       ├── index.ts             # REST API 与多端防重算逻辑
│       └── dashboard.ts         # 极简 Web 看板页面
├── app/                         # Flutter 跨平台客户端（Windows / iOS / iPadOS）
│   ├── pubspec.yaml
│   └── lib/
│       ├── main.dart
│       ├── app_theme.dart
│       ├── models/eye_models.dart
│       ├── services/            # 计时状态机、云同步、本地存储、Windows 闲置检测
│       └── ui/                  # 首页、记录、设置、全屏休息遮罩
└── .github/workflows/build.yml  # 云端自动构建 Windows .exe 与 iOS .ipa
```

---

## 第零步（免 Cloudflare、国内直连即用）：本地局域网同步服务

如果暂时无法登录 Cloudflare 或不想折腾云端部署，直接双击项目根目录的 **[启动本地同步服务.bat](启动本地同步服务.bat)** 即可：

- 本机浏览器打开 `http://127.0.0.1:8787` 就是完整护眼看板。
- 同一 Wi-Fi 下的 **iPhone / iPad**（浏览器、快捷指令或 `.ipa` 客户端）填终端打印的局域网地址（例如 `http://192.168.x.x:8787`），即可多端累计用眼时长。
- 数据自动保存在 `server-local/data/state.json`，重启服务不丢失。

---

## 第一步：部署免费云端（Cloudflare Workers + D1，可选）

1. 安装依赖并登录 Cloudflare：
   ```powershell
   cd E:\反重力\EyeTimer\server
   npm install
   npx wrangler login
   ```
2. 创建 D1 数据库：
   ```powershell
   npx wrangler d1 create eyetimer-db
   ```
   把输出的 `database_id` 填入 `server/wrangler.toml` 的 `REPLACE_WITH_YOUR_D1_DATABASE_ID`。
3. 初始化数据库表并部署：
   ```powershell
   npm run db:init:remote
   npm run deploy
   ```
4. 部署完成后会得到一个 `https://eyetimer-sync.xxx.workers.dev` 地址：
   - 直接在浏览器打开就是 **Web 看板**。
   - （可选）如需保护接口，运行：`npx wrangler secret put API_TOKEN` 设置访问令牌。

---

## 第二步：打包 Windows `.exe` 和 iPhone/iPad `.ipa`

当前仓库已配置 `.github/workflows/build.yml`，**本地不需要装 Flutter 或 Mac**：

1. 在 GitHub 新建一个私有或公开仓库，推送本项目代码：
   ```powershell
   cd E:\反重力\EyeTimer
   git init
   git add .
   git commit -m "feat: initial EyeTimer server and flutter app"
   git branch -M main
   git remote add origin https://github.com/你的用户名/EyeTimer.git
   git push -u origin main
   ```
2. 打开 GitHub 仓库的 **Actions** 页面，等待构建完成（或手动点 `Run workflow`）。
3. 在 Artifacts 中下载：
   - `EyeTimer-Windows`（解压即用）
   - `EyeTimer-iOS-unsigned`（未签名 `.ipa`，用你的签名工具签装到 iPhone/iPad）

---

## 第三步：iPhone / iPad 快捷指令后台联动（强烈推荐）

由于 iOS 系统不允许普通 App 长期在后台统计你使用其他 App 的时长，建议配合自带 **“快捷指令 → 自动化”** 使用：

- **打开常用 App 时**（微信、小红书、B站、浏览器等）→ 调用 `获取 URL 内容`：
  - URL：`https://你的Worker地址/api/shortcut`
  - 方法：`POST`
  - 请求头：`Authorization: Bearer 你的Token`（如未设置可省略）
  - JSON 正文：`{"deviceId":"my-iphone","deviceName":"iPhone","platform":"ios","action":"start"}`
- **关闭常用 App 时** → 同上，把 `"action"` 改为 `"stop"`。
- **想一键清零休息** → 同上，把 `"action"` 改为 `"rest"`。

---

## API 速查

| 接口 | 方法 | 说明 |
| :--- | :--- | :--- |
| `/api/health` | GET | 健康检查 |
| `/api/status` | GET | 查询当前多端累计状态与设备列表 |
| `/api/heartbeat` | POST | 设备心跳上报并推进计时 |
| `/api/shortcut` | POST | iOS 快捷指令联动 Webhook |
| `/api/rest/start` | POST | 开始休息倒计时 |
| `/api/rest/complete` | POST | 完成休息并清零累计时长 |
| `/api/snooze` | POST | 稍后提醒 |
| `/api/skip` | POST | 跳过本次休息 |
| `/api/settings` | POST | 更新自定义护眼规则 |
| `/api/history` | GET | 获取最近休息/跳过记录 |
