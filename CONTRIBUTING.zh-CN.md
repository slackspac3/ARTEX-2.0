# 为 ARTEX 2.0 做贡献

[设备会话](docs/device-sessions.md) · [维护与隐私](docs/fork-differences.md#maintenance-and-privacy-updates) (英文)

[AI 治理](docs/ai-governance.md) · [授权与审计](docs/authorization-audit-review.md) · [密钥轮换](docs/OPS.md#panel-key-rotation) (英文)

单项服务的审批不能授予整台主机的访问权限。升级前请核对历史排除规则。在审计历史中，通过请求 ID 分别核对请求、HTTP 响应和已确认的数据库事务。

[English](CONTRIBUTING.md) · [Deutsch](CONTRIBUTING.de.md) · [日本語](CONTRIBUTING.ja.md) · [Русский](CONTRIBUTING.ru.md) · [简体中文](CONTRIBUTING.zh-CN.md)

## 提交前

请针对本分支的 `main` 提交独立、可回退的变更。说明目的、影响、迁移要求、验证证据和未测试项目。安全问题按[私下报告流程](SECURITY.zh-CN.md)处理。使用虚构数据，请勿使用生产凭证或客户记录。

## 测试和文档

在已安装锁定依赖的 `web` 目录中使用 Node 24。`node scripts/run-tests.mjs` 自动发现 `package.json` 中全部 `test:*` 脚本。只复查翻译时可运行 `npm run test:i18n`。新增测试应加入正确的脚本并确认会被自动发现。完整流程见[贡献指南](CONTRIBUTING.md)。

语言变更需要同步可见标签和无障碍名称，并检查书写方向、键盘操作、移动端布局与错误提示。请保留品牌、缩写和代码标识符。检查本地账户、工作区隔离以及隐私保护是否保持不变。

在仓库根目录检查文档。更新安装状态时先修改 `docs/installation-status.json`，再生成并检查所有语言的状态区块。

```sh
python3 -B .github/ci/installation_docs.py --write
python3 -B .github/ci/installation_docs.py
python3 -B scripts/check-fork-guides.py
```

请同步更新 README、安装指南、常见问题、分支差异和变更日志。成功的组件测试不能代替完整安装验收。
