# Zephyr 开发与维护手册

面向参与功能开发、缺陷修复、重构、测试和发布的维护者。规范以当前代码为准；架构变化时同步修订。

## 规范等级

- **MUST**：必须遵守的安全、架构和交付约束。
- **SHOULD**：强烈建议；偏离时说明理由。
- **MAY**：可按场景选择。

## 阅读路径

| 工作 | 文档 |
|---|---|
| 模块边界与整体架构 | [architecture.md](architecture.md) |
| React 页面、组件和 Hook | [frontend.md](frontend.md) |
| Electron 主进程与服务 | [electron.md](electron.md) |
| IPC 与安全边界 | [ipc-and-security.md](ipc-and-security.md) |
| URL、HTTP、解析与缓存 | [network-and-data.md](network-and-data.md) |
| 测试与质量保障 | [testing.md](testing.md) |
| 维护与重构 | [maintenance.md](maintenance.md) |
| Git、CI 与发布 | [git-and-release.md](git-and-release.md) |

## 不可妥协的原则

1. MUST 保持模块职责清晰，不把业务逻辑堆回入口文件。
2. MUST 在主进程校验所有来自 Renderer 的 IPC 输入。
3. MUST 复用统一 URL、HTTP、缓存和解析层，避免平行实现。
4. MUST 维护用户设置、IPC 返回值和 service 数据结构的兼容性。
5. MUST 为安全、缓存、重试和并发等关键行为提供测试。
6. 日常开发仅在授权开发分支进行；未经明确授权不得修改或合并 main。
7. 只有可能影响编译、构建、运行时、依赖或测试逻辑的改动才触发 CI；纯文档、注释和格式变更不触发。

## 完成标准

- 变更位于正确模块，依赖方向清晰。
- 已考虑输入校验、失败路径、加载和空状态。
- 关键行为有测试，或说明无法自动化测试的原因。
- 相关类型、配置和文档已同步。
- 按变更风险完成验证，并记录分支、提交和验证结果。
