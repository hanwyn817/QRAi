# QRAi

面向药品生产企业质量管理人员的风险评估报告生成工具，支持多用户、多模板、报告版本管理，并输出 Markdown / Word。

## 1 架构设计

- **API 端**：Node + Hono（单进程）。采用**分层架构（Layered Architecture）**，业务逻辑封装于 `Services` 层，API 路由按领域拆分。
- **前端页面**：Vite + React。构建后由同一 Node 服务进行托管（Mono-server）。具有高度组件化的项目视图。
- **数据库**：SQLite（本地文件 `better-sqlite3`）。
- **文件存储**：本地文件（开发） / 阿里云 OSS（生产）。

## 2 先决条件

- Node.js 20+（本地运行）
- Docker + Docker Compose（部署到 VPS）

## 3 本地运行

### 3.1 安装依赖

前端和后端分别管理依赖：

```bash
npm install
npm --prefix web install
```

### 3.2 配置环境变量

复制示例文件并编辑：

```bash
cp .env.example .env
```

**本地开发推荐配置**：

```bash
APP_ENV=local
STORAGE_MODE=local
# 【注意】本地开发必须配置允许前端开发服务器(5173)和后端单体服务(8787)跨域携带凭证，否则会导致无法保持登录状态
APP_ORIGIN=http://localhost:5173,http://localhost:8787
ADMIN_BOOTSTRAP_KEY=本地管理员初始化密钥
REPORT_TIMEZONE=Asia/Shanghai
DB_PATH=./data/qrai.sqlite
LOCAL_STORAGE_PATH=./data/files
```

说明：
- `STORAGE_MODE=local` 会把上传文件存到 `LOCAL_STORAGE_PATH`，不会上传到 OSS。
- `data/` 目录已被 `.gitignore` 忽略，不会提交到代码仓库中。

### 3.3 初始化数据库

```bash
npm run migrate
```

如果你以前跑过旧版本，大概率会报数据库字段缺失。最简单的解决办法是直接删除旧数据库文件，再重新初始化：

```bash
rm -f ./data/qrai.sqlite
npm run migrate
```

### 3.4 构建前端

如果你修改了前端 `web/` 的代码，或者首次运行不想启动双端开发服务器，可以先 Build：

```bash
npm --prefix web run build
```

### 3.5 启动服务

启动单体后端（兼顾 API 和已 Build 的静态资源兜底）：

```bash
npm run dev
```

打开 `http://localhost:8787` 即可访问完整项目（如果你也开了 Vite 开发服务器，可以直接访问 `http://localhost:5173` 进行前端调试）。

## 4 生产部署（GitHub Actions + DPanel）

完整配置见 [DPanel 操作指南](deploy/DPanel.md) 和 [Compose 文件](deploy/compose.yaml)。

1. 推送到 `main` 或在该分支手动运行 `Publish qrai to GHCR`。工作流构建并测试 Linux amd64 镜像，发布 `ghcr.io/hanwyn817/qrai:latest` 和对应提交标签，不连接服务器。
2. 在 DPanel 导入 `deploy/compose.yaml`，填写站点来源和阿里云 OSS 配置。首次创建管理员时设置 `ADMIN_BOOTSTRAP_KEY`。
3. 容器以 node 用户启动，先执行未应用的 SQLite 迁移，再监听 `0.0.0.0:8787`。数据库为 `/data/qrai.sqlite`。升级前备份原卷并确认写权限。

根目录 `docker-compose.yml` 保留给原有的独立 Compose 用法，读取本地 `.env` 并映射主机端口。使用该文件时请确保 `DB_PATH=/data/qrai.sqlite`，本地文件模式还需设置 `LOCAL_STORAGE_PATH=/data/files`。已有实例请先核对原数据位置，避免切换到空库。

## 5 目录结构与架构边界

本项目为单一仓库多包结构（Mono-repo style）：
- `src/`：后端服务（Hono）
  - `src/api/routes`：分离的业务领域 API 路由（如 auth, project, report）。
  - `src/api/services`：核心后端抽象服务层（AI 处理队列，鉴权策略等）。
- `web/`：前端应用（Vite + React）
  - `web/src/components`：解耦的前端 UI 组件和业务面板组件。
  - `web/src/pages`：各应用路由主页面。
- `migrations/`：SQLite 初始化脚本字典。
- `resources/`：默认模板存放。

## 6 管理员账号初始化

首次注册时，只要在注册界面填入与运行环境中配置的 `ADMIN_BOOTSTRAP_KEY` 相同的字符串，账号即可自动提升管理员权限。后续正常用户注册无需此项。

## 7 模板规则

- 模板采用 Markdown 格式。
- 用户可在网页端直接修改模板（编辑草稿），编辑结果**不回写模板库**，仅对保存的本次项目评估生效，保障安全性。
- 每次生成评估报告，系统会生成一份冻结的基于当前评估的“模板快照”。

## 8 扩展点（未来架构）

- 本地知识库 / RAG 检索：可接入自定义的向量库。
- 联网检索：在 `src/api/search.ts` 中可桥接多种 SearchProvider。
