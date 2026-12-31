# ARTEX 2.0 安装与升级指南

[English](INSTALL.md) · [Bahasa Indonesia](INSTALL.id.md) · [Deutsch](INSTALL.de.md) · [日本語](INSTALL.ja.md) · [Русский](INSTALL.ru.md) · [简体中文](INSTALL.zh-CN.md)

## 可用方式

[artex-install-status-begin]: #

ARTEX 2.0 计划采用 CLI 安装。

| 方式 | 范围 | 状态 |
| --- | --- | --- |
| CLI | 在主机上运行完整应用。尚未完成端到端安装验证。 | 未验证 |
| Docker | 本分支已撤回独立报告镜像，目前没有经过验证的完整应用镜像。 | 已撤回 |

报告功能仍在 Assurance Center 中。CI 提供测试结果、依赖审计资料和 Linux x86-64 面板访问恢复工具包。 [安装常见问题（英文）](docs/reporting-faq.md#installation-faq)

[artex-install-status-end]: #

启用托管账户后，浏览器扩展无法采集数据。部署前请检查审批历史和待验证事项。 [FAQ](docs/reporting-faq.md#can-i-use-the-browser-extension-with-managed-accounts) · [ARTEX 2.0](docs/upstream-maintenance.md#outstanding-verification)

[设备会话](docs/device-sessions.md) · [维护与隐私](docs/fork-differences.md#maintenance-and-privacy-updates) (英文)

[AI 治理](docs/ai-governance.md) · [授权与审计](docs/authorization-audit-review.md) · [密钥轮换](docs/OPS.md#panel-key-rotation) (英文)

单项服务的审批不能授予整台主机的访问权限。升级前请核对历史排除规则。在审计历史中，通过请求 ID 分别核对请求、HTTP 响应和已确认的数据库事务。

### 核对版本

以下命令仅获取仓库历史以便核对版本。请将输出与目标提交记录比对。此操作不会安装或启动应用。

```sh
git clone --filter=blob:none --no-checkout https://github.com/slackspac3/ARTEX-2.0.git ARTEX-2.0-review
cd ARTEX-2.0-review
git rev-parse HEAD
```

本页说明本分支已验证的准备步骤和限制。原项目的安装视频、镜像、软件包或命令不能证明已经安装了本分支。请对照[英文安装指南](INSTALL.md)查看最新验证范围。

## 变更前检查

1. 核实仓库所有者、分支和完整提交号。对照 [GitHub Actions](https://github.com/slackspac3/ARTEX-2.0/actions/workflows/artex-ci.yml) 检查该提交的结果及跳过的任务。
2. 在隔离环境中准备经批准的数据库备份。先执行恢复演练，再安排变更窗口。不要把旧的独立报告卷接到测试环境或综合应用。
3. 数据、令牌和配置保存在受保护的位置。不要提交到 Git，也不要复制到支持工单。使用受信任的 HTTPS 来源。若代理对网页额外启用 HTTP Basic 认证，请避免覆盖 API 使用的身份验证头。
4. 检查 [数据库索引说明](docs/ARCHITECTURE.md)以及[模型耗时数据](docs/model-telemetry.md)的迁移要求。大型数据库的索引变更需要预留维护时间。

## 首次使用与恢复

首次启动后，通过受保护的本地连接或 HTTPS 打开设置页。面板管理员使用一次性令牌，Assurance Center 使用单独的工作区设置码。两者有效期均为一小时。密码至少包含 15 个 Unicode 字符，UTF-8 编码后不得超过 72 字节。不能只含空白或包含控制字符。请设置第二名独立的本地管理员，避免共享账户。

若面板密码遗失，请先停止使用同一数据库的面板服务，按[受保护的恢复流程](docs/local-accounts.md#panel-password-recovery)操作。旧的 `-p` 参数已停用。具名账户应通过另一名管理员在 Manage Accounts 中重置。

## 验收与故障排查

- 使用虚构记录验证登录、分页、单个会话注销、公司切换和审批。确认注销其他会话不会使当前会话失效。
- 更新目标地址后若系统要求提供新密钥，请先独立核实新地址。遇到重定向错误时，请核实接收方，不要关闭验证。
- 查看[测试报告](docs/testing-coverage.md)与[维护指南](docs/package-maintenance.md)。遇到失败时保留脱敏错误信息，不要修改迁移校验值或删除数据卷。
