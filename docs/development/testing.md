# 测试与质量保障

## 测试原则

测试应验证可观察行为和边界条件，而不只是内部实现细节。优先覆盖安全、数据正确性、失败恢复、缓存和并发等容易回归的行为。

## 当前自动化测试

Electron 测试位于 electron/test/：

- ipc.test.cjs：IPC 参数校验、设置更新和安全边界。
- cache-manager.test.cjs：缓存 TTL、容量淘汰、in-flight 合并和失败清理。
- service-concurrency.test.cjs：HTTP 重试策略、限流处理、批量并发限制和请求合并。
- account-detector.test.cjs：Steam 安装路径发现、账号去重和登录账号信息合并。
- search-parser.test.cjs：搜索结果解析及评价百分比来源约束。
- wishlist.test.cjs：愿望单详情补全失败时保留 app ID。
- store-meta.test.cjs：评价元数据失败后的短 TTL 重试。

当前测试命令：

    node --test electron/test/*.test.cjs

当前 package scripts 未定义独立 test script；不要假设 npm test 存在。

## 按变更选择验证

| 变更类型 | 最低验证 |
|---|---|
| 纯 Markdown、注释或格式调整 | 检查 diff、链接和 Markdown 结构；不要求触发 CI |
| Renderer 组件、Hook、类型或样式逻辑 | npm run build |
| Electron CJS、IPC、service、parser、infrastructure | node --test electron/test/*.test.cjs，并对 CJS 文件运行 node --check |
| 共享资源 JSON、打包清单或构建配置 | Renderer build、相关 Electron tests 和安装包资源检查 |
| 依赖或 lockfile | npm ci 后执行完整相关验证 |
| 发布工作流 | 检查 workflow 语法、触发条件、权限和制品路径；按需执行发布构建 |

跨多个类别时，取验证项的并集。

## 完整 CI

当前 CI 工作流为 .github/workflows/ci.yml，在分支 push、pull request 和手动触发时执行，包含：

1. Windows runner 与 Node.js 22。
2. npm ci。
3. Electron CommonJS 语法检查。
4. Electron 自动化测试。
5. Renderer release build。
6. Windows x64 NSIS 安装包构建。
7. 检查 app.asar 中包含 shared/steam-resources.json。

CI 通过是交付的重要证据，但不能替代业务行为和手动 UI 流程审查。

## 测试设计要求

- 每个新增 IPC 参数约束至少有合法与非法输入用例。
- 每个新增缓存行为至少覆盖命中、过期或失效，以及失败清理。
- 并发逻辑应验证同 key 合并、不同 key 隔离、上限和失败行为。
- 重试逻辑应验证可重试与不可重试状态码，尤其是 429。
- Parser 应覆盖缺失字段、异常结构和代表性正常数据。
- Bug 修复尽可能增加能复现旧问题的回归测试。

测试应稳定、可重复，不依赖真实 Steam 服务或不受控网络；优先注入依赖和使用 mock。

## CI 触发约定

只有可能影响编译、构建、运行时行为、依赖解析或测试逻辑的改动，才需要触发或检查 CI。纯文档、注释和格式变更不触发 CI。混合提交包含实际逻辑变更时，按逻辑变更执行验证。
