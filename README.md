# 工作计时 · Android

一个离线使用的安卓工作计时与待办应用。支持多项工作同时计时、暂停和继续，逐条保留开始时间、结束时间、实际用时及备注，支持图片、录音和完整备份。

**当前版本：v1.6.2 · Android 6.0 及以上 · 中文界面 · 无需账号**

[下载最新安装包](https://github.com/andykool196/work-timer-android/releases/latest) · [使用说明](docs/使用说明.md) · [版本记录](CHANGELOG.md) · [隐私与数据](docs/隐私与数据.md)

## 安装与更新

1. 打开下载页面，在 Assets（资源）中下载 APK 文件。
2. 把 APK 保存到安卓手机并打开，根据系统提示允许当前来源安装应用。
3. 旧用户直接覆盖安装，**不要先卸载旧版，也不要清除应用数据**。建议更新前先导出完整备份。

也可以下载仓库内的 [v1.6.2 安装包](dist/工作计时-v1.6.2-安卓.apk)。本仓库发布包沿用原项目签名，其他人自行构建的不同签名 APK 无法覆盖原安装包。

## 主要功能

| 功能 | 说明 |
| --- | --- |
| 多项工作计时 | 预置工作内容、多项同时计时，每项独立暂停、继续和结束 |
| 逐条工作记录 | 每个时段单独显示开始、结束、实际用时，可独立编辑或删除内容和备注 |
| 续计备注 | 承接上一时段备注，区分“首次计时、第1次继续、第2次继续”等阶段 |
| 日历与搜索 | 按日期查询、按工作内容或备注查找，支持全部与今天筛选 |
| 图片与录音 | 在记录编辑窗口添加图片、录音，在记录中查看图片和播放音频 |
| 待办事项 | 新建、编辑、删除、完成和恢复，支持优先级、截止日期、筛选和搜索 |
| CSV 表格 | 一个时段一行，可用 Excel / WPS 统计与查看 |
| 完整备份 | JSON 包含记录、备注、待办、预置内容及附件，可在新手机合并恢复 |
| 主题配色 | 12 种主题，含天空蓝及糖果粉、蜜桃橙、柠檬黄、薄荷绿、薰衣草紫 |

设置入口仅在计时页右上角显示，预置内容、备份迁移和主题在设置页管理。

## 界面预览

以下为测试示例数据，不是用户的真实工作记录。

| 计时页 | 主题设置 |
| --- | --- |
| <img src="docs/images/timer-candy-pink.png" alt="糖果粉计时页" width="300"> | <img src="docs/images/candy-themes.png" alt="糖果配色设置页" width="300"> |

## 备份与换手机

1. 旧手机暂停所有正在计时的工作项。
2. 打开“计时 → 设置 → 备份与迁移 → 导出完整备份”，保存 JSON。
3. 把文件通过数据线、蓝牙或文件分享传到新手机。
4. 新手机安装本应用，在“备份与迁移”选择该 JSON 文件。
5. 核对记录、待办和附件数量，点击“确认合并导入”。

相同工作项编号保留本机内容，暂停项导入后仍保持暂停。兼容旧版 v1 文字备份。CSV 不能替代包含待办和附件的完整备份。

**数据仅保存在手机本机，不会同步到 GitHub。** 卸载、清除应用数据或丢失手机后，需要依靠之前导出的备份恢复。请把备份另外保存一份。

## 已知限制

- 单张图片不超过 12 MB，单段录音最长 5 分钟；退出到后台会停止并保存当前录音。
- 完整备份 JSON 导出限制 40 MB、导入限制 50 MB。目前没有分批导出界面。
- 附件存于本机 IndexedDB，文字记录存于 WebView localStorage；没有服务器、账号或云同步。
- 待办截止日期只在应用内显示，不提供系统提醒。
- 已验证网页功能、模拟原生录音回调、图片/音频备份恢复、APK 构建和签名。尚未完成实体安卓手机上的系统图片选择和麦克风录音验收。

## 源码结构

- `app/src/main/assets/www/index.html`：界面、计时、记录、待办、主题和附件备份。
- `app/src/main/java/com/example/worktimer/MainActivity.java`：安卓 WebView、图片选择、原生录音和文件导入导出。
- `app/src/main/AndroidManifest.xml`：版本号、最低系统版本和权限。
- `build_apk.ps1`：Windows 下使用 Android SDK 与 JDK 构建 APK。
- `tests/`：Playwright 测试；`docs/`：使用说明和截图。

## 本地构建

准备 Windows PowerShell、JDK 17、Android SDK 的 build-tools 和一个 platform。配置 `JAVA_HOME`，或把 `javac` 加入 PATH；SDK 默认目录为 `%LOCALAPPDATA%\Android\Sdk`。

```powershell
./build_apk.ps1
# 也可以显式指定工具目录
./build_apk.ps1 -SdkRoot "C:\Android\Sdk" -JavaHome "C:\Java\jdk-17" -SigningKeyPath "C:\secure\worktimer.keystore"
```

结果保存到 `dist/工作计时-v<版本号>-安卓.apk`。构建脚本使用临时英文目录，避免 Android 工具处理中文路径失败。可用 `-SigningKeyPath` 指向本机保管的密钥文件，以沿用原发布签名。

**签名文件不在仓库中。** 没有维护者签名时，脚本会生成本机测试用签名；该构建无法覆盖维护者原签名安装包。维护者应保管好 `signing/worktimer.keystore`，持续更新需要相同签名。

## 运行测试

准备 Node.js 18 或更高版本：

```powershell
npm install
npx playwright install chromium
npm test
```

Windows 自动优先使用已安装的 Microsoft Edge，否则使用 Playwright Chromium。也可以通过环境变量 `WORKTIMER_BROWSER_PATH` 指定浏览器可执行文件。

测试涵盖多项计时、暂停继续、独立编辑、日历、备注、待办、搜索、主题保存、备份恢复和模拟原生音频回调。模拟测试不等同于实体手机麦克风测试。

## 反馈问题

请通过 Issues 提交手机型号、安卓版本、应用版本、操作步骤与报错。请勿公开上传真实工作记录、录音、照片、备份 JSON 或签名密钥。
