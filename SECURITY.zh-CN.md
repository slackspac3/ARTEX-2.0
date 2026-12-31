# ARTEX 2.0 安全政策

[设备会话](docs/device-sessions.md) · [维护与隐私](docs/fork-differences.md#maintenance-and-privacy-updates) (英文)

[AI 治理](docs/ai-governance.md) · [授权与审计](docs/authorization-audit-review.md) · [密钥轮换](docs/OPS.md#panel-key-rotation) (英文)

单项服务的审批不能授予整台主机的访问权限。升级前请核对历史排除规则。在审计历史中，通过请求 ID 分别核对请求、HTTP 响应和已确认的数据库事务。

[English](SECURITY.md) · [Deutsch](SECURITY.de.md) · [日本語](SECURITY.ja.md) · [Русский](SECURITY.ru.md) · [简体中文](SECURITY.zh-CN.md)

## 报告安全问题

请先确认问题属于 [ARTEX 2.0](https://github.com/slackspac3/ARTEX-2.0)。访问本分支的[安全页面](https://github.com/slackspac3/ARTEX-2.0/security)。如果可以私下报告，请使用该渠道。否则请先向维护者确认安全的联系方式。不要在公开议题、日志或讨论中发布漏洞细节、密码、令牌、客户名称或原始证据。

请提供提交号、平台、受影响的组件、预期与实际行为、影响范围和经过脱敏的最小复现说明。不要在未经授权的环境中验证问题。原项目的问题请使用原项目指定的报告渠道。

## 访问控制

使用获得书面授权的范围。不要将公共后缀当作授权范围。保留本地管理员、复核人和发布者之间的职责分离。定期复核会话。发现异常时先限制访问，再核实身份并撤销相关会话。已下载的数据不能通过注销会话收回。

新密码采用带独立随机盐的 Argon2id。旧版 bcrypt 记录在成功登录后升级。请单独保护数据库备份和密钥。面板与报告账户使用独立凭证。

## 证据与数据处理

限制证据、模型使用数据和日志的保存期限与可见范围。通过受信任的独立渠道获取签名公钥。若摘要或签名不匹配，隔离文件并联系保管人。不要在报告或工单中复制私有路径、完整服务响应或模型输入。详见[英文安全政策](SECURITY.md)和[账户指南](docs/local-accounts.md)。

轮换前请使用 `scripts/rotate-secrets.sh --check` 检查数据库迁移记录。数据库提交与密钥文件替换分开执行，请分别核实结果。
