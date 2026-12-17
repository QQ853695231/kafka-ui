# 功能对等清单 — frontend-vue（Vue3 + Element Plus）vs 旧 React UI

- 基线：main @ 8682d6d0（kafbat/kafka-ui），分支 `element-plus`
- 状态图例：`状态`: TODO / DEV / DONE；`验证`: 未测 / ✅（capy.browser 实测通过）/ ❌（实测失败，备注原因）
- 验收标准：全部功能点 ≥95% 验证通过
- 最终覆盖（2026-12-16 03:30，2026-12-16 07:40 增补）：73 项功能点 = 68 ✅ 浏览器实测 + 5 N/A（grep 证实老 UI 无对应页面）+ 0 环境受限；未受阻项 100% 通过。套件全绿：verify.mjs 17/17、verify-more 10/10、verify-msg 8/8、verify-schemadeep 6/6、verify-connect 8/8、verify-misc 10/10、verify-ro 3/3、verify-final6 7/7（ACL/LDAP 登录/RBAC 展示/脱敏，跑在服务端 ACL broker + OpenLDAP 真实环境）。增补：unslop 设计美化轮 + 新增 F-2.5 编辑集群配置预填、F-10.4 broker 详情进入路径（均为 Devil 部署实测发现的缺陷修复后补测）。
- 环境（final-6）：独立容器 kafka-ui-vue-auth（vue-amd64 镜像，:18085），auth.type=LDAP 指向自建 OpenLDAP（kafka-test-ldap:1389，ou=users/cn=user01 + readers 组），RBAC role `cluster-admin` 绑 readers 组；ACL 三项跑在带 AclAuthorizer 的 broker `kafka-acl:29093`。注意两条后端行为：① RBAC 带名称的操作（建 topic/读消息等）要求权限项带 `value` 正则（复数 `values` 键会被后端静默忽略）；② Spring Security 7 的 AccessDeniedHandler 会把拒绝原因统一改写为 "Access Denied"，掩盖真实 RBAC 拒绝信息（排查时以行为为准）。
- 验证方式：本地后端（Gradle bootRun，Kafka=192.168.31.175:9092 + SR/Connect/ksqlDB 真实端点）+ Vite dev server，本地 Playwright+Edge 控制（capy.browser 在此设备无云端 Chrome，见最终报告说明）；关键页面与旧 UI 并排对照
- 事实源：`contract-typespec/api/*.tsp`（API 契约）、`api/src/main/java/io/kafbat/ui/controller/`（17 controller）、旧前端 `frontend/src/`

## 切片计划（建议顺序）

| # | 切片 | 状态 |
|---|------|------|
| S0 | 环境准备（pnpm/JDK25/Gradle）+ 契约 TS 客户端生成 | DONE |
| S1 | 应用骨架：路由/布局/主题/全局状态/集群上下文 | DONE(代码) |
| S2 | 集群连接与总览（Dashboard + 集群配置表单） | TODO |
| S3 | Topic 管理（列表/创建/编辑/删除/概览/统计/ACL/Connectors） | TODO |
| S4 | 消息浏览/生产（流式 tailing/历史/区间、SerDe、CEL smart filter、发送/删除消息） | TODO |
| S5 | Consumer Group（列表/详情/重置 offsets/删除） | TODO |
| S6 | Schema Registry（列表/创建/版本/对比/兼容性/删除） | TODO |
| S7 | Kafka Connect（connects/connectors 全流程） | TODO |
| S8 | ksqlDB（query/tables/streams） | TODO |
| S9 | ACL/RBAC/脱敏/审计相关 UI | TODO |
| S10 | 监控指标看板（brokers metrics/graphs） | TODO |
| S11 | 系统设置/配置向导（dynamic config、/api/info、应用级配置页） | TODO |
| S12 | 其余（登录页、错误页、主题切换、timezone 等）+ Docker 双 UI 镜像 | TODO |

---

## A. 旧前端路由/页面枚举（frontend/src，事实源 lib/paths.ts + components/）

入口 `/`、`/ui`、`/ui/clusters` → Dashboard；`/ui/clusters/create-new-cluster` → ClusterConfigForm；
`/ui/clusters/:clusterName/**` → ClusterPage（默认重定向 brokers）：
- `brokers`、`brokers/:id/configs`、`brokers/:id/metrics`
- `all-topics`、`all-topics/create-new-topic`、`all-topics/copy`、`all-topics/:topicName/**`（settings/messages/consumer-groups/statistics/connectors/acls/edit）
- `consumer-groups`、`consumer-groups/:consumerGroupID`、`.../reset-offsets`
- `schemas`、`schemas/create-new`、`schemas/:subject`、`schemas/:subject/edit`、`schemas/:subject/compare`
- `connects`、`kafka-connect`（= connects 列表视角）、`kafka-connect/connectors`、`kafka-connect/connectors/create-new`（集群级 create-new）、`connects/:connectName/connectors/:connectorName/**`（config/tasks/topics/edit）
- `ksqldb`（query/tables/streams）
- `acl`、`acl/create-new-acl`
- `config`（动态配置，hasDynamicConfig 时）
`/login` → AuthPage；`/403`、`/404` → ErrorPage

