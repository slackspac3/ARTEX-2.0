# ARTEX 2.0 のインストール

[artex-install-status-begin]: #

ARTEX 2.0 では、同じアプリケーションを導入するために 2 つの方法を想定しています。このフォークではどちらも一連の導入手順を検証していません。

| 方法 | 想定する構成 | 全体の導入 |
| --- | --- | --- |
| CLI | ホスト上で直接実行し、必要な依存関係は管理者が管理します。 | 未検証 |
| Docker | アプリケーションと必要なサービスをまとめて提供し、ホスト側でコンテナランタイムを用意します。 | 未検証 |

`verified-reporting-<attempt>` · Docker アーカイブには単独のレポートサービスのみが含まれます。ARTEX 2.0 全体の導入は未検証です。 [インストールに関する FAQ（英語）](docs/reporting-faq.md#installation-faq)

[artex-install-status-end]: #

[機密ファイルの保護に関する確認](INSTALL.md#privacy-checks) · [未検証の項目](INSTALL.md#outstanding-verification)（英語）

元のプロジェクトのサポート対象と、このフォークでの検証状況は異なります。このフォークの検証状況は、上の CLI と Docker の表でご確認ください。

[依存関係の監査](docs/dependency-remediation.md) · スタンドアロンのレポート機能で既存の Debian データベースを使用している場合は、[新規プロジェクトへの移行](docs/reporting-database-migration.md)が必要です。

[パッケージの保守](docs/package-maintenance.md) · このフォークの CI が GitHub Actions の成果物として提供するのは、スタンドアロンのレポート機能と検証記録のみです。記載のリリースと GHCR イメージは上流プロジェクト `BaaRai/ARTEX` のものです。このフォークの `docker-compose.yml` と `docker-compose.ghcr.yml` では、セキュリティ更新を適用した PostgreSQL イメージをローカルでビルドします。Docker Compose 2.17 以降と BuildKit が必要です。

Node 24 と Docker Compose を用意し、リポジトリのルートで `node reporting/test-install.mjs` を実行します。[レポート機能の新規インストールテスト](docs/reporting-verification.md#fresh-installation-check)では、一時データベースを使用し、再起動後のログインと保存済みレポートを確認します。

[リリース準備状況ダッシュボード](docs/testing-coverage.md)には 15 項目の検証結果が表示されます。外部サービスとの実接続テストと手動テストには追加の検証記録が必要です。

[English](INSTALL.md) · [Bahasa Indonesia](INSTALL.id.md) · [Deutsch](INSTALL.de.md) · [日本語](INSTALL.ja.md) · [Русский](INSTALL.ru.md)

[レッドチームの報告ワークスペース](docs/red-team-workspaces.md) · [単独のレポート機能の Docker インストール](reporting/README.md) · [FAQ とトラブルシューティング](docs/reporting-faq.md)（英語）

[自動チェック](docs/reporting-verification.md#automated-checks) · [テストの範囲と制限](docs/reporting-verification.md#coverage-and-limitations)（英語）

[バージョン 2 の報告プロファイル](docs/assessment-review.md)は、独立した Docker 版の報告エディターで利用できます。プレビューに LLM の API キーは不要です。Infrastructure & OT Example を開き、Joint Debrief で All Evidence と Client Evidence を比較してください。報告書の保存と承認には Managed Docker を使用します。以下はアプリケーション全体のインストール手順です。

管理対象の報告機能では、初回に使い捨てコードで `admin` のパスワードを設定してから、Reviewer と Publisher に別々のアカウントを作成します。以前の外部認証に関連付けられたデータベースは、バックアップを検証し、隔離したコピーで[ローカルアカウントへの移行](docs/local-accounts.md)（英語）を事前に確認してください。

> このドキュメントは [INSTALL.md](INSTALL.md) の日本語訳です。内容に相違がある場合は英語版が公式の参照元となります。

ARTEX 2.0 はセルフホスト型です。サポートされているセットアップは Docker Compose で、ARTEX 2.0 と PostgreSQL をまとめて起動します。探索には LLM API キーが必要ですが、コンソールはキーなしでも起動し、後で UI から追加できます。

| 方法 | 必要なもの | 使用するケース |
| --- | --- | --- |
| ワンクリックスクリプト | Compose v2 付き Docker、または Go 1.26 と Node 22 | スクリプトに Docker またはローカルビルドを選択させたい場合 |
| Docker Compose | Docker Engine 28+ または Docker Desktop、Compose v2、buildx | すべての手順を確認・制御したい場合 |
| ビルド済みバイナリまたはソースビルド | Go 1.26、Node 22、既存の PostgreSQL、root で起動する Linux | Docker を実行できない、または単一バイナリを使いたい場合 |

## 要件

- Compose v2 プラグインおよび buildx プラグイン付きの Docker Engine。Docker Desktop には両方が含まれています。buildx が不足している場合、チェックアウトからのビルドは `failed to parse platform` で停止します。
- Rootless Podman は、その API ソケットが Unix ソケットとして到達可能な場合にコンテナエンジンとして動作します。ランナーはコンテナ内で常に `/var/run/docker.sock` に接続し、Compose はホスト側を `ARTEX_DOCKER_SOCK` からマウントします。`install.sh` と `update.sh` は rootless Podman ソケット（`podman info`）を解決・検証し、`.env` に書き込みます。その他のエンジンパスでは `ARTEX_DOCKER_SOCK` を手動で設定してください。rootless Podman 環境でのタスクネットワーク、cgroup 制限、ポート公開、ワークスペースの所有権はまだ検証されていないため（#799、#742 のフォローアップ）、スクリプトは完全サポートとは主張せず警告を表示します。
- PostgreSQL 16 は Compose ファイルによって起動されます。ローカルバイナリまたはスタンドアロンコンテナには既存のデータベースが必要です。
- 探索用の Anthropic 互換または OpenAI 互換の API キー。`.env` に設定するか、後で **System → LLM** で設定できます。
- ホスト上でポート 8787（コンソール）と 8788（記録用プロキシ）が空いていること。

## オプション 1: ワンクリックスクリプト（推奨）

```bash
git clone https://github.com/slackspac3/ARTEX-2.0.git
cd ARTEX-2.0
./install.sh
```

**1) all-Docker** を選択してください。スクリプトは `.env` を作成し、スタックを起動し、URL を表示します。サポートされている Linux ディストリビューションでは Docker のインストールも行えます。

### 管理画面の初期設定

この手順は ARTEX 2.0 フォーク用です。ほかのバージョンでは手順が異なる場合があります。管理画面の固定ユーザー名は `ARTEX` です。報告用の `admin` とは別のパスワードを使用してください。

1. ローカル接続または信頼できる HTTPS 接続を使います。アクセス管理を有効にしている場合は、まず報告機能の Administrator としてサインインしてください。
2. 権限のある運用担当者が、サーバーの非公開鍵ディレクトリにある `setup.token` から 32 桁の 16 進数を確認します。Docker コンテナ内の既定のパスは `/app/keys/setup.token` です。トークンを第三者に開示しないでください。 トークンの有効期限は1時間です。初期設定が完了する前にサービスを再起動すると、新しいトークンが発行されます。
3. `/setup` を開き、Setup Token にトークンを入力します。New Password と Confirm New Password に同じ新しいパスワードを入力し、Set Password and Sign In を選択します。設定が完了するとトークンは失効し、ファイルが削除されます。

パスワードは Unicode で 15 文字以上、UTF-8 で 72 バイト以下です。制御文字を含むものや空白文字だけのものは使えません。専用のパスワードをパスワードマネージャーに保存してください。

## オプション 2: Docker Compose 手動セットアップ

```bash
git clone https://github.com/slackspac3/ARTEX-2.0.git
cd ARTEX-2.0
[ -f .env ] || cp .env.example .env   # POSTGRES_PASSWORD を必ず変更し、必要に応じて LLM キーを設定してください
# ARTEX_RUNNER_TOKEN も設定してください（空のままだと Compose は起動を拒否します）
# (openssl rand -hex 32)
docker compose build artex artex-runner
docker compose --profile build-only build artex-worker artex-egress-proxy
docker compose up -d
```

最初の `docker compose` コマンドを実行する前に、`.env` 内のサンプルの `POSTGRES_PASSWORD` を安全な独自のパスワードに必ず置き換えてください（Compose は空でないサンプルパスワードでもそのまま受け入れて起動してしまいます）。

`ARTEX_RUNNER_TOKEN` は `.env.example` では意図的に空になっています。これはパネルとランナーの間で共有されるシークレットであるため、各インストールごとに独自の値が必要です。最初の `docker compose` コマンドの前に、`openssl rand -hex 32` の出力を `ARTEX_RUNNER_TOKEN=` の後に貼り付けてください。`cp` や `openssl` がない PowerShell では、同じ 2 つの手順を次のように実行します：

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }   # 既存の .env を保持
$b = New-Object byte[] 32
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
-join ($b | ForEach-Object { $_.ToString('x2') })   # 出力を ARTEX_RUNNER_TOKEN= の後に貼り付け
```

2 つのビルドコマンドは両方とも必須です。`artex-worker` と `artex-egress-proxy` はランナーがタスクごとにインスタンス化するビルド専用サービスであり、通常の `docker compose up -d --build` ではこれらがスキップされます（その結果、最初のタスクは `No such image: artex-egress-proxy:local` で失敗します。#900）。

ローカルで管理画面を開き、[管理画面の初期設定](#管理画面の初期設定)の手順に従います。

スタックを確認します：

```bash
docker compose ps
docker compose port artex 8787
curl -sS http://127.0.0.1:8787/api/health
```

`/api/health` はセッションなしで `{"ok":true}` を返します。`docker compose port` は `127.0.0.1:8787` を表示するはずです。

### Windows および macOS の Docker Desktop

Docker Desktop はエージェント分離のセルフテストを無効化する方式でホストのバインドマウントを提供するため、`artex` コンテナが `self-test failed` で再起動ループに陥ることがあります。名前付きボリュームのファイルを重ねて適用してください：

```bash
# このチェックアウトから実行 — ビルド専用のサンドボックスイメージは明示的なビルドが必要です (#900):
docker compose build artex artex-runner
docker compose --profile build-only build artex-worker artex-egress-proxy
docker compose -f docker-compose.yml -f docker-compose.desktop.yml up -d
```

以降のコマンド（`logs`、`up -d artex`、`down`）でも同じ `-f` のペアを使用してください。Windows では、`./install.sh`（Git Bash）が `.env` に `COMPOSE_FILE` を設定してオーバーレイを自動適用し、以降の `docker compose` コマンドおよび `./update.sh` がそれを読み込みます。`./keys` にバインドマウントデプロイメントのキーがすでにある場合、`COMPOSE_FILE` は未設定のままになります。以下の README セクションの説明に従ってボリュームをシードしてから設定してください。WSL2 内の Docker Engine でリポジトリが `/mnt/c` の下にある場合も同じ問題が発生します。オーバーレイを使用するか、チェックアウトを WSL2 のネイティブファイルシステムに移動してください。既存の `keys` および `data` ディレクトリの移行については、README の [Docker Desktop on Windows and macOS](README.md#docker-desktop-on-windows-and-macos) セクションを参照してください。

### 別のマシンからのアクセス

コンソールはデフォルトで `127.0.0.1` にバインドされます。WSL で ARTEX 2.0 を実行しているときに Windows からアクセスする場合や、リモートサーバー・別のホストからアクセスする場合は、ループバックバインドを維持したまま SSH トンネルを使用してください：

```bash
ssh -L 8787:127.0.0.1:8787 user@server
```

その後、手元のマシンで <http://localhost:8787> を開きます。または明示的に公開することもできます：

```bash
# .env
ARTEX_BIND_ADDR=0.0.0.0
```

```bash
docker compose up -d artex
```

公開する場合は必ずファイアウォールまたはリバースプロキシの背後に配置してください。セットアップトークンが保護するのは初回セットアップの登録のみであり、それ以降のコンソールを保護するものではありません。

## その他のインストール方法

- 上流プロジェクトのビルド済みバイナリとリリースアーカイブについては、[Installation](README.md#installation) のオプション 3 および 5 を参照してください。
- ソースからのバイナリビルド：同セクションのオプション 4 を参照してください。
- 上流プロジェクトの GHCR イメージ（`0.7.1` 以降）については、[Compose stack from the prebuilt image](README.md#compose-stack-from-the-prebuilt-image) を参照してください。
- Kubernetes：[`deploy/helm/artex`](deploy/helm/artex/README.md) の Helm チャートは、パネル、PostgreSQL、および Kubernetes バックエンドを使用するサンドボックスランナーを実行します。各タスクは独自の Pod で実行され、コンテナランタイムソケットはマウントされません。Kubernetes 1.31 以降、NetworkPolicy を強制できる CNI、および `0.7.2` 以降のイメージが必要です。

## トラブルシューティング

### `required variable ARTEX_RUNNER_TOKEN is missing a value`

`.env` が存在しないか、`ARTEX_RUNNER_TOKEN=` 行が空であるため、Compose はビルドや起動の前に停止します。`.env.example` にはトークンが含まれておらず、トークンを生成するのは `install.sh` と `update.sh` のみです。チェックアウトディレクトリから Compose を実行し、`.env` がない場合は作成して、[オプション 2](#オプション-2-docker-compose-手動セットアップ)（Windows 向けの PowerShell コマンドも記載）の手順でトークンを設定してください。出力された値そのものを貼り付けてください。Compose は `.env` 内のコマンドを実行しないため、`ARTEX_RUNNER_TOKEN=$(openssl rand -hex 32)` のような行は起動時に拒否されます。

`.env` にトークンが設定されているにもかかわらずこのメッセージが表示される場合は、シェル側に空の `ARTEX_RUNNER_TOKEN` が設定されており、Compose が `.env` より先にシェル環境変数を読み込んでいます。`unset ARTEX_RUNNER_TOKEN`、または PowerShell では `Remove-Item Env:ARTEX_RUNNER_TOKEN` で削除してください。

### `http://localhost:8787` が応答しない

1. `docker compose ps` で `postgres` と `artex` が再起動中ではなく running になっていることを確認してください。
2. `docker compose port artex 8787` でポートマッピングが表示されることを確認してください。何も表示されない場合は、誤った Compose ファイルを起動したか、オーバーライドによってポートが削除されています。
3. Docker ホスト上で `curl -sS http://127.0.0.1:8787/api/health` を実行してください。`{"ok":true}` が返る場合、ARTEX 2.0 は起動しており、問題はネットワークまたはブラウザにあります。
4. 起動ログを確認してください：`docker compose logs --tail=120 artex`。セットアップトークンは共有しないでください。
5. ブラウザが Docker ホスト上にない場合は、[別のマシンからのアクセス](#別のマシンからのアクセス) を参照してください。

### `artex` コンテナが再起動ループに陥る

ログで `self-test failed` または `crash` を確認してください。Docker Desktop、または WSL2 内の Docker Engine で `/mnt/c` を使用している場合は、[Desktop オーバーレイ](#windows-および-macos-の-docker-desktop) を使用してください。ネイティブ Linux では、`./data`、`./keys`、`./skills` が Windows や 9p マウントではなく、POSIX 所有権を強制するファイルシステム上にあることを確認してください。

### SELinux が `./data`、`./keys`、`./skills` へのアクセスを拒否する

SELinux が enforcing の Fedora、RHEL、Rocky、または Alma では、バインドマウントにラベルが必要です。オプトインのオーバーレイを重ねると、ARTEX 2.0 コンテナのみがキーを読み取れるように `./data` と `./keys` にプライベートラベル `:Z` が、サンドボックスワーカーも読み取る `./skills` に共有ラベル `:z` が適用されます：

```bash
docker compose -f docker-compose.yml -f docker-compose.selinux.yml up -d
```

`./data` や `./keys` には `:z` を付けないでください。共有ラベルを付けると、ホスト上の他のコンテナが暗号化キーを読み取れるようになります。同じ理由から、`./skills` にはシークレットを置かないでください。共有ラベルにより、ファイル権限が許す範囲で他のコンテナのプロセスが `./skills` に書き込むことも可能になります。

それでも `./skills` 内のファイルがサンドボックスワーカーから読み取れないラベルを持つことがあります。パネル内で作成したスキル（新規スキルやその中の新規ファイル）にはパネルコンテナのプライベートラベルが付与されることがあり、ホスト上で `./skills` に移動したファイルは以前のラベルを保持します（`mv` と `cp -a` はラベルを保持し、既存ファイルへの上書きコピーも同様です。そこで新規作成または新規コピーされたファイルのみが共有ラベルを得ます）。コンテナの再起動では確実に修正されません。Podman は一度リラベルしたボリュームの再リラベルをスキップするためです。ホスト上でツリーをリラベルし（`-H` は `./skills` がシンボリックリンクの場合に追跡します）、ファイルが `container_file_t:s0` になっていることを確認してください：

```bash
sudo chcon -R -H -t container_file_t -l s0 ./skills
ls -RZ ./skills/
```

### `docker buildx version` が失敗する

buildx プラグインをインストールしてください：

- Debian/Ubuntu: `sudo apt-get install docker-buildx-plugin`
- Fedora: `sudo dnf install docker-buildx-plugin`
- Colima 使用の macOS: `brew install docker-buildx`

### ローカルビルドが `agent isolation self-test failed` で停止する

Docker 外で起動されたバイナリ（`./install.sh` オプション 2、`./start.sh`、`./artex`）は、エージェントプロセスを非特権エグゼキューター（uid 10001）として実行します。その分離が検証できない場合、起動はフェイルクローズ（fail-closed）になります：

- `the server is not root` または `the privilege drop is off`：`sudo ./start.sh` のように root として ARTEX 2.0 を起動してください。
- `the probe did not run through the Bash shim: exit status 126 ... Permission denied`：キーディレクトリが `artex` バイナリのあるディレクトリになっており、サーバーがそれを 0700 にするため、エグゼキューターがバイナリを実行できません。このチェックアウトからのビルドは、デフォルトでバイナリの隣の `keys/` を使用します。古いビルドの場合は、既存の `jwt.key` と `secret.key` を `keys/` に移動した後（`secret.key` がないと保存されたシークレットを復号できません）、バイナリのディレクトリを一度 `chmod 755` して、`ARTEX_JWT_KEY_DIR="$PWD/keys"` を指定して起動してください。

### `fork/exec /usr/bin/bash: no such file or directory`

エージェントの Bash ツールはコマンドを実行する前に `bash` を起動するため、コマンドはまったく実行されていません。これはコマンドエラーではなくホストまたはイメージの問題です。コンテナ内またはホスト上で確認してください：

```bash
ls -l /usr/bin/bash /bin/bash /bin/sh
file /usr/bin/bash
ldd /usr/bin/bash
```

bash がない場合はインストールしてください（Debian/Ubuntu では `apt-get install -y bash`、Alpine では `apk add bash`）。`/bin/bash` のみが存在する場合は、root で `ln -s /bin/bash /usr/bin/bash` を実行して期待されるパスを作成するか、bash を含む公式 Docker イメージを使用してください。修正後に ARTEX 2.0 を再起動してください。

### 右上に `dev` と表示される

`dev` は別のブランチではなく、ビルドにバージョンスタンプが含まれていないことを意味します。現在の main で `install.sh` または `update.sh` を通じてビルドされたチェックアウトは、`git describe` から `ARTEX_VERSION` を、`git rev-parse HEAD` から `ARTEX_REVISION` をスタンプします。古いローカルビルドを特定するには、ビルド元のチェックアウトで `git describe --tags --always --dirty` または `git rev-parse HEAD` を実行してください。チェックアウトが削除されている場合、残る識別子はイメージ ID とビルド日時のみです。

### ポート 8787 または 8788 がすでに割り当てられている

ポートを使用しているプロセスを停止するか（`ss -ltnp | grep 8787`）、`docker-compose.yml` のホスト側マッピングを変更してください。コンテナ側は 8787 のままにしてください。

### セットアップトークンを紛失した

非公開鍵ディレクトリ、`ARTEX_JWT_KEY_DIR`、ボリュームの割り当て、ファイルのアクセス権を確認してください。初期設定が完了していなければ、サービスの再起動で新しい `setup.token` が作成され、以前の値は失効します。設定済みのパスワードは変わりません。アクセスできない場合は運用担当者に連絡してください。鍵ファイルやボリュームを削除しないでください。

### GHCR イメージをプルできない

上流のイメージ `ghcr.io/baarai/artex:0.7.2` は GHCR の認証情報なしでプルできます。`denied` エラーは、タグのスペルミスか、初回公開より前のタグであることを意味します。`ARTEX_IMAGE_TAG` を公開済みタグ（`0.7.2` または `latest`）に設定するか、[オプション 2](#オプション-2-docker-compose-手動セットアップ) のチェックアウトビルドを使用してください。

## アップデートとバックアップ

チェックアウトビルドは `./update.sh` で更新するか、`git pull` の後に [オプション 2](#オプション-2-docker-compose-手動セットアップ) の 2 つの `docker compose … build` コマンドでイメージを再ビルドして（`--profile build-only` のコマンドはタスクごとのサンドボックスイメージも再ビルドします）、`docker compose up -d` を実行してください。PostgreSQL、`./data`、`./keys` をバックアップしてください：[Backups](README.md#backups) を参照してください。`keys/secret.key` のないデータベースダンプでは、暗号化されたシークレットを復元できません。

## ヘルプを得る

OS、Docker セットアップ、インストール方法、`docker compose ps`、正確なエラーメッセージ、直近 120 行のログを添えてインストール Issue を作成してください。先にセットアップトークン、パスワード、API キー、ターゲットデータを削除してください。Issue フォームでこれらの項目が求められます。
