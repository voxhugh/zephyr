<div align="center">
  <img src="public/favicon.png" alt="Zephyr 品牌图标" width="144" />

  <h1>Zephyr</h1>

  <h5>面向 Windows 的极速 Steam 商店检索工具。</h5>

  <p><a href="README.en.md">English</a> · 简体中文</p>

  <p>
    <a href="https://github.com/voxhugh/zephyr/releases/latest"><img src="https://img.shields.io/github/v/release/voxhugh/zephyr?style=flat&color=4c8eda" alt="Release" /></a>
    <a href="https://github.com/voxhugh/zephyr/releases"><img src="https://img.shields.io/github/downloads/voxhugh/zephyr/total?style=flat&color=4fa88b" alt="Downloads" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/github/license/voxhugh/zephyr?style=flat&color=8b7bc7" alt="License" /></a>
    <img src="https://img.shields.io/badge/platform-Windows%20x64-6b7f95?style=flat" alt="Windows x64" />
  </p>
</div>

---

## 功能特性

- 🔍 **游戏搜索与发现** — 搜索 Steam 游戏，浏览热销与特惠内容。
- 💸 **跨区价格比较** — 查看不同 Steam 区域售价，并按目标货币换算。
- ⭐ **游戏详情与评价** — 浏览游戏介绍、玩家评价和标签。
- ❤️ **Steam 愿望单** — 读取公开愿望单，支持手动刷新。
- ⚡ **轻量与流畅** — 内存 / 磁盘缓存、请求合并、代理与网络重试。

## 截图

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

愿望单功能需要 Steam ID 64，且 Steam 愿望单需设置为公开。Zephyr 无需登录 Steam，也无需 Steam Web API Key。

价格区域与目标货币可在设置中分别调整；如遇网络访问问题，可配置系统代理或手动代理。

## 技术栈

Electron · React · TypeScript · Vite · electron-builder

## 本地运行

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

项目架构、开发规范与维护流程请参阅 [开发与维护手册](docs/development/README.md)。

## 参与贡献

欢迎提交 [Issue](https://github.com/voxhugh/zephyr/issues) 反馈问题，或通过 [Pull Request](https://github.com/voxhugh/zephyr/pulls) 参与改进。

## 许可证

本项目采用 [MIT 许可证](LICENSE) 发布。
