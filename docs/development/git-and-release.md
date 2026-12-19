# Git、CI 与发布规约

## 分支纪律

- 日常开发和维护在 dev 分支进行。
- 未经明确授权，不得直接修改 main，不得将 dev 合并到 main。
- 不得擅自 force-push、重写共享分支历史或删除备份分支。
- 历史整理前确认目标分支、当前 SHA、备份策略和预期结果。
- 开始操作前检查工作分支和远端 HEAD；更新分支时使用带预期 SHA 的安全更新方式，避免覆盖他人提交。

## Commit 规范

建议采用 Conventional Commits 风格：

- feat: 新功能
- fix: 缺陷修复
- refactor: 不改变外部行为的结构调整
- perf: 性能相关改进
- test: 测试调整
- docs: 文档变更
- style: 不改变行为的格式或注释整理
- build: 构建系统或依赖相关变更
- chore: 维护性任务

提交信息应简洁描述变更目的。避免将无关功能、重构和格式清理混在一个提交中。

## 变更范围与验证

- 纯文档、注释和格式变更：检查 diff、路径和内容，不触发 CI。
- 源码、测试逻辑、依赖、构建配置或运行时资源变化：执行对应本地测试，并检查 CI。
- 混合变更按实际代码影响处理。
- 提交前检查 diff、文件列表和意外生成文件；不得提交本地产物、密钥或用户数据。

## 当前构建命令

    npm ci
    npm run build
    node --test electron/test/*.test.cjs

Windows 发布构建：

    npm run build:release
    npx electron-builder --win --x64 --publish never

npm run dist 会执行 release build 并构建 Windows x64 NSIS 安装包。发布构建应在目标平台/CI 环境验证，不要仅凭 Vite 开发模式判断安装包可用。

## Release 流程

当前 .github/workflows/release.yml 在推送 v* tag 或手动触发时运行：

- 安装依赖并构建 Renderer。
- 生成 Windows x64 NSIS 安装包。
- 上传 Actions artifact。
- 只有 tag 触发时才创建 GitHub Release。

发布前确认版本号、tag、安装包名称、产品名、更新说明和目标分支。未经授权不要创建正式 tag 或发布 Release。

## 交付记录

完成任务后应报告：

- 修改所在分支及提交 SHA。
- 变更文件和主要内容。
- 执行过的测试/构建及结果。
- CI 是否触发；若未触发，说明是纯文档/注释/格式变更。
- 是否触及 main（正常情况下应为否）。
- 已知限制或尚未验证事项。
