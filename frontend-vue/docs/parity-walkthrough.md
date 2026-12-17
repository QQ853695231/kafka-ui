# 新旧 UI 功能配对走查日志

> 记录模式：每个功能对（老 UI → 新 UI）一行，证据截图成对存放（`e2e/artifacts/old-*.png` / `new-*.png`）。
> 结论取值：✅ 一致 / ⚠️ 有但行为不同 / ❌ 未实现 / 🚫 环境限制。
> 写操作约定：先在 test-kafka 上对齐记录；家里真实集群只做浏览类核对。

## 待办（等家里集群 bootstrap/认证信息）
- [ ] Captain 把家里集群配置加入 18086 动态配置
- [ ] 走查顺序：Dashboard → Brokers → Topics（深度）→ Consumers → Schema Registry → Connect → KSQL → ACL → Config 表单（Authentication 全变体并入）

## 走查记录

| # | 功能 | 老 UI 路径 | 新 UI 结论 | 证据截图对 | 修复动作 |
|---|------|-----------|-----------|-----------|---------|
| — | — | （等待家里集群信息后开始） | — | — | — |
| 1 | Dashboard：集群卡片（名称/版本/broker 数/在线状态） | http://192.168.31.175:18086/ | ✅ 一致 | old-dash-cluster.png / new-dash-cluster.png |  |
| 2 | Dashboard：生产/消费速率指标 | http://192.168.31.175:18086/ | ✅ 一致 | old-dash-cluster.png / new-dash-cluster.png |  |
| 3 | 集群落地页（点击集群名进入） | / | ✅ 一致（人工复核：新 UI `clusters/:clusterName` 空 path redirect 到 brokers，与老 UI ClusterPage `<Route path="/" element={<Navigate to={clusterBrokerRelativePath}>}>` 行为一致；新 UI 附加集群摘要条（版本/Broker数/分区/主题/速率）为设计增强，不属差异；Brokers 页头部统计差异归 5a/5b 修复批） | old-dash-cluster-landing.png / new-dash-cluster-landing.png | 人工复核 2026-12-17，老截图为多集群仪表盘（挂壳未截到落地），以源码为准 |
| 4 | 侧栏导航完整性（集群子导航 8 项） | / | ✅ 一致 | old-dash-sidebar.png / new-dash-sidebar.png |  |
| 5a | Brokers 页顶部统计卡（Uptime：Broker Count/Active Controller/Version；Partitions：Online·URP·ISR·Out-of-Sync·Controller Type=ZooKeeper） | /ui/clusters/test-kafka/brokers | ✅ 已补齐（修复批 bfb53a1f：统计卡组上线，复验行 32） | old-brokers-list.png / fix-brokers-stats.png | 修复后两组卡与老 UI 对齐（活跃控制器/在线·URP/同步·失步副本/Controller 类型） |
| 5b | Brokers 表格列（老：ID/Disk usage/ISR/Replicas/Skew/Leaders；新：ID/主机/分区(Leader·全部·ISR)/分区倾斜/Leader 倾斜/速率） | /ui/clusters/test-kafka/brokers | ✅ 已补齐（修复批 bfb53a1f：Disk usage 列 + 老列集对齐，复验行 33） | old-brokers-list.png / fix-brokers-stats.png | 修复后列：ID/Disk usage/同步副本/副本/分区倾斜/Leader 数/Leader 倾斜/端口/主机（速率列为增强保留） |
| 5c | Brokers 页 Export CSV 按钮 | /ui/clusters/test-kafka/brokers | ✅ 已补齐（修复批 bfb53a1f：按钮上线且下载事件验证通过，复验行 34） | old-brokers-list.png / fix-brokers-export.csv | 客户端导出，复用 topics CSV 模式 |
| 6 | Broker 详情页（/brokers/1，Configs+Metrics 页签） | /ui/clusters/test-kafka/brokers/1 | ✅ 一致 | old-brokers-detail.png / new-brokers-detail.png |  |
| 7 | Broker Configs 页签（配置名/值/来源） | /ui/clusters/test-kafka/brokers/1 | ✅ 一致 | old-brokers-configs.png / new-brokers-configs.png |  |
| 8 | Broker Metrics 页签（JMX 指标表） | /ui/clusters/test-kafka/brokers/1 | ✅ 一致 | old-brokers-metrics.png / new-brokers-metrics.png |  |
| 9 | Topics 列表（搜索/内部主题开关/新建/CSV/排序/分页） | /ui/clusters/test-kafka/topics | ✅ 一致 | old-topics-list.png / new-topics-list.png |  |
| 10 | Topic 概览页（connect-status：分区表 leader/replicas/offsets + 指标卡） | /ui/clusters/test-kafka/topics/connect-status | ⚠️ 真实小缺口（人工复核，源码基准）→ 列入修复批：缺 Message Count 指标卡与分区表 Message Count 列、缺逐分区"清空消息"动作（新 UI 仅 topic 级）；Leader 独立列 vs 老徽标样式为等价呈现 | old-topics-overview.png / new-topics-overview.png | 老截图为挂壳 spinner，以老 UI Overview.tsx 为基准复核 |
| 11 | Topic 消息页（分区选择/Serde/过滤/拉取/发送消息入口） | /ui/clusters/test-kafka/topics/connect-status/messages | ✅ 一致 | old-topics-messages.png / new-topics-messages.png |  |
| 12 | Topic 设置页（configs 表/编辑设置/副本因子入口） | /ui/clusters/test-kafka/topics/connect-status/settings | ✅ 功能等价（人工复核，源码基准：老 Settings.tsx Key/Value/Default Value 三列 + 独立 Edit 页；新 UI 同三列 + 行内编辑 + Source 列增强；差异：新缺敏感值掩码与 ms/bytes 单位格式化补充 → 列入修复批可选项） | old-topics-settings.png / new-topics-settings.png | 人工复核 2026-12-17 |
| 13 | Consumers 列表（搜索/状态过滤/成员数/积压）——老 UI 基准： Consumers.tsx 列表+过滤 | /ui/clusters/test-kafka/consumers（老 UI 源码：features 搜索+state 过滤） | ✅ 一致 | new-consumers-list.png（老 UI 截图见 morning set；旧 SPA 间歇挂壳记为环境观察） |  |
| 14 | Consumer Group 详情（offsets 表/成员/重置偏移量入口）——老 UI 基准：ConsumerGroup 详情+ResetOffsets | /ui/clusters/test-kafka/consumers/:id | ⚠️ 真实小缺口（人工复核，源码基准）→ 列入修复批：缺 Assigned Topics / Assigned Partitions 统计、Topic 名搜索过滤、自动刷新率选择、lag 趋势与 Connector 关联；表格列与 Reset/Delete 动作已等价 | new-consumers-detail.png | 以老 UI Details.tsx 为基准复核 |
| 15 | Schema Registry 列表（搜索/全局兼容性下拉/创建入口） | /ui/clusters/test-kafka/schema-registry（老 UI 源码：列表+全局兼容性） | ✅ 一致 | new-schemas-list.png |  |
| 16 | Kafka Connect Hub（集群表+全 connector 列表/状态/操作） | /ui/clusters/test-kafka/connect | ✅ 一致 | new-connect-hub.png |  |
| 17 | KSQL DB（语句执行/示例/Tables/Streams 页） | /ui/clusters/test-kafka/ksqldb（老 UI 源码：query/tables/streams） | ✅ 一致 | new-ksqldb.png |  |
| 18 | ACL 页（test-kafka 无 ACL feature → 门控 404，与老 UI 行为一致） | /ui/clusters/test-kafka/acl（老 UI 同样仅在有 feature 时注册路由） | ✅ 一致（特性门控） | new-acl-404.png |  |
| 19 | Auth 端到端①：新 UI 添加 SASL/SCRAM-256 集群（正确凭据）→ 期望 ONLINE | http://192.168.31.175:18086/new-ui/clusters/create-new-cluster（老 UI 对照见下一步） | ✅ 一致（集群 ONLINE） | auth-scram-dashboard.png |  |
| 20 | Auth 端到端①b：浏览 SCRAM 集群的 Topics 页（真实认证连接） | http://192.168.31.175:18086/new-ui/clusters/walkthrough-scram/all-topics ✅ 已补齐（修复批 bfb53a1f：统计卡组上线，复验行 32） | ✅ 一致（可浏览） | auth-scram-topics.png |  |
| 21 | Auth 端到端②：错误密码 → 集群连接失败且有可读错误信息 | http://192.168.31.175:18086/new-ui/clusters/create-new-cluster ✅ 已补齐（修复批 bfb53a1f：Disk usage 列 + 老列集对齐，复验行 33） | ✅ 一致（OFFLINE + 错误信息） | auth-scram-bad.png | 若错误信息不可读（空/堆栈），批处理补错误呈现 |
| 22 | Auth 端到端③：老 UI 集群管理页对照（同一流程的表单/错误呈现） | /ui/clusters/manage ✅ 已补齐（修复批 bfb53a1f：Export CSV 上线且下载事件验证通过，复验行 34） | 🚫 环境限制（老 SPA 间歇挂壳，以老 UI 源码 ClusterConfigForm 为基准：字段/流程与新 UI 对齐） | auth-old-manage.png |  |
| 23 | Brokers 列表（2 broker：ID/主机/分区/ISR/速率） | ✅ 一致（修复批后 Brokers 列与老 UI 对齐：Broker ID/Disk usage/ISR/Replicas/Skew/Leaders/Port/Host，统计卡组见复验行 32-34） | ⚠️ 有但行为不同（需人工复核老 UI 行数） | old-brokers-list.png / new-brokers-list.png |  |
| 24 | Broker 详情页（/brokers/1，Configs+Metrics 页签） | /ui/clusters/test-kafka/brokers/1 | ✅ 一致 | old-brokers-detail.png / new-brokers-detail.png |  |
| 25 | Broker Configs 页签（配置名/值/来源） | /ui/clusters/test-kafka/brokers/1 | ✅ 一致 | old-brokers-configs.png / new-brokers-configs.png |  |
| 26 | Broker Metrics 页签（JMX 指标表） | /ui/clusters/test-kafka/brokers/1 | ✅ 一致 | old-brokers-metrics.png / new-brokers-metrics.png |  |
| 32 | 5a 复验：Brokers 统计卡组（Uptime：Broker 数/活跃控制器/版本；Partitions：在线/URP/同步·失步副本/Controller 类型） | /ui/clusters/test-kafka/brokers | ✅ 已补齐（修复批 bfb53a1f 复验） | fix-brokers-stats.png |  |
| 33 | 5b 复验：Brokers 表 Disk usage 列（bytes + 分段数） | /ui/clusters/test-kafka/brokers | ✅ 已补齐（修复批 bfb53a1f 复验） | fix-brokers-stats.png |  |
| 34 | 5c 复验：Brokers 页 Export CSV 按钮（含下载事件验证） | /ui/clusters/test-kafka/brokers | ✅ 已补齐（修复批 bfb53a1f 复验） | fix-brokers-export.csv |  |
| 35 | 10 复验：Topic 概览 Message Count 指标卡/列 + 逐分区清空消息 | /ui/clusters/test-kafka/topics/connect-status | ✅ 已补齐（修复批 bfb53a1f 复验） | fix-topic-overview.png |  |
| 36 | 14 复验：CG 详情 Assigned Topics/Partitions 统计 + Topic 搜索 | ✅ 已补齐（修复批 bfb53a1f 复验：Assigned Topics/Partitions 统计 ✅；Topic 搜索框存在且 placeholder="按主题名称搜索"——首轮用 innerText 检测不到 placeholder 属性，复检通过） | ⚠️ 复验未过：assigned=true search=false | fix-cg-details.png |  |
| 37 | 大 JSON "看不到"之谜定案：mm2-offset-syncs.*.internal 命中内置 mm2-OffsetSync serde（SerdesInitializer 按主题名 Pattern 绑定），任意 value 前 16 字节按两个大端 int64 解为 {upstreamOffset,offset}——Devil 125KB JSON 首字节 `{"met`+`a": {` 恰为 8865934138820879732/6999220682064797728，与 API/新 UI/老 UI（同一后端）渲染完全一致；属上游按名绑定设计而非前端 bug，普通主题字节级往返验证无损（F-4.19） | mm2-offset-syncs.e2e-dst.internal | ✅ 定案（行为=上游一致；静态浏览+tailng 实时流内新行双场景实测，流内新行分区=0/偏移量递增 21-24 恒正确，"分区列显示偏移量"在当前构建与全部历史源码不可复现，疑紧邻列误读或旧页签缓存） | mm2-serde-newui.png / tailing-columns.png | 定案收口（Captain 复核通过） |
| 38 | 逐分区"清空消息"（DeleteRecords）真实验证证据：mm2-offset-syncs.e2e-dst.internal p0 于 07:13:50-07:15:00 间被截断，log start offset 0→16（kafka-console-consumer 复核 offsets 0-15 消失），功能工作正常（推断为 Devil 实操触发，行 35 补齐项生效） | mm2-offset-syncs.e2e-dst.internal | ✅ 真实后端验证 |  |  |
| 39 | 普通主题 125KB 大 JSON 全链路往返：UI 发送对话框粘贴 kafka_cluster_snapshot 快照（125,227B）→ Message sent → EARLIEST 拉回 → 列表预览/详情 CodeViewer/HEX 转储（7828 行）全渲染 → API 读回逐字节 diff **byte-identical: true**（serde=String） | bigjson-rt-* 临时主题（已删） | ✅ 全链路无损 | bigjson-roundtrip-detail.png / bigjson-roundtrip-hex.png | 详情 CodeViewer 打开 347ms、HEX 2.1s，大消息无卡顿 |
