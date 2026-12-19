# 架构与模块职责

## 系统概览

Zephyr 使用 React、TypeScript、Vite 和 Electron。Renderer 负责界面与交互；Electron 主进程负责系统能力、设置持久化、网络访问和 Steam 业务。两者通过 preload 暴露的受限 API 通信。

    Renderer (React)
       App / feature views / hooks / shared UI
                    |
             window.steamVault
                    |
                preload
                    |
             IPC handlers
                    |
          IPC validation / orchestration
                    |
          steam-api.cjs composition root
                    |
       services -> parsers / infrastructure / config
                    |
             Steam / CDN / exchange API

## 当前目录职责

### Renderer：src/

- App.tsx：应用级状态、顶层视图和设置弹层组合，不承载具体商店业务。
- features/store/：商店搜索、发现内容、游戏卡片和愿望单。
- features/store/hooks/：搜索、详情、愿望单等状态与副作用。
- features/store/components/：商店功能内部组件。
- features/store/utils/：纯数据处理和展示辅助逻辑。
- features/game-detail/：游戏详情功能及内部组件。
- features/settings/：设置界面与设置交互。
- shared/components/：跨功能复用的通用 UI。
- lib/：前端共享配置、格式化等工具。
- types.ts：Renderer 共享类型和桥接类型。

### Electron：electron/

- main.cjs：应用启动、生命周期、窗口、设置存储和 IPC 注册的组合入口。
- preload.cjs：通过 contextBridge 暴露最小化 Renderer API。
- ipc/register-handlers.cjs：IPC 参数校验、调用编排和统一结果封装。
- steam-api.cjs：组装 Steam 配置、基础设施、解析器和业务服务。
- config/：应用、缓存、网络和外部资源 URL 配置。
- infrastructure/：HTTP、代理和缓存等技术基础设施。
- parsers/：外部响应到内部数据模型的转换。
- services/：搜索、详情、商店元数据、愿望单、发现和汇率等业务用例。
- settings/：设置默认值、读取归一化、迁移和持久化。
- steam/：本地 Steam 账户检测。
- window/：主窗口创建。
- test/：主进程模块自动化测试。

### shared/

shared/steam-resources.json 是 Store/CDN origin 与资源路径的共同来源。Renderer 与 Electron 需要使用同一资源定义时，应扩展该文件及其消费方式，避免复制 URL 常量。

## 依赖方向

- UI 组件依赖 props、类型和功能 Hook；通用组件不得反向依赖具体页面。
- Feature 可以依赖 src/lib 和 src/shared；共享层不得依赖某个 feature。
- Electron services 可以依赖 parsers、infrastructure 和 config。
- Parser 应保持纯函数，不调用 Electron、网络或文件系统。
- Infrastructure 不包含具体页面或功能的业务决策。
- IPC 层调用组合入口暴露的用例，不直接拼装底层 HTTP 请求。
- Composition root 负责组装依赖，不成为业务逻辑容器。

禁止循环依赖。跨层需要新能力时，优先通过显式参数注入，而不是让低层反向 import 高层。

## 新功能放置

1. 界面和交互放入对应 src/features/<feature>/。
2. 单一功能的状态和副作用放入该 feature 的 Hook。
3. 纯数据转换放入 feature utils 或 Electron parser，按数据归属决定。
4. Steam 业务用例放入 electron/services/。
5. 通用网络、缓存或代理能力放入 electron/infrastructure/。
6. URL、超时、缓存时长和白名单等静态策略放入对应 config。
7. 新增 Renderer/主进程能力时，同步设计 IPC handler、preload API、Renderer 类型和测试。

## 组合入口边界

main.cjs 和 steam-api.cjs 可以创建对象、注入依赖、注册处理器并暴露稳定接口；不得吸收复杂业务规则、解析细节或底层网络实现。