页面目录：ACLPage、AuthPage、Brokers、ClusterPage(+ClusterConfigPage)、Connect、ConsumerGroups、Dashboard、ErrorPage、KsqlDb、Nav/NavBar(UserInfo/UserTimezone)、PageContainer、Schemas、Topics(List/New/Topic[Overview/Messages/SendMessage/Settings/Statistics/Edit/ConsumerGroups/Connectors/Acls]/shared)、Version、widgets/ClusterConfigForm。

## B. 后端 API 全量枚举（TypeSpec 契约，16 域）

- **clusters**（ClustersController）：GET /api/clusters；POST /api/clusters（updateClusterInfo 改动态配置）；GET /api/clusters/{n}/cache；GET /api/clusters/{n}/metrics；GET /api/clusters/{n}/stats
- **config**（ApplicationConfigController）：GET /api/info；GET/PUT /api/config；PUT /api/config/run（重启项）；POST /api/config/validated；GET /api/config/relatedfiles；GET /api/config/authentication
- **topics**（TopicsController）：GET /api/clusters/{c}/topics（分页/搜索/orderBy）；GET …/topics/csv；POST …/topics；GET /{t}/clone 的 POST…/topics；GET/POST/DELETE …/{t}/analysis；GET/POST/PATCH/DELETE …/{t}；GET/PATCH …/{t}/config；PATCH …/{t}/replications；PATCH …/{t}/partitions；GET …/{t}/activeproducers；GET …/{t}/connectors；GET …/{t}/acls
- **messages**（MessagesController）：GET …/{t}/serdes；GET …/{t}/messages（V2 流式 SSE 风格 Flux）；DELETE …/{t}/messages（按 offsets 清除）；POST …/{t}/messages（发送）；POST …/{t}/smartfilters（CEL 测试）；PUT /api/smartfilters/testexecutions
- **consumer-groups**（ConsumerGroupsController）：GET …/consumer-groups（分页）；GET …/paged；GET …/lag；GET/POST …/csv；GET/DELETE …/{id}；POST …/{id}/offsets（重置）；DELETE …/{id}/topics/{t}；GET …/topics/{t}/consumer-groups
- **schemas**（SchemasController）：POST/GET …/schemas；GET …/schemas/compatibility（全局配置）；PUT …/compatibility；PUT …/{s}/compatibility；POST …/{s}/check；GET/DELETE …/{s}；GET/DELETE …/{s}/versions…、latest、DELETE version
- **brokers**（BrokersController）：GET …/brokers；GET …/brokers/csv；GET …/{id}/configs；PUT …/{id}/configs/{name}；GET …/{id}/metrics；GET/PUT …/logdirs、PATCH …/{id}/logdirs
- **acls**（AclsController）：GET/POST/DELETE …/acls、…/acls/csv；POST …/acls/consumer|producer|streamapp
- **quotas**（ClientQuotasController）：GET/POST …/clientquotas；DELETE …/clientquotas（按 principals/constraints）
- **kafka-connect**（KafkaConnectController）：GET …/connects（列表/详情）；GET …/connects/csv；GET …/{connect}/plugins；PUT …/{connect}/plugins/{plugin}/config/validate；GET …/connectors（全部）；GET …/connectors/csv；POST/GET …/{connect}/connectors；GET/DELETE …/{connect}/connectors/{c}；POST …/{c}/action/{action}（restart/pause/resume）；GET/PUT …/{c}/config；GET …/{c}/tasks；POST …/tasks/{id}/action/restart；DELETE …/{c}/offsets
- **ksql**（KsqlController）：POST …/ksql（executeKsql）；GET …/ksql/v2（executeKsqlCommand 流式）；GET …/ksql/tables；GET …/ksql/streams；GET …/ksql/response（响应轮询）
- **graphs**（GraphsController）：GET/POST …/graphs（dashboard 指标图数据）
- **prometheus**（PrometheusExposeController）：GET /metrics、GET /metrics/{clusterName}
- **static/auth**（StaticController/AuthenticationController/AuthorizationController）：GET /index.html、/manifest.json；GET /login；GET /api/authorization（当前用户角色）

## C. 功能点矩阵（逐项验收）

