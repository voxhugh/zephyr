# 前端开发规范

## 技术边界

Renderer 使用 React、TypeScript 和 Vite。前端负责展示、交互、界面状态和轻量数据编排；Steam 网络访问、代理、文件系统和敏感系统能力由 Electron 主进程提供。

MUST NOT 在 React 组件中直接使用 Node.js 或 Electron 主进程 API。主进程能力必须经 window.steamVault 调用。

## 功能目录

新增页面或复杂功能时，优先按功能归档：

    src/features/<feature>/
      FeatureView.tsx
      components/
      hooks/
      utils/

- 页面组件负责组合布局、连接状态和事件。
- 子组件负责局部展示与交互，通过 props 接收数据和回调。
- Hook 负责可复用的状态、副作用和异步流程。
- utils 负责可独立测试的纯函数。
- 跨 feature 复用的通用 UI 放在 src/shared/components/。
- 不要仅因为“可能复用”就过早提升抽象。

文件按职责拆分，不按行数机械拆分；避免只有一行转发、没有独立语义的封装。

## 状态与副作用

- 状态放在真正拥有该状态的组件或 Hook 中。
- 请求、订阅和事件监听等副作用应有清理逻辑。
- 异步请求可能在组件卸载或新请求开始后返回时，必须避免旧结果覆盖新状态；可使用 request id、mounted 标记或取消机制。
- 可由现有状态推导的值优先使用计算或 useMemo，不重复保存。
- 仅在回调稳定性确有价值时使用 useCallback。
- 用户输入设置合理边界；搜索长度限制与主进程 IPC 校验保持一致。

## 主进程 API 调用

window.steamVault 返回统一结果：成功为 { ok: true, data }，失败为 { ok: false, error }。

- 必须检查 ok 后再读取 data。
- 必须向用户呈现可理解的失败状态，不得把失败伪装成空数据或成功。
- SHOULD 分别设计 loading、空结果、错误和正常结果状态。
- 可重试操作应提供明确重试入口。
- Renderer 不自行重试底层网络请求；重试策略属于主进程 HTTP 层或业务服务。

## 类型与数据

- 优先复用 src/types.ts 中已有共享类型。
- 新增 IPC 字段时，同步更新 preload API 的全局类型定义和调用方。
- 避免 any；外部数据应先在边界处校验或归一化。
- 组件不应依赖 Steam 原始响应的偶然字段结构，应使用 parser/service 输出的稳定模型。

## UI 与可访问性

- 使用语义化 button、input 等元素，并提供 accessible name。
- 异步操作体现 loading/disabled 状态，避免重复提交。
- 保持现有视觉体系和中文 UI 文案一致。
- 代码注释使用简洁英文，仅保留解释非显而易见约束的注释。中文 UI 文案不是注释，不应误删或随意翻译。

## 验证

前端逻辑或类型变化至少运行 npm run build。若影响 Electron 桥接契约，还应运行 Electron 测试并按 testing.md 完成验证。
