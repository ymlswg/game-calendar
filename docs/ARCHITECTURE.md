# 架构与维护要点

- `App.tsx`：日历/事项窗口分工与共享事件。只有主窗口执行自动官网同步；写数据后通知两栏刷新，侧栏编辑请求转到主窗口弹窗。
- `domain/event`：排序、活动时间、显示说明；`domain/gameSource`：官网 HTML 规则解析、固定历史样本与同步合并。
- `tauri/dataClient.ts`：桌面 IPC，浏览器 localStorage 回退；组件不直接读 SQLite。
- Rust `db`：events/sticky_notes/settings，软删除、JSON 备份与事务导入。
- Rust `window`：各窗口独立几何状态、共享锁、Windows 桌面层级、每窗磨砂合成。创建任一 WebView 前先注册数据库与共享锁，避免首次启动 IPC 竞态。
- Rust `game_activity`：完整 EXE 路径匹配、每 10 秒检查、每进程每日记录，两个目标以 OR 合并；游戏启动命令使用独立参数，不经过 shell。
- Rust `official`：只允许指定国服官网与公告路径；不执行远端页面脚本。

数据和备份属于用户。修改 schema、同步覆盖策略或检测身份键时，应提供迁移/回退验证，不能以清空数据库作为修复方式。官网日期规则的失败应显式提示，不把缺失日期虚构成无限持续活动。
