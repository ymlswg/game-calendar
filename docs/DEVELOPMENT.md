# 开发、构建和发布

## 环境

Windows x64、Node.js 24、Rust MSVC 工具链、MSVC C++ Build Tools、Windows SDK、WebView2。

`scripts/workspace.ps1` 接受真实工具链目录，拒绝 rustup shim。缓存位于 `.cargo-home`、`.npm-cache`、`.runtime/temp`，不安装编译器，不修改系统 PATH。

`npm ci` 还原前端依赖；Rust 使用锁文件。Check 执行类型检查、前端测试、前端构建和 Rust 测试。Build 生成静态 CRT、无控制台的便携 EXE。

调试版数据位于 `.runtime/calendar-data`；发布版位于 EXE 同级 `data`。使用 `CALENDAR_DATA_DIR` 指定隔离测试目录，`CALENDAR_DIAGNOSTICS=1` 开启启动诊断。

## 发布

1. 更新 package.json、package-lock.json、src-tauri/Cargo.toml、src-tauri/Cargo.lock、src-tauri/tauri.conf.json 中的应用版本。
2. 添加 docs/更新说明-x.y.z.md，更新 CHANGELOG 和使用说明。
3. 执行 Check、Build，再运行 scripts/package.ps1。脚本拒绝覆盖同名发布包。
4. 验证新目录启动与旧版数据迁移，检查便携包不含用户数据、日志、私钥或个人配置。
5. 按 [在线更新维护](UPDATES.md) 生成签名清单并上传 GitHub Release。

完整包和手动更新包附带第三方许可文本。在线更新替换单个 EXE；新增外部资源或变更安装结构时，需要先扩展更新协议。

## CI

.github/workflows/check.yml 在 push、PR 和手动触发时执行前端检查，不持有发布密钥。Windows 原生与迁移测试在发布前本地执行。

发布密钥不提交 Git，不放进 Release。公开仓库只包含公钥与无私人信息的测试样本。
