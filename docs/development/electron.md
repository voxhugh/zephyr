# Electron 主进程开发规范

## 进程职责

Electron 主进程拥有系统级能力：窗口生命周期、应用设置持久化、本地 Steam 安装检测、代理配置、网络访问和 IPC 处理。Renderer 不应直接访问这些能力。

electron/main.cjs 是应用组合入口，负责初始化 settings store、创建账户检测器和主窗口、应用代理设置、清理旧缓存、处理应用生命周期并注册 IPC。新增业务功能时，不要把复杂实现直接写进 main.cjs。

## Composition root 与依赖注入

electron/steam-api.cjs 负责创建配置、基础设施、解析器和 service 实例，并导出稳定业务方法。

- MUST 在 composition root 中完成模块装配。
- SHOULD 通过参数注入依赖，使 service 易于隔离测试。
- Service 不应直接依赖 Electron 全局对象，除非该能力属于平台适配层。
- 不要让 service 之间通过隐式共享可变状态耦合。

## Service 设计

一个 service 对应一组明确业务用例，例如搜索、详情、愿望单或汇率。

- 输入明确，输出为 Renderer 可消费的稳定模型。
- 业务规则放在 service；外部响应格式转换放在 parser。
- 网络请求通过统一 HTTP client；资源地址通过 endpoints。
- 缓存策略使用共享 cache manager 和对应配置。
- 对相同资源的并发请求合并、并发上限和失败隔离等行为必须明确并测试。
- Service 不应返回 Electron Response、Request 等底层对象。

## 本地 Steam 账户检测

- 安装位置优先从 Windows Steam 注册表项读取，并补充环境变量候选路径；不得依赖固定盘符或单一默认安装目录。
- 从每个有效安装目录读取 userdata 与 config/loginusers.vdf。
- 使用 SteamID64 作为去重键，合并 userdata 与登录用户文件中的账号名称和来源信息。
- 对检测结果排序时优先当前 mostrecent 账号；检测扫描在应用生命周期内可缓存。
- 路径发现和账号解析应保持可注入、可测试，不要把注册表读取散落到 UI 或 IPC handler。

## Settings 持久化

electron/settings/settings-store.cjs 负责默认设置、读取、归一化、迁移和写入。

新增设置字段时，至少同步更新默认值、读取归一化、IPC 白名单/校验、Renderer Settings 类型与 UI。

- 对旧版本设置文件定义兼容策略；非法值应安全回退。
- 不持久化不再使用的敏感字段；历史字段按迁移策略清理。
- 保存失败必须向调用方反馈，不得让内存状态与磁盘状态悄然分叉。
- 修改代理等有副作用的设置时，应考虑应用失败后的回滚。

## 生命周期与异步行为

- 在 app ready 后执行依赖 Electron app/session/window 的初始化。
- 异步初始化必须明确失败策略。
- Timer、事件监听和窗口引用应有清理或生命周期管理。
- 不要在模块加载阶段执行依赖应用已 ready 的操作。

## CommonJS 与打包

Electron 主进程文件使用 .cjs，即使 Renderer 使用 ESM。保持当前模块格式边界，避免未经验证混用 require/import。

electron-builder 的 files 配置包含 electron/**/* 与 shared/**/*。新增运行时文件或共享资源时，必须确认其进入最终 app.asar；不能只验证开发模式可运行。

## 错误处理与日志

- 在边界层将错误转换为稳定、可理解的结果。
- 不要吞掉本应反馈给用户或调用方的错误。
- 对允许降级的后台任务可记录错误并继续，但降级行为应有明确默认值。
- 日志不得包含凭据、完整隐私数据或不必要的用户设置内容。