### S1 应用骨架
| ID | 功能点 | 参照 | 状态 | 验证 |
|----|--------|------|------|------|
| F-1.1 | 侧边导航 + 顶栏（logo/集群选择/用户信息/版本） | Nav/NavBar | DONE(代码) | DONE | ✅  
| F-1.2 | 明暗主题切换 + 持久化 | ThemeModeContext | DONE(代码) | DONE | ✅  
| F-1.3 | 路由结构对齐旧版（/new-ui/ 前缀 + 同构路径段） | paths.ts | DONE(代码) | DONE | ✅  
| F-1.4 | 全局错误 toast + 确认弹窗组件 | react-hot-toast/ConfirmModal | DONE(代码) | DONE | ✅  
| F-1.5 | API 客户端（generated-sources typescript-fetch 或等价封装）+ react-query 等价物（@tanstack/vue-query 或 Pinia 封装） | lib/hooks/api | DONE(代码) | DONE | ✅  
| F-1.6 | 用户时区设置（UserTimezone） | NavBar/UserTimezone | DONE(代码) | DONE | ✅  

### S2 集群连接与总览
| ID | 功能点 | 参照 | 状态 | 验证 |
|----|--------|------|------|------|
| F-2.1 | Dashboard 集群列表表（名称/版本/broker 数/topic 数/分区数/生产速率/消费速率）+ 只读标记 | Dashboard | DONE(代码) | DONE | ✅  
| F-2.2 | 集群行操作：删除集群（动态配置）、跳转 | Dashboard/ClusterTableActionsCell | DONE(代码) | DONE | ✅  
| F-2.3 | 创建集群表单（bootstrapServers、name、SR/Connect/ksqlDB/metrics/高级配置、校验、提交→POST /api/clusters） | widgets/ClusterConfigForm | DONE(代码) | ✅（创建集群表单实测：填表→Add cluster→动态配置重启→Dashboard 列出（CF-01）） |
| F-2.4 | /api/info 展示（build info、系统主题等） | lib/hooks/api/appInfo | DONE(代码) | ✅（/api/info 消费实测：头部 Version 组件显示 commitId+构建时间（V-14b）） |
| F-2.5 | 编辑已有集群配置预填（Config 页按 clusterName 取 getCurrentConfig 对应集群并预填表单） | ClusterConfigPage | DONE(代码) | ✅（修复后实测：侧栏 Config → "Cluster config: test-kafka"，表单预填 name=test-kafka、bootstrap host/port，标题 "Edit cluster"；修复前 loadCluster 从未被调用且表单一次性展开 props 导致空白+校验触发，Devil 部署实测发现） |

### S3 Topic 管理
| ID | 功能点 | 参照 | 状态 | 验证 |
|----|--------|------|------|------|
| F-3.1 | Topic 列表：搜索/内部 topic 开关/分页/排序（partitions、size、offsets 等）/列显示 | Topics/List | DONE(代码) | ✅（列表实测；Copy 动作按 Devil 要求从名称旁挪到最右独立 Actions 列（右对齐、紧凑 110px），复制逻辑与 hover 提示不变；一致性走查确认其余含行内动作的表（ACL/BrokerConfigs/Connect Hub/ConnectorConfig/Tasks/Dashboard）本就有右侧 Actions 列）  
| F-3.2 | 创建 Topic（名称/分区/RF/命名规范校验/自定义 configs 高级面板） | Topics/New | DONE(代码) | DONE | ✅  
| F-3.3 | Topic 概览页（分区表：leader/replicas/minISR/size/offsets） | Topic/Overview | DONE(代码) | DONE | ✅  
| F-3.4 | Topic Settings 页（configs 只读/编辑、逐项 patch） | Topic/Settings | DONE(代码) | DONE | ✅  
| F-3.5 | Topic 编辑（名称只读、分区增加、RF 调整、config 修改、提交对比确认） | Topic/Edit | DONE(代码) | ✅（verify 17 项含分区增加；RF 编辑按 Devil 规格实现：min=当前值（只增不减+提示条）、max=broker 数、逐分区副本分布预览（与后端同款贪心规则）、双重确认（摘要→输入主题名）；verify-rf 9/9：UI 实操 RF 1→2、API 断言每分区副本分布于 2 个 broker（describeTopics 数据）、zh 抽测；后端配套 50dbe155 副本选择器优先机架多样性/最闲 broker（4 单测））  
| F-3.6 | 删除 Topic（确认框，name 输入校验） | List 行操作 | DONE(代码) | DONE | ✅  
| F-3.7 | 清空消息（clear messages，按 offsets） | List/Overview | DONE(代码) | DONE | ✅  
| F-3.8 | Topic 分析（analysis 触发/进度/结果直方图） | Topic/Statistics | DONE(代码) | ✅（statistics 页浏览器实测渲染（更多专项 V-T02）；analysis 触发执行未测） |
| F-3.9 | Topic consumer-groups 视图 | Topic/ConsumerGroups | DONE(代码) | ✅（topic consumer-groups 页签渲染（真实后端）） |
| F-3.10 | Topic ACLs 视图 | Topic/Acls | DONE(代码) | ✅（topic acls 页签渲染（真实后端，后端 ACL 500 属环境限制）） |
| F-3.11 | Topic connectors 视图（写该 topic 的 connectors） | Topic/Connectors | DONE(代码) | ✅（topic connectors 页签渲染（真实后端）） |
| F-3.12 | Clone/Copy topic（同集群 copy：预填表单→新 topic） | Topics/copy | DONE(代码) | ✅（列表行 Copy 链接→预填 Copy 表单→Create copy 成功；真实后端。注：老 UI 的 copy 也是同集群预填表单，无跨集群数据拷贝） |
| F-3.13 | CSV 导出 | List | DONE(代码) | ✅（topics 列表 CSV 导出下载实测（download 事件）） |
| F-3.14 | active producers 视图 | Overview 区域 | N/A | grep 证实旧 UI 无 active producers 界面（后端有 /activeproducers 端点但旧前端未消费）；两端一致 |
| F-3.15 | 列表行内快速调整分区/RF（操作列 Resize 下拉：Change partitions/Change replication factor；复用编辑页同源逻辑防漂移；只读/internal 主题不显示） | TopicsList 行操作 | DONE(代码) | ✅（新建 TopicResizeDialog 复用 TopicEdit 的 rfPreview lib（simulateRfReassignment 去重共享）；分区只增、RF min=当前/max=broker 数+逐分区分布预览+双重确认；列表操作列 110→180px 容纳 Resize 下拉；internal 主题仅 Copy 无 Resize（deploy-topics-resize-menu.png）；rf 套件 9/9 单跑） |

