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
