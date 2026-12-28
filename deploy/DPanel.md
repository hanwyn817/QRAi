# QRAi 的 DPanel 操作指南

镜像地址为 `ghcr.io/hanwyn817/qrai:latest`。先确认 GitHub Actions 已成功发布该标签。若任务已存在，直接看「更新原任务」。

推送到 `main`，或在 [GitHub Actions](https://github.com/hanwyn817/QRAi/actions/workflows/deploy.yml) 选择 `main` 手动运行。工作流只发布 Linux amd64 镜像。成功后保存运行摘要里的完整提交标签和镜像摘要，用于核对版本和回退。

## 首次创建

打开「Compose → 任务列表 → 创建任务」。确认任务标识及容器名未被占用，服务器上已有外部网络 `dpanel-local`。

| 截图中的字段 | 本项目填法 |
|---|---|
| 任务标识 | `qrai`，后续更新沿用 |
| 任务名称 | qrai（可选） |
| 任务类型 | 选「本地任务」 |
| 左侧「环境变量」 | 按下表逐项添加，或在「代码模式」逐行填写 KEY=值 |
| 右侧「YAML 文件」 | 粘贴下面完整内容，也可点「导入本地 YAML 文件」选择同目录的 compose.yaml |
| 「覆盖 YAML 文件」 | 首次留空 |

| 左侧变量 | 必填性和用途 |
|---|---|
| `APP_ORIGIN` | 必填。实际站点来源，含 https://，不带路径或末尾斜杠。多个来源用英文逗号分隔 |
| `OSS_REGION` | 必填。存储桶所在地域，如 `oss-cn-hangzhou` |
| `OSS_BUCKET` | 必填。存放上传文件的存储桶名称 |
| `OSS_ACCESS_KEY_ID` | 必填。具备该桶所需权限的访问密钥 ID |
| `OSS_ACCESS_KEY_SECRET` | 必填。对应的访问密钥 Secret |
| `OSS_ENDPOINT` | 可选。使用自定义接入点时填写，默认由 SDK 根据地域选择 |
| `ADMIN_BOOTSTRAP_KEY` | 首次注册管理员时需要。设置随机密钥，在注册页输入同一值。完成后清空并重新部署，避免继续通过该密钥注册管理员 |

SQLite 位于 `qrai-data` 卷的 `/data/qrai.sqlite`，上传文件使用 OSS。每次启动自动执行尚未应用的迁移。已有数据时先备份，核对旧容器实际数据库位置、卷名和挂载。不同 Compose 项目可能给卷加不同前缀。复用已有卷时可以在顶层 `volumes` 的 `qrai-data` 下设置 `external: true` 和实际的 `name`。确认容器内 node 用户（UID 1000）可写数据库文件及目录。不要让两个实例同时迁移同一数据库。

只复制代码块内部。不要把环境变量的实际密码写进 YAML 或上传到 GitHub。

```yaml
services:
  qrai:
    image: "ghcr.io/hanwyn817/qrai:latest"
    container_name: "qrai"
    platform: linux/amd64
    restart: unless-stopped
    environment:
      APP_ENV: production
      STORAGE_MODE: oss
      DB_PATH: /data/qrai.sqlite
      REPORT_TIMEZONE: Asia/Shanghai
      OSS_ENDPOINT: "${OSS_ENDPOINT:-}"
      APP_ORIGIN: "${APP_ORIGIN:?Set APP_ORIGIN in DPanel}"
      ADMIN_BOOTSTRAP_KEY: "${ADMIN_BOOTSTRAP_KEY:-}"
      OSS_REGION: "${OSS_REGION:?Set OSS_REGION in DPanel}"
      OSS_BUCKET: "${OSS_BUCKET:?Set OSS_BUCKET in DPanel}"
      OSS_ACCESS_KEY_ID: "${OSS_ACCESS_KEY_ID:?Set OSS_ACCESS_KEY_ID in DPanel}"
      OSS_ACCESS_KEY_SECRET: "${OSS_ACCESS_KEY_SECRET:?Set OSS_ACCESS_KEY_SECRET in DPanel}"
    volumes:
      - qrai-data:/data
    expose:
      - "8787"
    networks:
      default: {}
      dpanel-local:
        aliases: [qrai.pod.dpanel.local]
    logging:
      driver: json-file
      options:
        max-size: "10m"
        max-file: "3"

volumes:
  qrai-data: {}

networks:
  dpanel-local:
    external: true
```

1. 只想保存草稿点「仅保存」。确认必填项、镜像和挂载无误后点「确定」。若任务显示等待部署，回任务列表执行部署。有拉取方式选项时优先选「使用面板拉取镜像」。
2. 查看任务状态和容器日志。容器 `qrai` 使用内部端口 `8787`，不需要额外开放主机公网端口。
## 域名转发

已有可用规则时直接跳到验证。首次配置先在 Cloudflare 核对域名解析和回源方式，再打开 DPanel「容器管理 → 域名转发 → 添加域名转发」。编辑已有规则时保留原证书、别名和特殊入口端口。

1. 描述填 `qrai`，主域名只填实际域名。没有别名就留空。
2. 若面板接收 HTTPS，勾选「启用 Https」并选择覆盖该域名的证书。若上游通过 HTTP 连接面板，此 HTTP 规则不勾选，证书留空。不确定时先核对回源协议。
3. 常规访问时，上方「自定义端口」不勾选，旁边的「端口」留空或保持默认。
4. 转发类型选「反向代理」，目标协议选 `http`，点「选择容器」选 `qrai`，在下方「目标端口」填 `8787`。
5. 「禁用当前规则」保持关闭，其他选项保持原值。核对目标为 `http://qrai:8787`，点右下角「确定」。如遇 502，先查容器日志、目标协议、目标端口及双方是否都在 `dpanel-local`。

## 验证

将运行镜像的 `org.opencontainers.image.revision` 标签与 Actions 提交号比对。访问站点的 `/api/health` 应返回 `{"ok":true}`，再确认首页、登录和文件上传下载正常。在「模板管理」展开「默认模板（中英双语）」，确认含有 4.4 风险控制 Risk Control。只下载镜像不会改变线上页面。

## 更新原任务

1. 到「Compose → 任务列表」打开原任务，备份 YAML 和重要数据，记录当前精确版本。原任务若为挂载目录，修改它实际使用的来源文件。
2. 先对照线上 YAML、覆盖文件和本地模板，保留原值。用 latest 且其他设置没变时直接拉取最新镜像并重新部署。固定标签或摘要需将目标服务的 image 换成本次完整地址。保留原变量、卷和网络，切勿新建同名任务。
3. 核对容器状态、日志和页面变化。只点重启不会切换镜像。若私有镜像拉取失败，检查「镜像管理 → 仓库管理」中的 ghcr.io 权限，再去「镜像列表 → 拉取镜像」粘贴完整标签。

## 回退

恢复原配置及上一个可用的精确镜像标签后重新部署。latest 会变化，不能充当旧版本备份。不要删除数据卷，涉及数据库迁移时先核对数据兼容性。
