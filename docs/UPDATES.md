# 在线更新维护

## 用户流程

1.0–1.4 用户先用 1.5 更新包原位覆盖一次。1.5 起，在设置中选择“检查更新 → 更新并重启”。数据、游戏路径和程序位置保持不变。

## 发布者流程

源码提交、构建版本和 Release 标签保持一致。完成测试和便携包制作后：

```powershell
.\scripts\create-update-manifest.ps1 -PrivateKey 'C:\path\to\release.key'
```

私钥由维护者保存；src-tauri/updater.pub 是对应公钥。新机器发布时恢复原私钥，不要重新生成。加密私钥的密码通过 TAURI_SIGNING_PRIVATE_KEY_PASSWORD 环境变量提供。

在 GitHub 创建草稿 Release，标签使用 vx.y.z，选择本次源码提交，并附上：

- Calendar-x.y.z-Windows-x64.zip
- Calendar-x.y.z-update.zip
- SHA256-x.y.z.txt
- desktop-calendar-widget.exe（来自 releases/online-x.y.z）
- game-calendar-update.json
- game-calendar-update.json.sig

上传完成后发布为正式版本，并设为 Latest。同版本替换时，标签、安装包、签名清单和校验值须一起更新。原版按版本号判断更新，在 Release 说明中给出手动更新包。

清单下载地址固定为：
https://github.com/ymlswg/game-calendar/releases/latest/download/game-calendar-update.json

用户下载无需 GitHub 账号。GitHub 连接失败时，仍可下载 ZIP 手动覆盖更新。

## 校验与数据

清单使用 Minisign 签名，绑定版本号、下载地址、文件大小和 SHA-256；程序内置公钥，拒绝降级、预发布版本、其他平台、非本仓库地址及校验失败文件。更新不执行远程脚本，不携带 GitHub 令牌。

下载写入数据目录的临时子目录，校验完成才替换 EXE。Windows 原位替换使用 self-replace。更新前在 data/updates/backup-* 保存旧 EXE 和 SQLite 完整快照，包含 WAL 中的数据。下载失败时旧程序继续工作；替换失败时恢复缺失的原程序。

需要回退时退出日历，将备份 EXE 放回原程序位置，备份数据库放回 data/calendar-widget.sqlite3，同时移走该数据库的旧 -wal、-shm 文件。先另存当前 data，避免覆盖更新后新增的记录。

发布前验证：签名与篡改拒绝、断网重试、旧版迁移、下载后原位替换、重启后版本与数据一致。