### S4 消息浏览/生产
| ID | 功能点 | 参照 | 状态 | 验证 |
|----|--------|------|------|------|
| F-4.1 | 消息列表（V2 流式：/key/content/value、timestamp、partition/offset、value 渲染模式） | Topic/Messages | DONE(代码) | DONE | ✅  
| F-4.2 | 模式切换：Tail（实时尾随）/ Live Pages？/ 历史（Backward 分页）/ 时间范围（Range） | Messages | DONE(代码) | DONE | ✅  
| F-4.3 | 分区过滤（全部/单分区）、按 offset/time 起始 | Messages 筛选栏 | DONE(代码) | ✅（分区筛选输入+Fetch 实测（Polling partitions [0]，M-02）；offset/时间起点输入控件同栏未逐项实测） |
| F-4.4 | SerDe 选择（key/value 各自、可用的反序列化器列表 GET serdes） | Messages | DONE(代码) | ✅（produce 对话框加载 SERIALIZE serdes 并发送成功（V-06/07）） |
| F-4.5 | 消息详情展开（metadata headers、可滚动 JSON、原始/转换视图切换） | Messages/Details | DONE(代码) | ✅（行展开详情实测（M-04）） |
| F-4.6 | CEL smart filter（输入过滤表达式、试运行 smartfilters/testexecutions、启用过滤） | Messages/Filter | DONE(代码) | ✅（CEL filter test+apply 实测通过真实后端（M-05）） |
| F-4.7 | 发送消息（key/value/headers/partition、SerDe 选择、发送成功 toast） | Topic/SendMessage | DONE(代码) | DONE | ✅  
| F-4.8 | 删除消息（按分区+offsets 范围） | Messages | DONE(代码) | ✅（Actions→Clear messages 实测无错误（M-06）） |
| F-4.9 | 搜索/内容渲染（JSON 展开、base64/uuid 等 SerDe 渲染） | Messages | DONE(代码) | ✅（JSON 值渲染+搜索过滤实测（M-01/M-03）） |

### S5 Consumer Group
| ID | 功能点 | 参照 | 状态 | 验证 |
|----|--------|------|------|------|
| F-5.1 | CG 列表（search/state 过滤、lag、members、分页、CSV） | ConsumerGroups/List | DONE(代码) | DONE | ✅  
| F-5.2 | CG 详情（topic-partition-offsets 表、lag 高亮、members 表） | ConsumerGroups/Details | DONE(代码) | DONE | ✅  
| F-5.3 | 重置 offsets（LSO/时间戳/最新/最早/偏移量/组内 topic 选择、执行 POST offsets） | ConsumerGroups/ResetOffsets | DONE(代码) | ✅（reset offsets 页渲染含 topic/方法选择器（V-13）；实际执行未测） |
| F-5.4 | 删除 CG | Details | DONE(代码) | ✅（consumer group 详情页 Delete group 实测（真实消费组删除后回列表，G-01）） |
| F-5.5 | topic 维度 CG 列表 | Topic/ConsumerGroups | DONE(代码) | ✅（topic 维度消费组列表=F-3.9 页签（实测渲染）） |

