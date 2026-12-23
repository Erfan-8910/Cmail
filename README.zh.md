<div align="center">

<img src="docs/img/hero-zh.svg" width="100%" alt="Cmail — 在你自己 Cloudflare 上运行的完整邮箱宇宙">

# Cmail

[![Version](docs/img/badge-version.svg)](https://github.com/Erfan-8910/Cmail/releases)
[![Platform](docs/img/badge-platform.svg)](https://workers.cloudflare.com)
[![Storage](docs/img/badge-storage.svg)](#整个系统一张图)
[![License](docs/img/badge-license.svg)](LICENSE)
[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/Erfan-8910/Cmail)

**一套完全运行在你自己 Cloudflare 账号里的完整邮箱生态——一个 worker 文件，一个数据库，零服务器，零月费。**

[部署指南（英文）](docs/DEPLOY.md) · [使用指南（英文）](docs/USAGE.md) · [版本发布](https://github.com/Erfan-8910/Cmail/releases) · [更新日志](CHANGELOG.md)

[English](README.md) · [فارسی](README.fa.md) · **简体中文**

</div>

---

## Cmail 是什么？

Cmail 回答一个简单的问题：**为什么邮箱还要付租金？**

整套生态运行在你本来就拥有的 Cloudflare 账号里。来信通过 **Email Routing** 抵达，所有内容存放在 **D1**（边缘 SQLite）中，而整个界面——页面、样式、脚本、字体、图标——都由**单个 Worker 文件**提供。没有需要照看的服务器，没有需要调优的数据库，没有面板订阅，也没有任何东西能被别人拿走。

你得到的是一个真正属于自己的个人邮箱空间：域名、数据、密钥都在你手里。注册用的临时地址、正式工作的永久收件箱、任意邮件下的一条彩色备注、内置的 2FA 验证码保险库、用自己域名发信——全部在一块液态玻璃面板中，支持 **English、فارسی（从右到左）和 简体中文（从左到右）**。

## 功能一览

| | 功能 | 你能得到什么 |
|---|---|---|
| 🖨️ | **属于你自己的邮箱空间** | 永久与临时收件箱，每个账号不限数量的地址，不限数量的域名，每封信下的私人备注，以及内置的 2FA 验证码保险库。 |
| 📬 | **收件箱与信件** | 一张会呼吸的卡片配一个身份椭圆；单行列表（头像 · 发件人 · 主题 · 预览 · 星标 · 时间）；带实时计数的筛选标签；智能排序；按账号独立、支持发件人规则的文件夹；以及右键管理菜单。 |
| 📄 | **每封邮件都有自己的页面** | 独立网址、返回按钮、上一封/下一封；在沙盒框架中安全渲染的 HTML、纯文本切换、内嵌图片、附件、备注，以及带信头、正式印章和完整详情表的**打印 / PDF** 导出。 |
| ⭕ | **账号与共享** | 每个邮箱都是独立账号。用访客凭据共享任意几个邮箱：按邮箱分别设置权限（或统一一套）、到期预设、设备上限、设备与会话列表、实时审计、一键撤销、带冬天页面的手动暂停，以及只展示你交出内容的访客 Dynamic Island。 |
| 🔐 | **2FA 保险库** | 带倒计时圆环的实时 6 位验证码，AES-256-GCM 加密，按账号分文件夹，支持二维码导入，还可为登录开启账号级 TOTP 锁。 |
| ✉️ | **写信与外发邮件** | 最多二十个文件（每个 20 MB，每封 20 MB），带缩略图和拖放；支持 Cc/Bcc、按账号的签名与模板。通过引导式面板接入 **Brevo 或 Resend**——多个发件邮箱、多个 API 密钥、保存前「检查 API」、写信窗口里的「通过……发送」选择器，以及带 SPF/DKIM/DMARC 步骤和可复制 DMARC 起始记录的送达率卡片。 |
| 🌐 | **域名** | 带验证码的连接向导、可续接的草稿、带 Active 与 Catch-all 开关的域名卡片、实时 DNS 检查（MX 与 SPF），以及带排查清单和正确记录对照的完整档案。 |
| 🩺 | **健康、存储与自修复** | 系统健康面板：D1 延迟、每张表和列的状态、cron 心跳与邮件流——每一项都带修复按钮。页面顶部的横幅会主动报告真正的问题。存储把唯一的 D1 数据库显示成油量表，带配额与自动清理。 |
| 🎨 | **外观与手感** | 夜间与日间主题、十二种配色方案、动态背景、命令面板（<kbd>Ctrl/⌘</kbd>+<kbd>K</kbd>）、可调大小的动画光标衣柜、Dynamic Island 音频播放器、玻璃灯箱与视频播放器、Chrome 通知和系统铃铛。 |
| 🪶 | **简版模式与首次引导** | 按一下即可关闭动态背景、模糊、装饰动画和自定义指针，改用扁平不透明卡片——适合较弱设备与手机。三步首次引导带实时预览，可选择语言、主题、显示模式、强调色和指针。 |
| 🌍 | **三种语言** | **English**、**فارسی**（从右到左）和 **简体中文**（从左到右）。引导页和设置中的语言卡片即点即用，无需刷新；日期和数字跟随所选语言；波斯语保持从右到左。 |

## 截图

以下所有截图均取自当前 **3.3.4** 构建的简体中文界面。

### 📬 收件箱、阅读页与右键菜单

| **驾驶舱**——身份椭圆（名称、地址、复制）位于一张会呼吸的卡片之上；单行列表、带实时计数的文件夹栏、筛选标签和智能排序 | |
|---|---|
| <img src="docs/img/zh/inbox.png" width="620" alt="收件箱——身份椭圆、单张卡片、单行列表、带实时计数的文件夹栏、筛选标签"> | |

| **右键菜单**——打开、回复、星标、已读状态、打印 / PDF、复制发件人、移动到文件夹、删除；在指针处打开，手机上停靠为底部面板 |
|---|
| <img src="docs/img/zh/ctxmenu.png" width="620" alt="收件箱右键菜单——打印 / PDF、复制发件人地址、移动到文件夹、删除"> |

| **一封邮件，一个页面**——独立网址、返回按钮和操作栏；内嵌图片在原位渲染 |
|---|
| <img src="docs/img/zh/reader.png" width="620" alt="邮件阅读页——返回收件箱、上一封/下一封、星标、打印 / PDF、备注、内嵌图片"> |

### ⭕ 账号与邮箱

| **账号圆环**——唯一切换账号的地方；进入之前即可看到每个账号的邮件数和未读标记 |
|---|
| <img src="docs/img/zh/switcher.png" width="620" alt="账号切换器——每个账号的邮件数、未读标记、添加账号"> |

| **邮箱**——永久与临时收件箱，带过期倒计时、转发、复制与一键进入 |
|---|
| <img src="docs/img/zh/addresses.png" width="620" alt="邮箱——带过期时间、转发与一键进入的永久和临时收件箱"> |

### 🌐 域名

| **每个域名，一张卡片**——连接轨迹、Active 与 Catch-all 开关、邮箱数量、最近来信；「详情」打开完整档案 |
|---|
| <img src="docs/img/zh/domains.png" width="620" alt="域名——连接轨迹、统计栏、Active 与 Catch-all 开关、邮箱数量、详情按钮"> |

| **域名档案**——实时 DNS 判定（MX、SPF）、逐条给出问题与修复方法的排查清单，以及用于对照的正确记录 |
|---|
| <img src="docs/img/zh/domain-details.png" width="620" alt="域名档案——实时 DNS 状态、排查清单和对照记录"> |

### 🩺 健康与存储

| **油量表**——唯一的 D1 数据库就是整块磁盘：动画圆环、分段条、按类型统计的行，以及配额编辑 |
|---|
| <img src="docs/img/zh/storage.png" width="620" alt="存储管理——动画圆环、分段条、按类型的行、配额编辑"> |

| **数据库的指挥中心**——评分圆环、D1 延迟、每张表的行数与列状态、cron 心跳、邮件流，每个问题都有修复按钮 |
|---|
| <img src="docs/img/zh/health.png" width="620" alt="系统健康——评分圆环、D1 连接、表与列、cron 心跳、邮件流"> |

### ✉️ 发信与写信

| **引导式发信面板**——三个编号步骤、带标签的字段、实时域名回显和「检查 API」 |
|---|
| <img src="docs/img/zh/sending.png" width="620" alt="引导式发信面板——三个编号步骤、带标签的字段、实时域名回显"> |

| **送达率卡片**——SPF、DKIM、DMARC 各自的作用、各服务商的步骤、可复制的 DMARC 起始记录和实用习惯 |
|---|
| <img src="docs/img/zh/deliverability.png" width="620" alt="送达率卡片——SPF/DKIM/DMARC 步骤、可复制的 DMARC 记录、实用习惯"> |

| **写信窗口说出服务商**——「通过……」一行显示承载此信的 API 与发件人；多个服务共享同一域名时变为选择器 |
|---|
| <img src="docs/img/zh/compose-via.png" width="620" alt="写信窗口中的「通过……」一行，显示承载邮件的服务与发件人"> |

### 🎨 外观、语言与舒适

| **一键直达任何地方**——<kbd>Ctrl/⌘</kbd>+<kbd>K</kbd> 打开导航、操作和实时邮件搜索 |
|---|
| <img src="docs/img/zh/cmdk.png" width="620" alt="命令面板——导航、操作、实时邮件搜索"> |

| **整个空间随你的颜色而变**——显示模式、夜间或日间、十二种配色和三个语言卡片 |
|---|
| <img src="docs/img/zh/appearance.png" width="620" alt="设置 → 外观——显示模式、主题、配色和语言卡片"> |

| **三种语言，一按即换**——English、فارسی（从右到左）和 简体中文（从左到右），无需刷新立即生效 |
|---|
| <img src="docs/img/zh/languages.png" width="620" alt="语言卡片——English、فارسی 和 简体中文，带母语名称、示例和方向"> |

| **首次引导**——带实时预览地选择语言、主题、显示模式、强调色和指针；之后可在设置 → 外观中重新打开 |
|---|
| <img src="docs/img/zh/intro.png" width="620" alt="首次引导，带实时预览与语言选择"> |

| **日间模式**——同样的液态玻璃空间，白天的样子 |
|---|
| <img src="docs/img/zh/light.png" width="620" alt="日间主题收件箱"> |

| **简版模式**——扁平不透明卡片，无模糊、无动态背景；功能一个不少，适合较弱设备与手机 |
|---|
| <img src="docs/img/zh/simple.png" width="620" alt="简版模式收件箱——扁平不透明卡片，无模糊、无动态背景"> |

### 🔔 通知与铃铛

| **如实相告的通知**——权限状态、启用开关、仅后台行为与测试通知 |
|---|
| <img src="docs/img/zh/notifications.png" width="620" alt="设置 → 通知——权限状态、启用开关与测试通知"> |

| **系统铃铛**——未读标记、实时仪表、逐行已读和删除，每个事件都能跳到对应页面 |
|---|
| <img src="docs/img/zh/bell.png" width="620" alt="铃铛面板——未读标记、实时仪表和事件流"> |

### 🚪 正门与关于

| **正门**——居中卡片、流动极光、访问恢复指南和共享访问入口 |
|---|
| <img src="docs/img/zh/login.png" width="560" alt="登录页——居中卡片、极光背景、访问恢复指南"> |

| **关于**——版本、检查更新、作者卡片和 Climind-W 横幅 |
|---|
| <img src="docs/img/zh/about.png" width="620" alt="关于面板，含检查更新卡片和 Climind-W 横幅"> |

### 📱 手机上

| **装进口袋**——悬浮玻璃胶囊标签栏、抽屉侧栏和 44 px 触控目标 |
|---|
| <img src="docs/img/zh/mobile.png" width="300" alt="手机收件箱，悬浮玻璃胶囊标签栏"> <img src="docs/img/zh/mobile-reader.png" width="300" alt="手机阅读页——全宽邮件、固定操作栏、上一封与下一封"> |

## 3.3.4 新内容

- 🪶 **简版（轻量）模式**——设置 → 外观 → 显示模式 → 简版。它把动态背景、颗粒、背景模糊、装饰动画和自定义指针换成扁平不透明卡片与原生控件。默认从日间开始，保留所有功能，并在本机记住选择。较弱设备会被自动识别（`prefers-reduced-motion`、Save-Data、2 GB 内存或 2 个核心）。
- 🌙 **空闲和隐藏标签页停止绘制。** 安静 8 秒后，装饰性的环境动画暂停；第一次指针、按键、滚轮、触摸或滚动会唤醒它。隐藏的标签页立即暂停，回来时自动补齐。
- 🪄 **首次引导**——三步欢迎页带实时预览：语言、主题、显示模式、强调色和指针，每个选择立即生效。可在设置 → 外观中重新打开。
- 🌍 **简体中文完整且是一等公民。** **简体中文**词典与英文、波斯文键和占位符完全一致（各 1345 个键），使用自然的简体中文、中文日期与数字、中文字体栈和从左到右布局。引导页和设置中的语言卡片展示 English、فارسی 与 简体中文 的母语名称、示例和方向，即点即用且无需刷新。设置页原地更新，不再整页重绘。
- 📱 **手机端重建**——带滑动指示器的悬浮玻璃胶囊标签栏、抽屉侧栏、尺寸受控的弹窗、从 320 px 起零横向溢出，并修复了布局稳定性。
- 📬 **Gmail 风格邮件列表**——彩色头像、未读加粗行、手机两行布局、智能日期、带实时计数的筛选标签、排序菜单、批量选择和按筛选的空状态。
- ✉️ **写信、发信与通知**——紧凑受控的写信面板与固定发送按钮、带「检查 API」的引导式发信面板、写信窗口的「通过……」选择器、送达率卡片、可靠的铃铛与 Chrome 通知、可正常打开的通知标签页和并行加载的设置面板。
- 🖱️ **光标衣柜、引导与速度**——十一种手绘指针样式与大小调节、直接跟随 `pointerrawupdate`、全局尊重减少动态效果，并让空闲空间更安静。
- 🌐 **逐步添加域名**——添加域名弹窗、连接向导、DNS 指南和域名档案共用一套指南，包含精确记录、复制按钮、结果状态和常见错误。

已测试：`tsc` 零错误，i18n 一致性 **1345/1345**（fa · en · zh），v3.3.4 套件 **31/31**，界面套件 **61/61**，第 3 轮套件 **54/54**，第 4 轮套件 **63/63**，简体中文套件 **43/43**。完整发布历史见 [CHANGELOG.md](CHANGELOG.md)。

## 适合谁？

- **厌倦垃圾邮件的人**——为每次注册创建一个一小时地址，让真正的收件箱保持干净。
- **开发者和测试者**——批量创建测试收件箱，接住系统邮件，用完自动过期。
- **注重隐私的人**——没有分析、没有第三方脚本；一切都在你的账号里、你的密钥下。
- **域名拥有者**——把已经在 Cloudflare 上的域名变成完整的邮箱生态，有真正的向导，而不是口口相传的经验。
- **任何希望工具真正属于自己的人**——设置一次，永久拥有。

## 安装与部署

**前置条件：** 一个带域名的 Cloudflare 账号；命令行方式还需要 Node.js 18+。

**一键安装（推荐）：**

```bash
git clone https://github.com/Erfan-8910/Cmail.git
cd Cmail
bash deploy.sh
```

**或分步安装：**

```bash
npm install
npx wrangler login
npx wrangler d1 create cmail-db        # 把 database_id 填入 wrangler.jsonc
npx wrangler d1 migrations apply cmail-db --remote
npx wrangler secret put APP_SECRET     # 一段足够长的随机字符串
npx wrangler deploy
```

然后打开 Worker 地址：Cmail 会显示设置向导，带你完成管理员账号、域名与 Email Routing 的配置。图形化安装只需把预构建的 [`worker.js`](https://github.com/Erfan-8910/Cmail/releases/download/v3.3.4/worker.js) 粘贴到 Worker 编辑器中，将 D1 数据库绑定为 `DB`，添加 `APP_SECRET`，然后部署。

- **预构建 [`worker.js`](https://github.com/Erfan-8910/Cmail/releases/download/v3.3.4/worker.js)**——整个应用一个文件（约 2.5 MB），图形化安装只需要它。
- **完整包 v3.3.4：** [`cmail-3.3.4-src.zip`](https://github.com/Erfan-8910/Cmail/releases/download/v3.3.4/cmail-3.3.4-src.zip)——源码、[`schema.sql`](schema.sql)、[`migrations/`](migrations) 和脚本，由标签对应的源码构建。
- **所有版本：** [版本发布](https://github.com/Erfan-8910/Cmail/releases)
- **只想要数据库结构：** [`schema.sql`](schema.sql)——可在控制台反复执行。

更详细的部署与日常使用说明见下方[语言](#语言)一节列出的指南。

## 语言

Cmail 提供三套完整的界面语言。日期、数字与文字方向跟随所选语言；波斯语保持从右到左。

| 语言 | 界面 | README | 部署与使用指南 |
|---|---|---|---|
| **English** | 完整（默认） | [README.md](README.md) | [docs/DEPLOY.md](docs/DEPLOY.md) · [docs/USAGE.md](docs/USAGE.md) |
| **فارسی** | 完整，从右到左 | [README.fa.md](README.fa.md) | [docs/DEPLOY.fa.md](docs/DEPLOY.fa.md) · [docs/USAGE.fa.md](docs/USAGE.fa.md) |
| **简体中文** | 完整，从左到右 | [README.zh.md](README.zh.md) | 本中文 README 覆盖安装与使用；详细指南目前提供英文与波斯文版本 |

## 整个系统，一张图

```
                     ┌──────────────────────────────────────────┐
                     │               Cloudflare                  │
 incoming mail       │                                           │
 SMTP ──────────►  Email Routing (MX)                            │
                     │        │ catch-all                        │
                     │        ▼                                  │
 browser ────────►  Worker ── serves embedded UI (single file)   │
                     │   │  │                                    │
                     │   │  └── Brevo / Resend ──► outgoing mail │
                     │   ▼                                       │
                     │  D1 (SQLite) — mail · inboxes · account   │
                     │               · notes · TOTP · settings   │
                     └──────────────────────────────────────────┘
```

一个 Worker 同时提供界面、API、收信处理和每小时清理。一个 D1 数据库保存所有内容。界面内嵌在 Worker 包里，因此部署是原子的：粘贴一个文件，界面与后端永远一致。

**不只是存储，而是密封保存。** 每个 2FA 密钥在写入数据库之前都会用 AES-256-GCM 加密，密码使用 PBKDF2（100,000 次迭代、每用户独立盐），会话是签名令牌，渲染的 HTML 邮件位于移除脚本的沙盒框架中。这里的加密不是一个勾选项——它就是保险库本身的材料。

**为糟糕的一天而设计**——收信处理在旧数据库上会优雅降级，而不是退信；任何崩溃都会变成指南页面，而不是原始错误；健康面板分得清「一切正常」和「按这里就能修好」。

## 贡献者

感谢每一位让 Cmail 更好的人。下面的图片由仓库提交历史实时生成，新贡献者会自动出现——这里无需手动编辑。

<div align="center">

<a href="https://github.com/Erfan-8910/Cmail/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=Erfan-8910/Cmail" alt="Cmail contributors" />
</a>

<sub>贡献者图片由 <a href="https://contrib.rocks">contrib.rocks</a> 提供。</sub>

</div>

**简体中文**——感谢 [**iamoio**](https://github.com/iamoio) 提供完整的简体中文词典、一等公民的中文格式与方向处理，以及三语言卡片。

## 许可证

GPL-3.0 © [Erfan-8910](https://github.com/Erfan-8910)——Cmail 是按 [GNU 通用公共许可证第 3 版](LICENSE) 发布的自由软件：可以使用、研究、修改和分享。

---

<div align="center">

[![Climind-W — 同一位作者的现代天气网页应用](docs/img/climind-promo-en.png)](https://github.com/Erfan-8910/Climind-W)

**[Climind-W](https://github.com/Erfan-8910/Climind-W)**——同样执着于液态玻璃的现代天气网页应用。
同一双手，同一种品味——去给它一颗星吧。

</div>

---

<div align="center">

由 **[Erfan](https://github.com/Erfan-8910)** 与 **AI** 用心制作

**[Cmail](https://github.com/Erfan-8910/Cmail)**——*你的邮箱，由你做主。*

[部署指南](docs/DEPLOY.md) · [使用指南](docs/USAGE.md) · [版本发布](https://github.com/Erfan-8910/Cmail/releases) · [Climind-W](https://github.com/Erfan-8910/Climind-W)

[English](README.md) · [فارسی](README.fa.md) · **简体中文**

</div>
