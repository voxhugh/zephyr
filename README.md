# Zephyr · 一搜即达

**简体中文** · [English](README.en.md)

极速、克制的 Windows 桌面 **Steam 商店检索器**。

只做一件事：把查游戏、看折扣、看评价、看区域价格这件事做快、做干净。技术栈 Electron + React + TypeScript + Vite，浅色毛玻璃界面，透出桌面壁纸。

**不包含**：库存同步、成就画像、API Key、本地镜像数据库。这些不是 Zephyr 的定位。

## 截图

**商店搜索**

![商店搜索](docs/screenshots/01-store.png)

**游戏详情**

![游戏详情](docs/screenshots/02-detail.png)

**愿望单**

![愿望单](docs/screenshots/03-wishlist.png)

**设置**

![设置](docs/screenshots/04-settings.png)

## 功能

- 中文 / 英文搜索游戏，名称跟随所选区域语言
- 显示封面、原价 / 现价、折扣角标、好评率分档、玩家标签
- 价格区域切换 + 目标货币换算（港区价旁标注 `¥255.4`）
- 游戏详情：简介、开发商、发行日期、媒体评分、玩家标签
- 真实愿望单：读取公开愿望单；加入 / 移除跳 Steam 官方页
- 网络双通道降级：主通道失败自动切直连，覆盖 403 / 429 / 超时 / 连接失败
- 内存缓存与请求合并，降低限流概率；磁盘缓存定期自动清理

## 快速开始

**安装版**：双击 `release/Zephyr-1.2.0-setup.exe`，按向导安装（可选目录、桌面与开始菜单快捷方式），无捆绑。

**开发**：

```bash
git clone https://github.com/voxhugh/zephyr.git
cd zephyr
npm install
npm run dev          # 开发模式，产物在 trash/dist
npm run dist         # 发行构建，NSIS 安装包输出到 release/
```

日常开发用 `npm run dev`（渲染层）或 `npm run electron:dev`（完整应用）；只有 `npm run dist` 产出正式安装包。

## 首次配置

只需一项：

- **Steam ID 64**：读取公开愿望单用。可自动从本机 Steam 目录识别，也可在个人资料页复制。不需要 API Key，不需要登录。

**代理**：跟随系统（推荐）或自定义完整地址，不预置端口。

**区域与货币**：价格区域决定去哪个区查价；目标货币决定是否换算显示。

## 愿望单说明

Steam 未开放第三方静默写入愿望单的 API，因此：

- **读取**：从公开愿望单页读取真实清单，缓存 10 分钟，可手动刷新。
- **加入 / 移除**：跳到游戏详情页，在已登录的 Steam 页面点官方按钮完成，回来点「刷新」同步。

## 项目结构

```
electron/
  config.cjs      集中配置：API 端点、URL 构造、汇率、缓存策略
  main.cjs        主进程：窗口、IPC、设置持久化、Steam ID 识别
  preload.cjs     安全桥接
  steam-api.cjs   检索 / 详情 / 评价 / 愿望单 / 汇率 / 网络降级
src/
  lib/config.ts   前端 URL 构造、币种符号、默认设置
  lib/format.ts   价格与好评档位格式化
  components/     商店 / 详情 / 愿望单 / 设置
archive/
  library-ui/     已归档的游戏库 UI（不进入默认构建）
  library-core/   已归档的库存 / 成就数据层（不进入默认构建）
```

## 许可

[MIT](LICENSE) © 2026 Vox

基于 Electron、React、Vite 等开源项目构建，各依赖遵循其各自许可。