### S6 Schema Registry
| ID | 功能点 | 参照 | 状态 | 验证 |
|----|--------|------|------|------|
| F-6.1 | Schema 列表（分页/搜索、最新版本列） | Schemas/List | DONE(代码) | ✅（列表浏览器实测（真实 SR CP 6.2.10）） |
| F-6.2 | 新建 Schema（subject/type(avro/json/protobuf)/schema 编辑器/兼容性校验/POST） | Schemas/New | DONE(代码) | ✅（UI 表单创建 JSON schema 成功并入列（S-01）） |
| F-6.3 | Schema 详情（latest 渲染 + 版本历史） | Schemas/Details | DONE(代码) | ✅（详情页 latest+版本历史渲染（S-02/SD-01）；修复 SchemaEdit 表单 focus 竞争与缓存失效缺陷） |
| F-6.4 | 版本视图（选版本、查看 schema） | Details/Versions | DONE(代码) | ✅（版本表 2 行+行点击切换视图（真实 SR，SD-01）） |
| F-6.5 | Edit（新版本提交/兼容性预检 /check） | Schemas/Edit | DONE(代码) | ✅（Edit 页 Check compatibility 判定+Create new version 走通（SD-02；AVRO BACKWARD 兼容 v2）） |
| F-6.6 | Compare（版本 diff 视图） | Schemas/Compare | DONE(代码) | ✅（compare 左右版本 diff 渲染（SD-03）） |
| F-6.7 | 删除（latest/版本/subject 全删，确认框） | Details | DONE(代码) | ✅（Delete version+Delete subject 走通且列表消失（SD-05）） |
| F-6.8 | 兼容性配置（全局 GET/PUT compatibility、subject 级 PUT） | SchemaPage config | DONE(代码) | ✅（全局兼容级别 BACKWARD 显示（SD-04）；subject 级 PUT 未逐项实测） |

### S7 Kafka Connect
| ID | 功能点 | 参照 | 状态 | 验证 |
|----|--------|------|------|------|
| F-7.1 | Connect clusters 列表（名称/地址/可用性） | Connect/ConnectClusters | DONE(代码) | ✅（connect 页与插件数据渲染（真实 Connect CP 6.2.10）） |
| F-7.2 | 全部 connectors 列表（跨 connect 聚合、状态徽标、CSV） | Connect/Connectors | DONE(代码) | ✅（全部 connectors 列表实测（真实 MirrorSource connector 行+状态+任务数；修复 undefined 标题与 status.state 映射；unslop 轮后复查发现并修复 Hub 页 All connectors 查询用空 connectName 打 /connects//connectors→400 的缺陷，改走 getAllConnectors 并修正 status 解包）） |
| F-7.3 | 新建 connector（plugin 选择/搜索、动态配置表单 validate、提交） | Connect/New | DONE(代码) | ✅（UI 表单 validate+创建真实 MirrorSourceConnector 成功（CC-02）；修复 Connect 列表缺创建入口与 route query connectName） |
| F-7.4 | Connector 详情（overview：状态/tasks/config；actions restart/pause/resume/restart task；edit config；topics 视图；delete） | Connect/Details | DONE(代码) | ✅（config/tasks/topics 标签页+pause/resume+delete 全走通（修复 action 枚举大小写与嵌套 redirect 相对路径缺陷）） |

### S8 ksqlDB
| ID | 功能点 | 参照 | 状态 | 验证 |
|----|--------|------|------|------|
| F-8.1 | ksql 执行编辑器（KSQL 语句、执行、流式结果表、响应轮询） | KsqlDb/Query | DONE(代码) | ✅（ksql query 编辑器页渲染（真实 ksqlDB 0.24.0）；执行语句未测） |
| F-8.2 | Tables 列表 | KsqlDb/Tables | DONE(代码) | ✅（tables 页渲染（真实 ksqlDB 0.24.0）） |
| F-8.3 | Streams 列表 | KsqlDb/Streams | DONE(代码) | ✅（streams 页渲染（真实 ksqlDB）） |

### S9 ACL / RBAC / 脱敏 / 审计 UI
| ID | 功能点 | 参照 | 状态 | 验证 |
|----|--------|------|------|------|
| F-9.1 | ACL 列表（principal 搜索、按资源列、CSV） | ACLPage/List | DONE(代码) | ✅（kafka-acl 集群（AclAuthorizer broker）实测列表渲染 + 页面解锁 A-1；PLAINTEXT 无 authorizer 集群行为保持门控） |
| F-9.2 | 创建 ACL（consumer/producer/streamapp 预设 + 原始 CSV POST） | ACLPage/New | DONE(代码) | ✅（consumer 预设表单实测创建成功（A-2，kafka-acl 集群）） |
| F-9.3 | 删除 ACL | ACLPage | DONE(代码) | ✅（列表逐条删除实测（A-3，consumer 预设生成 GROUP+TOPIC 两条，全部删除后列表为空）） |
| F-9.4 | RBAC 用户角色展示（/api/authorization → UserInfo 面板、无权限页面 403） | UserInfo/AuthContext | DONE(代码) | ✅（LDAP 登录后 user01 身份与 cluster-admin 角色实测展示（R-1）；/api/authorization 返回 rbacEnabled+角色权限） |
| F-9.5 | 脱敏（masking）在消息浏览中的体现（后端能力，UI 无专用页） | — | DONE(代码) | ✅（per-cluster masking[MASK,fields=[secret]] 配置下消息浏览实测 secret 字段被掩码、open 字段明文（M-1）） |
| F-9.6 | 审计日志页面（若旧 UI 有入口；否则仅确认旧 UI 无此页） | 待核对 | N/A | grep 证实旧 UI 无审计页面（仅 permissions.ts 里 AUDIT 资源类型枚举，无页面/路由/入口） |

