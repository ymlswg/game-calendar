# 第三方内容与依赖

本项目使用 React、React DOM、Vite、TypeScript、Lucide、Tauri、Windows Rust bindings、rusqlite/SQLite、reqwest 及其依赖。确切版本与传递依赖见 package-lock.json 和 src-tauri/Cargo.lock，各自许可证以对应软件包为准。

便携包的 `licenses/` 保留已收集的第三方 LICENSE/NOTICE 文本；维护者发布前须检查完整性。更新包供已安装完整包的用户替换 EXE，原完整包的许可目录应保留。源码仓库不捆绑 node_modules 或 Cargo 缓存。

Microsoft Windows、Edge WebView2、明日方舟、终末地、MuMu、MAA 等名称用于兼容性和功能说明，商标归各自权利人。本项目不隶属这些产品，不包含游戏客户端或官方图片资源，不暗示官方认可。

`official-history.fixtures.ts` 包含用于时间解析回归测试的少量官网公告日期/标题片段，各样本标明原公告链接，不是公告全文的镜像。来源未记录的开发预览背景照片及私人截图未纳入本源码目录。
