# 网络与数据处理规范

## 分层模型

| 层 | 当前位置 | 职责 |
|---|---|---|
| 资源定义与 URL 构造 | shared/steam-resources.json、electron/config/endpoints.cjs | Origin、路径和 URL builder |
| 网络策略配置 | electron/config/network.cjs | timeout、retry、headers |
| HTTP 与代理 | electron/infrastructure/http-client.cjs、proxy-manager.cjs | 请求执行、超时、重试、备用网络 |
| 响应解析 | electron/parsers/ | HTML/JSON 到内部模型 |
| 业务用例 | electron/services/ | 请求组合、业务过滤、缓存和规则 |
| 缓存基础设施 | electron/infrastructure/cache-manager.cjs、electron/config/cache.cjs | TTL、容量边界和 in-flight 合并 |

不要在 service 中重复拼 URL、在 parser 中发请求，或在 React 组件中实现主进程网络逻辑。

## 资源 URL

- Steam Store/CDN origin 与共享资源路径以 shared/steam-resources.json 为共同来源。
- 其他 endpoint builder 集中放在 electron/config/endpoints.cjs。
- URL 参数必须正确编码；地区、语言、app ID 等参数应在调用边界验证。
- 新增资源 URL 时先确认是否已有 builder 可扩展，不要在多个 service 中复制 URL。
- 修改共享 JSON 时，验证 Renderer/Electron 两侧消费方式以及最终安装包包含该文件。

## HTTP Client

统一 HTTP client 负责默认 headers、超时、响应体读取、重试和备用网络策略。

当前策略的重要约束：

- timeout 覆盖完整响应体生命周期，不仅是等待 response headers。
- 仅对网络错误、408 和 5xx 重试。
- 429 不立即重试，避免加重限流。
- 主线路失败时可按既定策略尝试备用网络；备用请求不应无限重试。
- JSON 解析属于 getJSON 边界；HTML/text 响应走 getText。
- Steam Store 请求携带年龄确认 Cookie；新增内容访问策略时应集中修改 HTTP headers，不要在单个 service 重复拼接 Cookie。
- 调整状态码、超时、重试次数或备用网络策略时，MUST 更新对应测试。

新增 HTTP 能力时优先扩展 client 的明确选项，不要创建第二套请求工具。

## Parser

Parser 应尽量是纯函数：

- 输入外部响应文本或对象，输出内部稳定数据结构。
- 不访问网络、Electron、文件系统或 React state。
- 对缺失字段、类型异常和页面结构变化做防御性处理。
- 不要将未经验证的原始 HTML/响应对象直接传递给 UI。
- HTML 结构变化时优先更新 parser，并使用代表性样本补充测试。

## Service 与缓存

- 缓存 key 必须包含所有会改变结果的维度，例如地区和语言。
- TTL 与最大条目数应集中配置，不要在多个 service 散落魔法数字。
- 对同 key 并发请求，使用共享 cache manager/in-flight 工具合并请求。
- in-flight promise 无论成功或失败都必须正确清理。
- 不同 key 的并发请求应相互隔离。
- 愿望单等批量请求必须遵守并发上限，并保持结果与输入的对应关系。
- 愿望单中已返回的 app ID 不得因详情补全失败而静默丢弃；应保留可识别的占位条目。
- 强制刷新语义必须清楚：是否绕过缓存、是否仍可合并同一刷新请求。
- fallback 数据必须明确标记为降级数据，不能伪装成真实成功响应。
- 评价摘要请求失败时使用短失败缓存，避免短时间内重复轰炸 Steam，也避免把暂时性失败缓存成长期无评价。

新增缓存策略时考虑缓存命中、过期、容量淘汰、失败清理和并发场景。

## 评价数据一致性

- 搜索页 tooltip 的评价百分比与详情页汇总接口可能具有不同统计范围和更新时间，不得将其当作同一权威数据展示。
- 详情页评价以 Steam appreviews summary 为首选来源，商店页 HTML 解析仅作兜底。
- 若列表页没有可靠的同源评价数据，应隐藏百分比，不应为每张卡片单独发起额外请求。
- 评价加载状态应独立于详情资料加载状态；暂时不可用的评价应可在短缓存过期后重新获取。

## 数据模型与货币

- Parser/service 输出应维持 Renderer 已使用的数据契约。
- 货币换算统一处理汇率缺失、零小数货币和 fallback rates。
- 不要在 UI 卡片、详情页和愿望单分别实现不同的价格换算规则。
- 对价格缺失、免费、折扣和地区币种差异进行显式处理。

## 性能声明

缓存、并发合并和减少重复请求属于性能机制，不等同于已测得的端到端提速。没有基准测试数据时，不得声称具体性能提升比例。若要宣称性能改善，应记录环境、样本、测量方法和前后结果。