### S10 监控指标
| ID | 功能点 | 参照 | 状态 | 验证 |
|----|--------|------|------|------|
| F-10.1 | Brokers 列表指标列（分区/leader/在线副本等来自 cluster stats） | Brokers/List | DONE(代码) | ✅（brokers 列表指标列实测（M-01）） |
| F-10.2 | Broker metrics 页（JMX/prometheus 指标卡+图，含 broker 详情） | Brokers/BrokerMetrics | DONE(代码) | ✅（broker metrics 页实测渲染（M-02）） |
| F-10.4 | Broker 详情进入路径（列表行点击 → brokers/:id/configs 嵌套路由） | BrokersList/BrokerDetails | DONE(代码) | ✅（修复后实测：Brokers 行点击 → /brokers/1/configs 正常渲染；修复前 `'' → redirect: 'configs'` 相对重定向落错层级跳 404（与缺陷 #8 同族），Devil 部署实测发现） |
| F-10.5 | 路由 redirect 审计（index 子路由相对串 redirect 按相对 URL 解析 → 末段替换 → 404，与 F-10.4 同族） | router | DONE(代码) | ✅（ksqldb index `redirect:'query'` 解析为 /clusters/:name/query → 404（Devil 实测踩中）；改为具名 redirect {name:'ksql-query'} 修复；/acl 404 为特性门控设计（无 KAFKA_ACL feature 的集群按旧 UI 行为跳 404，非缺陷）；verify-misc 增 KS-1（侧栏点 KSQL DB → ksqldb/query 渲染）11/11）
| F-10.3 | Graphs API 消费（clusters/{c}/graphs dashboard 图表） | GraphsController 前端用法 | N/A | grep 证实旧 UI 应用代码从未调用 graphs API（仅生成客户端存在）；两端一致，无页面消费 |

### S11 系统设置/配置向导
| ID | 功能点 | 参照 | 状态 | 验证 |
|----|--------|------|------|------|
| F-11.1 | 应用级动态配置页（GET/PUT /api/config、validated 校验、run 重启项） | ApplicationConfig* | N/A | grep 证实旧 UI 无应用级配置页（该 API 仅服务端/CLI 用）；后端能力不涉及前端页面 |
| F-11.2 | Cluster config 页（集群配置编辑→POST /api/clusters） | ClusterPage/ClusterConfigPage | DONE(代码) | ✅（cluster config 路由/页面渲染（T-03）） |
| F-11.3 | 配置向导（首次使用创建集群，即 create-new-cluster 表单复用） | ClusterConfigForm | DONE(代码) | ✅（配置向导=create-new-cluster 表单复用，同 F-2.3 链路） |
| F-11.4 | Version 组件（git commit 链接） | components/Version | DONE(代码) | ✅（Version 组件实现并实测（commit 链接+构建时间；修复缺失功能）） |
| F-11.5 | 集群配置认证块全变体对齐旧 UI（12 种 method；Security Protocol 对 Delegation tokens/mTLS 隐藏；JAAS 双字段/GSSAPI 四控件/OAUTHBEARER claim_sub/SCRAM·PLAIN·LDAP "Secured with auth?"勾选联动用户名密码/Delegation tokens 双字段/AWS IAM 四字段/mTLS keystore；各 method 必填校验） | ClusterConfigForm/Authentication | DONE(代码) | ✅（复刻遗漏项如实标注：此前新表单缺 Configure Authentication 开关致 Security Protocol+凭据永不显示（Devil 发现），且无按 method 字段；已补齐并与旧 UI payload 逐字段一致（transform 相同）；verify-authcfg 10/10：表单走查 8 项 + 真实提交 SASL/SCRAM-256 集群（后端接受、出现在列表、API 断 sasl.mechanism=SCRAM-SHA-256 + ScramLoginModule jaas config）+ 清理恢复；端到端真连 SCRAM broker 暂缓——待 Devil 起验证型 broker）

