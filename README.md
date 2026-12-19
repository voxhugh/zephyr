<div align="center">
  <img src="https://raw.githubusercontent.com/voxhugh/zephyr/dev/public/favicon.png" alt="Zephyr 品牌图标" width="144" />

  <h1>Zephyr</h1>

  <p><strong>发现下一款游戏，从这里开始。</strong></p>
  <p>轻量、简洁的 Steam 商店搜索工具，让发现下一款游戏更简单。</p>

  <p>
    <a href="README.en.md">English</a> · 简体中文
  </p>

  <p>
    <a href="https://github.com/voxhugh/zephyr/releases/latest"><img src="https://img.shields.io/github/v/release/voxhugh/zephyr?style=flat-square" alt="Release" /></a>
    <a href="https://github.com/voxhugh/zephyr/releases"><img src="https://img.shields.io/github/downloads/voxhugh/zephyr/total?style=flat-square" alt="Downloads" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/github/license/voxhugh/zephyr?style=flat-square" alt="License" /></a>
    <img src="https://img.shields.io/badge/platform-Windows%20x64-blue?style=flat-square" alt="Windows x64" />
  </p>

  <p>
    <a href="https://github.com/voxhugh/zephyr/releases/latest">下载最新版</a> ·
    <a href="https://github.com/voxhugh/zephyr/issues">反馈问题</a>
  </p>
</div>

---

## 功能介绍

- 🔍 **游戏搜索与发现** — 搜索 Steam 游戏，浏览热销与特惠内容。
- 💸 **跨区价格比较** — 查看不同 Steam 区域售价，并按目标货币换算。
- ⭐ **游戏详情与评价** — 浏览游戏介绍、玩家评价和标签。
- ❤️ **Steam 愿望单** — 读取公开愿望单，支持手动刷新。
- ⚡ **轻量与流畅** — 内存 / 磁盘缓存、请求合并、代理与网络重试。

## 界面预览

<p align="center">
  <img src="docs/assets/screenshots/01-store.png" alt="Zephyr 商店搜索" width="90%" />
</p>
<p align="center">
  <img src="docs/assets/screenshots/02-detail.png" alt="Zephyr 游戏详情" width="90%" />
</p>
<p align="center">
  <img src="docs/assets/screenshots/03-wishlist.png" alt="Zephyr 愿望单" width="90%" />
</p>

## 下载安装

**支持平台：Windows x64**

前往 [Releases](https://github.com/voxhugh/zephyr/releases/latest) 下载并运行最新的 `Zephyr-*-setup.exe` 安装包。

## 快速开始

愿望单功能需要 Steam ID 64，且 Steam 愿望单需设置为公开。Zephyr 无需登录 Steam，也无需 Steam Web API Key。

价格区域与目标货币可在设置中分别调整；如遇网络访问问题，可配置系统代理或手动代理。

## 技术栈

Electron · React · TypeScript · Vite · electron-builder

## 本地开发

```bash
git clone https://github.com/voxhugh/zephyr.git
cd zephyr
npm install
npm run electron:dev
```

构建 Windows 安装包：

```bash
npm run dist
```

## 开发规范与维护手册

<div align="center">
  <strong>开发者与代码 Agent 必读</strong>
  <p>在新增功能、修复问题或修改现有代码之前，请先阅读并遵守 <a href="docs/development/README.md">Zephyr 开发与维护手册</a>。</p>
  <p>手册定义了项目架构、模块职责、编码规范、IPC 安全边界、网络与缓存策略、测试要求以及 Git / CI / 发布规约。请勿绕过既有分层或自行引入不一致的实现。</p>
</div>


## 参与贡献

欢迎提交 [Issue](https://github.com/voxhugh/zephyr/issues) 反馈问题，或通过 [Pull Request](https://github.com/voxhugh/zephyr/pulls) 参与改进。

## 开源许可

[MIT](LICENSE)

---

<p align="center">
  <sub>Zephyr — 少一点搜索，多一点发现。</sub>
</p>
