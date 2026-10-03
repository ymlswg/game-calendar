# 游戏日历 · Game Calendar

Windows 桌面磨砂日历与游戏活动挂件，Tauri 2 + React + TypeScript + Rust + SQLite。当前源码对应 **1.1.0 r2**。

## 能做什么

- 日历和事项是两个独立桌面窗口；同一锁按钮控制两栏，解锁后拖动标题移动、拖动边缘缩放。
- 显示桌面后挂件仍可操作，普通应用可覆盖它；位置、尺寸和锁定状态会保存。
- 从今天开始的六周视图，支持持续向后翻页、日期跳转和返回今天，不限于当前月份。
- 手工事项、中文快速输入、便利贴、软删除、JSON 备份与恢复。
- 明日方舟与终末地国服官方公告规则同步；活动按游戏分组，临近结束有倒计时提醒。
- 游戏/助手快捷启动，按国服每日刷新周期记录是否观察到游戏运行；明日方舟支持 MuMu 或本体任一进程。
- 数据默认保存在本机，没有账号系统或云同步。

本项目不是鹰角、游戏官方或 MAA 官方产品，不包含游戏、助手或模拟器。

## 普通用户：直接使用与更新

源码 ZIP 不是可直接运行的程序。请使用维护者提供的 Windows x64 **完整便携包**，完整解压到可写目录，双击 `desktop-calendar-widget.exe`。不需要 Node.js 或 Rust；需要 Microsoft WebView2 Runtime。当前实机验证环境为 Windows 11，Windows 10 的磨砂效果可能降级。

已有用户只需：**托盘退出 → 备份 → 用更新包覆盖原位置同名 EXE → 保留原 `data`**。游戏路径、事项和指向同一路径的自启动项无需重填。详见 [使用与更新](docs/USAGE.md)。

私人仓库的源码和 Release 仅授权成员可见；向非成员分享请单独发送干净的便携包，不要发送自己运行后的 `data`。

## 开发与验证

依赖：Windows x64、Node.js 24、已安装的 Rust MSVC 工具链、Visual Studio C++ Build Tools、WebView2。当前本地验证版本：Node 24.16.0 / Rust 1.98.1。安装前置条件见 [Tauri 官方文档](https://v2.tauri.app/start/prerequisites/)。本仓库脚本不会安装或升级全局工具链。

```powershell
npm ci --cache .npm-cache
npm run dev                  # 浏览器前端，不含原生桌面效果
npm run typecheck
npm test
```

原生检查、开发和构建请指定**真实工具链目录**（该目录下有 `bin/cargo.exe`、`bin/rustc.exe`、`bin/rustdoc.exe`，不能指向 rustup shim）：

```powershell
$toolchain = 'C:\path\to\installed\stable-x86_64-pc-windows-msvc'
.\scripts\workspace.ps1 -Mode Check -RustToolchain $toolchain
.\scripts\workspace.ps1 -Mode Dev -RustToolchain $toolchain
.\scripts\workspace.ps1 -Mode Build -RustToolchain $toolchain
.\scripts\package.ps1 -Revision r2
```

构建产物与依赖不会提交。详细说明见 [开发与发布](docs/DEVELOPMENT.md)。

## 目录

```text
src/                  前端、领域规则与离线测试
src-tauri/src/        数据库、原生窗口、官网请求与进程检测
src-tauri/icons/      Windows 构建需要的图标
scripts/              显式工具链构建与便携包制作
docs/                 使用、架构、开发与发布说明
.github/              问题模板、PR 模板、前端检查流程
```

本源码目录不含用户数据、缓存、开发机路径、对话记录、私人截图、第三方背景照片、游戏程序、预编译 EXE 或旧构建。

## 已知边界

- 官网结构变化可能导致同步失败。明确活动时间优先；版本末尾推定仍标为“预计”，以游戏内为准，不是官方保证。
- 游戏检测每 10 秒进行一次，仅记录日历运行期间观察到的完整 EXE 路径，不等于登录成功或每日任务完成。默认 UTC+8 每日 04:00 刷新，可逐游戏调整。
- 不支持 macOS/Linux 原生构建；Windows 10、不同 DPI/多屏、Explorer 重启需进一步兼容性验证。
- 当前没有在线自动更新、安装包签名、重复事项或系统通知。不要为运行本程序关闭系统防护。

## 贡献、隐私与许可

见 [CONTRIBUTING](CONTRIBUTING.md)、[SECURITY](SECURITY.md)、[PRIVACY](PRIVACY.md)、[CHANGELOG](CHANGELOG.md) 与 [第三方声明](THIRD_PARTY_NOTICES.md)。

项目源码尚未授予开源许可证；当前为私人协作分享，许可决定见 [COPYRIGHT](COPYRIGHT.md)。不要将“上传 GitHub”视为自动授予再分发许可。