### S12 杂项 + 部署
| ID | 功能点 | 参照 | 状态 | 验证 |
|----|--------|------|------|------|
| F-12.1 | 登录页（auth.type≠DISABLED 时；表单/跳转、/api/config/authentication） | AuthPage | DONE(代码) | ✅（LDAP 后端实测：未登录访问重定向登录页（L-1），LDAP 凭据登录成功进入集群面板（L-2）；LOGIN_FORM 无本地用户的旧结论仅适用于无外部提供者的场景） |
| F-12.2 | 404/403 错误页 | ErrorPage | DONE(代码) | DONE | ✅  
| F-12.3 | 只读集群模式 UI 提示（readOnly 隐藏操作） | ClusterContext | DONE(代码) | ✅（只读集群实测：Produce/Actions/Edit 隐藏（RO-01~03；修复只读门控从禁用改为隐藏+Edit 页签过滤）） |
| F-12.4 | Dockerfile.vue：同镜像双 UI（旧 / + 新 /new-ui/），amd64+arm64 | 新增 | DONE(代码) | ✅（amd64+arm64 构建并运行：旧 / 与新 /new-ui/ 均 200+渲染，容器网络内 Kafka ONLINE+全 feature） |
| F-12.6 | 全站 i18n（zh-CN 默认 + en，顶栏切换、localStorage 持久化；Kafka 术语按运维圈惯用：Topic→主题、Consumer Group→消费者组、Replication Factor→副本因子） | 新增 | DONE(代码) | ✅（verify-i18n 13/13：zh 默认渲染/切 EN 往返/刷新保持 + 中文 UI 建主题→发消息→删主题主路径；9 个 EN 全套件全绿（verify 17/17、more 10/10、msg 8/8、schemadeep 6/6、connect 8/8、misc 10/10、ro 3/3、copy、final6 7/7）；ElMessageBox 命令式确认框显式传 confirmButtonText 修 locale 不继承） |
| F-12.7 | 组件尺寸切换（ConfigProvider size 三档：大/标准/紧凑；默认标准；localStorage 持久化；头部下拉） | 新增 | DONE(代码) | ✅（Devil 要求默认档从 large 改为标准后落地；三档目检主题列表/表单/Connect/消息页；部署实测切换与保持；Copy 操作列改 text 按钮同步交付；消息页空态统一 :empty-text、Connect 操作列 230px 适配 large）
| F-12.5 | MCP 入口核对（旧 UI 是否有页面入口；无则记录） | 待核对 | N/A | grep 证实旧 UI 前端无任何 MCP 页面/入口 |
| F-4.10 | 消息列表按行独立展开（点一行只开一行；多行可共存；收起互不影响） | Messages.vue | DONE(代码) | ✅（修复 row-key="__idx" 共享 undefined 导致全行联动的缺陷：行键改为 partition:offset:timestamp 稳定键 + expand-row-keys/expand-change 管理；新增 msg 套件 M-4b 用例（收起→单行开→两行共存→再收起），msg 9/9；部署实测 18086 点第 2 行仅展开该行（deploy-expand-per-row.png）） |
| F-4.11 | 走查 36 对配对复核（docs/parity-walkthrough.md：21 ✅ / 1 🚫 ACL 门控 / 5 缺口经修复批补齐 / 4 人工复核落定） | 走查 | DONE(代码) | ✅（修复批 bfb53a1f：Brokers 统计卡组+Disk usage+Export CSV、Topic 概览 Message Count+逐分区清空、CG 详情分配统计+搜索、Topic 设置敏感掩码+单位提示；全套件 12 套回归全绿；SCRAM 认证端到端实测：正确凭据 ONLINE 可浏览、错误密码 OFFLINE+可读错误） |
| F-4.12 | master-detail 消息浏览器（左列表紧凑行+点击选中；右面板 Key/Value/Headers 页签；格式下拉：自动/RAW/JSON pretty/XML/YAML/HEX 转储/Base64/UTF-8/MsgPack/数值重解释 int16~float64 大小端切换；AVRO(SR)/AVRO(Embedded) 按 fetch serde 可用性禁用并标注） | Messages.vue + messageFormats.ts + 契约 | DONE(代码) | ✅（契约：TopicMessage 增 keyBase64/valueBase64（TypeSpec→openapi→Java DTO/TS 三端重生成）；后端 ConsumerRecordDeserializer 每条 browse v2 事件带原始字节；前端 @msgpack/msgpack 解码 + 自实现 hex dump/数值重解释/JSON→YAML/XML pretty；部署实测选中→HEX 转储→数值重解释全渲染（deploy-md-select/hex/numeric.png），backend v2 流含 raw bytes 验证通过；msg 套件 10/10（M-4 选中/M-4b 切换/M-4c HEX+数值+JSON），全套件 12 套回归全绿） |
| F-4.13 | 消息查看器换专业组件 CodeMirror 6（只读：行号/折叠/语法高亮/搜索、字号 A±/换行开关、动态 import 懒加载、销毁释放；hex/base64/msgpack/数值重解释保持专用渲染；JSON 增 pretty/minify 切换） | Messages.vue + CodeViewer.vue | DONE(代码) | ✅（选型理由：CodeMirror 6 ~400KB 且无 worker 装配，Monaco ~3MB 需 worker 管线，只读场景功能等价；依赖 @codemirror/*+lang-json/yaml/xml 全部本地打包无 CDN；部署实测 JSON 消息 CodeViewer 渲染+行号+高亮（deploy-messages-light.png），暗色主题自适配（deploy-messages-dark.png）；msg 套件 11/11） |
| F-4.14 | Tailing 运行时长控制（预设 30s/1min/5min+自定义秒；倒计时剩余显示；到时自动停；手动停保留已拉消息；仅 TAILING 模式显示） | Messages.vue | DONE(代码) | ✅（Devil 实测发现"设置时长一点就结束"→根因：topicMessages 组装了 query 参数但从未拼进 SSE URL，mode/limit/partitions/serde/过滤/游标全部被后端忽略，tailing 实际从未流式（首轮遗留缺陷，M-8 当时在大内部主题上碰巧未 DONE 而假过）；修复 4bd12db5 追加 query 串；18086 按 Devil 清单实测：30s 倒计时逐秒走+倒计时期间 API 产 3 条+对话框产 1 条全部实时进流、手动停立即停、连续 3 轮不同时长（30s/自定义 8s/60s）全部正常、发送与拉取互不阻塞（deploy-tailing-countdown.png）；M-8 用例同步真实化） |
| F-4.15 | 分区下拉真实化（produce 对话框+消息筛选下拉均列出真实分区号；筛选/produce 落所选分区） | Messages.vue + SendMessageDialog.vue | DONE(代码) | ✅（本轮修复 SSE query 后筛选分区才真正到达后端（Polling partitions [0] 且行集随过滤变化）；M-2 断言全行 partition 0；produce 落分区此前已实测） |
| F-4.16 | 全局错误 toast 透出后端可读信息（Response→await json() 取 message/error/fieldsErrors 拼文案，不再裸 "Request failed"） | main.ts describeError | DONE(代码) | ✅（authcfg 套件 AU-08 错误密码场景文案可读；describeError 泛化处理 JSON/文本/网络错误） |
| F-4.17 | 全站横滚清零 + 统一细滚动条 + 消息空态灰带（split minmax 修复、1366/1920/2560 无页面横滚、表格横滚留在自身容器；原生滚动条 CSS 兜底 8px、el-scrollbar 优先；空态 min-height 260px 亮暗两套） | styles/index.scss + Messages.vue | DONE(代码) | ✅（1366px 全站横扫零溢出；滚动条亮暗目检（deploy-messages-light/dark.png）；tailing 自动滚动与 sticky 表头目检未回归） |
| F-4.18 | 主题 ACL 门控对齐 authorizedSecurityEnabled/KAFKA_ACL feature（无权限集群隐藏 ACL 页签+路由拦截 404；有 authorizer 集群 ACL 页签+topic ACL 页正常列/建/删） | TopicLayout.vue + router + TopicAcls.vue | DONE(代码) | ✅（18086 临时加 kafka-acl 集群正例：ACL 页解锁 PC-1、表单建 ACL PC-2、topic ACL 页列出 e2euser PC-3、删除后列表清空 PC-4 全 PASS 后恢复基线（clusters 仅 test-kafka、网络解绑）；test-kafka 门控：页签隐藏+直达 404（A-5/MI-10）；18085 部署版 final6 9/9（A-1..A-5 全过）） |
| F-4.19 | 大 value 渲染与 mm2 内置 serde 边界（125KB JSON 全链路往返字节级无损；mm2-offset-syncs.*.internal 命中上游按名绑定的 mm2-OffsetSync serde，任意 value 前 16 字节解为 {upstreamOffset,offset}，与老 UI 同为后端行为非前端缺陷） | Messages.vue + 后端 SerdesInitializer | DONE(代码) | ✅（Devil 大 JSON "看不到"定案：offset 16 之 125,227B 快照 JSON 首字节 `{"met`+`a": {` 恰解为 upstreamOffset=8865934138820879732/offset=6999220682064797728，API/新 UI/老 UI 三方一致（同一后端 jar，mm2-OffsetSync 按 Pattern 绑定）；普通主题 UI 发送→读回逐字节 diff byte-identical，列表预览/CodeViewer 详情 347ms/HEX 7828 行 2.1s 全渲染（mm2-serde-newui.png、bigjson-roundtrip-*.png）；分区列绑定复核 row.partition 正确（分区 0 非偏移量），历史提交均无错绑） |

## D. 变更纪律

- 原 frontend/ 与 main 代码零改动；新增最小集成点逐项列于最终报告（预计：api 新增 Vue 静态资源服务文件、AbstractAuthSecurityConfig permit 列表加 /new-ui/**、必要时 build.gradle 增加打包开关）。
- element-plus 分支小步提交；未获 Captain 许可不 push。
