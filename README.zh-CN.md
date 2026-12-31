# ARTEX 2.0

[English](README.md) · [Bahasa Indonesia](README.id.md) · [Deutsch](README.de.md) · [简体中文](README.zh-CN.md)

ARTEX 2.0 是基于 [ARTEX](https://github.com/BaaRai/ARTEX) 的独立分支。它为获得书面授权的内部安全团队提供本地账户、证据核验、交接记录、独立审批和客户报告。分支的测试结果只适用于对应的提交。使用前请核实授权范围、有效期、数据处理要求和停止条件。

## 安装状态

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

请先阅读[安装与升级指南](INSTALL.zh-CN.md)、[安全政策](SECURITY.zh-CN.md)和[与原项目的差异](docs/fork-differences.md)。保留旧报告数据库的备份，当前分支不会自动迁移它。

## 账户和设备

面板账户 `ARTEX` 与 Assurance Center 中的具名账户相互独立。本分支使用手动创建的本地账户。管理员可在 Manage Accounts 中维护角色和账户状态。在 Account Security 中可以查看当前及其他登录会话，输入当前密码后可单独注销一个会话或注销其他所有会话。列表中的浏览器名称不能作为身份凭证。

## 报告与证据

在 Assurance Center 中打开 Red Team Workspaces，依次记录任务简报、工作日志、换班交接、发现复核、联合复盘和客户报告。请将内部备注与可对外披露的证据分开，由未参与撰写的发布者审批。签名验证可以确认收到的文件与签名相符，但不能证明结论正确。请通过独立渠道确认公钥来源。

## AI 使用信息与隐私

模型首次输出时间可能早于用户看到第一段文字的时间。缺失采样不代表响应耗时为零。提示长度警告用于提醒预算限制，不代表结论可信，也不改变模型配置。复核人员仍需查看证据、假设和不确定性。

## 文档和贡献

- [会话管理](docs/device-sessions.md)与[本地账户](docs/local-accounts.md)
- [模型耗时](docs/model-telemetry.md)与[提示长度警告](docs/local-models.md#prompt-size-warnings)
- [测试范围和限制](docs/testing-coverage.md)与[常见问题](docs/reporting-faq.md)
- [贡献指南](CONTRIBUTING.zh-CN.md)
