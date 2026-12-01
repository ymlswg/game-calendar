# 游戏日历 · Game Calendar

一款 Windows 桌面游戏日历。打开电脑就能看到《明日方舟》和《明日方舟：终末地》国服最近有哪些活动，还有多久结束。想买的皮肤、等着发售的游戏，也可以自己记一笔。

**[下载 Windows 便携版](https://github.com/ymlswg/game-calendar/releases/latest) · [使用说明](docs/USAGE.md) · [更新记录](CHANGELOG.md)**

## 第一次用

下载文件名以 `Windows-x64.zip` 结尾的完整包，解压到打算长期放日历的文件夹，双击 `desktop-calendar-widget.exe`。需要 Windows x64 和 Microsoft Edge WebView2。

## 已经在用

- **此前的 1.5.0**　这次是同版本替换，先按下方方法手动更新一次。今后打开日历会自动检查新版，安装时在设置里点「更新并重启」。
- **1.0 到 1.4**　下载 `Calendar-1.5.0-update.zip`，从托盘退出日历，解压到原文件夹并覆盖同名文件。保留原来的 `data`，游戏路径和资料都在里面。

## 平时可以怎么用

- 点时间条，在右边找到对应活动。想看下个月发售的游戏，可以翻页，也可以直接跳到那天。
- 知道活动还剩几天，却懒得算日期？添加事项时选「剩余时间」，填天数和小时就行。
- 把职业攻略图拖进资料夹，和配队笔记一起归到对应游戏。点开图片可以放大看。
- 在游戏名旁边启动游戏或 MAA。日历按游戏的每日刷新时间记录今天有没有启动过。
- 打游戏时想看一眼日历，右键托盘图标，选「将日历置于最前」。看完选「返回桌面层级」。

## 开发与许可

日历使用 Tauri、React 和 SQLite。构建步骤见[开发说明](docs/DEVELOPMENT.md)，发新版见[更新包维护说明](docs/UPDATES.md)。

项目保留所有权利。参见[版权说明](COPYRIGHT.md)、[第三方许可](THIRD_PARTY_NOTICES.md)和[隐私说明](PRIVACY.md)。
