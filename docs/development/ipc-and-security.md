# IPC 与安全规范

## 信任边界

Renderer 内容不能被视为可信输入。preload 暴露的 API 是唯一允许的 Renderer-to-main 通道；不要向 Renderer 暴露完整 ipcRenderer、Node.js API 或任意通道调用能力。

当前链路：

1. preload.cjs 使用 contextBridge 暴露明确的方法。
2. 每个方法通过 ipcRenderer.invoke 调用固定 channel。
3. ipc/register-handlers.cjs 注册 handler、校验参数并调用业务层。
4. Handler 将结果包装为统一成功/失败对象。

## 新增 IPC 的完整清单

新增 IPC 方法时，MUST 同步完成：

1. 在 preload 中增加固定名称、固定参数的方法。
2. 在 IPC 注册模块中注册对应 handler。
3. 校验每个参数的类型、范围、格式和允许值。
4. 调用现有 service 或 composition root 暴露的业务方法。
5. 在 Renderer 全局桥接类型中声明方法和返回类型。
6. 在调用组件/Hook 中处理成功、失败和加载状态。
7. 为参数校验和关键副作用补充测试。

不要只新增 handler 而遗漏 preload/type，也不要让 Renderer 自行传入任意 channel 名称。

## 输入校验

校验必须在主进程边界执行，不能依赖前端表单校验。当前实现的重要约束：

- Steam app ID 必须是大于 0 的安全整数。
- Steam ID 必须为空或 17 位数字。
- 地区代码为两位大写字母。
- 游戏语言和目标货币必须属于白名单。
- 搜索词必须是字符串且长度不超过 200。
- 媒体标志和愿望单强制刷新标志必须是 boolean（或未提供）。
- Settings patch 必须是对象且字段属于允许列表。
- 自定义代理地址必须符合允许协议和长度限制。
- 外部 URL 仅允许 HTTPS 的 Steam Store 域名及明确允许的路径。

放宽白名单、长度或 URL 范围属于安全边界变化，MUST 附带测试和理由。

## URL 安全

打开外部链接前，必须解析 URL 并校验 protocol、hostname、userinfo 和 pathname。不要只用字符串前缀判断 URL，也不要信任 Renderer 提供的域名。

当前允许路径为 Steam 商店游戏页面 /app/<数字> 和官方愿望单 /wishlist/。新增外部目的地应采用精确 allowlist，并测试恶意域名、子域名、userinfo、协议和路径绕过。

## 统一返回与错误

Handler 统一返回：

- 成功：{ ok: true, data: ... }
- 失败：{ ok: false, error: ... }

新增 handler 必须遵守该契约。不要把异常对象直接传给 Renderer，也不要在失败时返回看似成功的默认业务数据。

## Settings 更新事务

设置变更可能影响代理等外部状态。执行顺序应保持可恢复：读取旧设置、校验 patch、应用新副作用、持久化；持久化失败时尝试恢复旧副作用并报告错误。调整顺序时必须考虑部分失败状态，并补充成功、失败和回滚测试。

## 安全审查清单

- 是否只暴露必要的 preload 方法？
- 所有 IPC 参数是否在主进程重新校验？
- 是否存在任意 URL、任意协议或任意 channel？
- 是否可能通过 settings patch 注入未知字段？
- 是否将敏感数据写入日志或错误消息？
- 失败路径是否保持统一返回结构？
- 是否为每个安全边界添加负向测试？
