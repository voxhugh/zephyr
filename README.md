# Zephyr

<p align="center">
  <strong>一款轻快、专注的 Windows Steam 商店搜索工具</strong>
</p>

<p align="center">
  搜索游戏、查看折扣、了解玩家评价、探索热门与特惠。<br />
  不必打开庞大的客户端，让找游戏这件事简单一点。
</p>

<p align="center">
  <a href="README.en.md">English</a> · 简体中文
</p>

<p align="center">
  <a href="https://github.com/voxhugh/zephyr/releases/latest">下载最新版</a> ·
  <a href="https://github.com/voxhugh/zephyr/issues">反馈问题</a>
</p>

---

## 预览

<p align="center">
  <img src="docs/screenshots/01-store.png" alt="Zephyr 商店搜索界面" width="88%" />
</p>

<p align="center">
  <img src="docs/screenshots/02-detail.png" alt="Zephyr 游戏详情界面" width="88%" />
</p>

<p align="center">
  <img src="docs/screenshots/03-wishlist.png" alt="Zephyr 愿望单界面" width="88%" />
</p>

<p align="center">
  <img src="docs/screenshots/04-settings.png" alt="Zephyr 设置界面" width="88%" />
</p>

## 为什么做 Zephyr？

Steam 有海量游戏，但很多时候，我们只想快速回答几个问题：

- 这款游戏现在叫什么、长什么样？
- 当前有没有折扣，售价是多少？
- 玩家评价怎么样，大家常用什么标签描述它？
- 其他 Steam 定价区域的价格如何？
- 最近有哪些值得留意的热门或特惠游戏？

Zephyr 把这些常用信息集中到一个轻量的桌面界面里。它专注于 **Steam 商店搜索与信息浏览**，而不是试图取代 Steam 客户端。

## 功能

### 🔎 搜索与探索

- 按游戏名称搜索 Steam 商店。
- 浏览游戏封面、名称、价格和折扣信息。
- 从 Steam 官方商店数据中探索热销与特惠游戏。
- 通过“换一批”浏览不同的探索结果，减少重复查找。

### 💰 价格与区域

- 同时展示原价、当前售价和折扣幅度。
- 切换 Steam 商店定价区域，查看对应区域的价格。
- 支持目标货币换算，方便比较不同货币下的价格。
- 汇率数据带缓存，并提供离线兜底汇率。

### ⭐ 游戏信息

- 查看游戏详情、简介及商店元信息。
- 查看 Steam 玩家评价与好评情况。
- 浏览玩家标签，快速了解游戏类型与特点。

### ❤️ 愿望单

- 通过 Steam ID 64 读取公开愿望单。
- 支持手动刷新愿望单数据。
- 添加或移除游戏时跳转到 Steam 官方页面完成操作。

### ⚡ 网络与性能

- 支持系统代理及手动代理配置。
- 网络请求具备重试与备用直连处理逻辑。
- 使用内存缓存、磁盘缓存及请求合并，减少重复请求。
- 对缓存数据设置有效期，并清理过期的历史缓存文件。

## 下载与安装

**适用平台：Windows x64**

前往 [GitHub Releases](https://github.com/voxhugh/zephyr/releases/latest) 下载最新安装包。

当前最新发布版本：**v1.2.0**

也可以直接下载：

[Zephyr-1.2.0-setup.exe](https://github.com/voxhugh/zephyr/releases/download/v1.2.0/Zephyr-1.2.0-setup.exe)

下载后运行安装程序，按提示完成安装即可。

## 首次使用

### 1. 配置 Steam ID 64

愿望单功能需要 Steam ID 64。Zephyr 会尝试从本机 Steam 安装信息中识别，也可以在设置中手动填写。

请确保 Steam 愿望单对外公开，否则应用无法读取愿望单内容。

### 2. 配置价格区域与目标货币

- **价格区域**决定查询哪个 Steam 商店区域的价格。
- **目标货币**用于价格换算。

两项设置相互独立，可以按自己的需要组合。

### 3. 配置网络代理（可选）

如果访问 Steam 商店不稳定，可以在设置中使用系统代理，或填写自己的代理地址。

## 愿望单工作方式

Zephyr 读取的是 Steam 公开愿望单，不需要在应用内登录 Steam，也不需要填写 Steam Web API Key。

由于应用不直接代替用户操作 Steam 账户，添加和移除愿望单项目会打开对应的 Steam 官方页面。完成操作后，回到 Zephyr 手动刷新即可同步最新数据。

## 开发与构建

### 环境要求

- Windows x64（桌面应用运行与打包目标）
- Node.js
- npm

### 获取源码

```bash
git clone https://github.com/voxhugh/zephyr.git
cd zephyr
npm install
```

### 启动开发环境

仅启动前端开发服务器：

```bash
npm run dev
```

启动完整 Electron 桌面应用：

```bash
npm run electron:dev
```

### 构建安装包

```bash
npm run dist
```

构建产物输出到项目的 `release/` 目录。

## 技术栈

| 技术 | 用途 |
| --- | --- |
| Electron | 桌面应用运行环境 |
| React | 用户界面 |
| TypeScript | 类型系统 |
| Vite | 前端开发与构建 |
| electron-builder | Windows 安装包打包 |

## 项目结构

```text
zephyr/
├── electron/       # Electron 主进程、预加载脚本与 Steam 数据请求
├── src/            # React 前端界面与组件
├── public/         # 前端静态资源
├── build/          # 应用构建资源
├── docs/
│   └── screenshots/  # README 界面截图
├── archive/        # 已归档的旧功能实现
├── README.md
└── README.en.md
```

## 项目范围

Zephyr 的目标是做好 Steam 商店搜索、价格浏览、游戏信息查看与愿望单查看。

它不是 Steam 客户端，也不负责启动、更新或管理本地安装的游戏。旧版游戏库相关实现保留在归档目录中，不属于当前默认应用的核心功能。

## 反馈与贡献

发现问题或有功能建议？欢迎通过 [GitHub Issues](https://github.com/voxhugh/zephyr/issues) 提交反馈。

如果你希望参与开发，也欢迎 Fork 仓库并提交 Pull Request。

## License

本项目基于 [MIT License](LICENSE) 开源。

---

<p align="center">
  <strong>Zephyr — Find your next game, instantly.</strong>
</p>
