# 开发、构建和发布

## 源码与数据隔离

发布目录只维护源码，不复制旧开发工作区。`package-lock.json` 和 `src-tauri/Cargo.lock` 纳入版本控制。通过 `npm ci` 还原 JS 依赖；Rust 使用 `--locked`。首次取依赖需要网络，测试本身使用固定离线样本，不请求游戏官网。

`scripts/workspace.ps1` 接受真实 Rust 工具链目录，拒绝 `.cargo/bin` shim 目录。脚本仅为子进程设置环境，缓存落在仓库的 `.cargo-home`、`.npm-cache`、`.runtime/temp`。不会调用 rustup，不会安装编译器，不修改系统 PATH 或注册表。

Check 执行前端类型检查、54 项前端测试、前端构建与 11 项 Rust 测试；Build 生成静态 CRT、无控制台、无 MSI 的 release EXE；Dev 运行 Tauri 开发环境。原生编译还要求预先安装 MSVC C++ Build Tools 和 Windows SDK。

调试版数据在当前仓库 `.runtime/calendar-data`，发布版数据在 EXE 同级 `data`。`CALENDAR_DATA_DIR` 可为隔离测试指定目录；不要让不同实例共用。`CALENDAR_DIAGNOSTICS=1` 可开启启动诊断，日志可能涉及本机错误信息，只用于排查。

## 便携包与更新包

先 Build，再运行 `scripts/package.ps1 -Revision r2`。默认从 `src-tauri/target/release` 读取 EXE，输出至忽略的 `releases/`：

- 完整包：EXE、使用说明、许可状态与第三方依赖许可文本。
- 更新包：同名 EXE 与更新说明，不含 `data`。
- SHA256 清单：校验两种 ZIP 与 EXE。

脚本拒绝覆盖已有同名发布产物。修订包使用新后缀；下一正式版本需同时更新 package.json/package-lock.json、Cargo.toml/Cargo.lock、tauri.conf.json 和 CHANGELOG。如果使用 `CARGO_TARGET_DIR`，用 `-Executable` 明确指定 EXE。

收集第三方 Rust 许可时保守包含本地缓存的 LICENSE/NOTICE 文件（可能多于最终 Windows 依赖），不复制依赖源码。发布前检查缺失许可、来源及实际依赖，不能用本项目许可替代依赖许可。

## 发布检查清单

1. Check 和 release Build 成功；保留测试输出、EXE 与 ZIP 校验和。
2. 全新可写目录启动，检查两栏、托盘、磨砂、显示桌面、锁定、拖动缩放与 WebView2 缺失情形。
3. 用测试数据库验证旧 EXE 原位替换：事项、删除记录、启动路径、参数、窗口布局不丢失。
4. 测试双检测路径以及 UTC+8 03:59:59/04:00；不要为了测试启动用户的游戏。
5. ZIP 中不得包含 data、SQLite、浏览器缓存、日志、私密截图、令牌或个人路径。
6. 建立与源码提交对应的标签，在 GitHub Releases 手动附上完整包、更新包、SHA256 和变更说明。
7. 私人仓库只允许协作者访问 Release；非协作者继续通过干净 ZIP 更新。当前不提供后台自动更新服务。

## CI

仓库提供只读权限的前端检查工作流（push、PR、手动触发），不自动发布，不使用部署令牌。Rust/Windows 构建需按上面的本地显式工具链流程执行；尚未宣称云端 CI 或不同 Windows 环境已经验证。
