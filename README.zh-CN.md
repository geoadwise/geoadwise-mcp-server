[English](README.md) | 简体中文

# GeoAdwise MCP Server 与主流 AI 工作流接入指南

> 包名：`@geoadwise/mcp-server`（标准 MCP Server 与 Dify / Coze / 飞书工作流官方接入包）  
> 官网：[https://www.geoadwise.com](https://www.geoadwise.com) ｜ API Key 管理：[https://www.geoadwise.com/app/api-keys](https://www.geoadwise.com/app/api-keys)

本目录提供一套基于标准 `@modelcontextprotocol/sdk` 的 **Node.js stdio MCP 服务**，以及面向国内高频自动化平台的 **OpenAPI 3.1 配置文件**（可直接导入 **Dify、Coze 扣子、n8n、飞书多维表格**）：

- **6 个只读证据工具**：查询项目、真实采集样本、规则诊断、已有报告、持久任务与审批动作——不启动采集、不调用付费模型、不扣额度。
- **1 个审批提案工具（`propose_agent_action`）**：仅创建待用户站内确认的补采样或优化草稿提案，不自动执行或扣费。
- **1 个内容优化工具（`geo_optimize`）**：显式标记为非只读，需独立 `geo-skill` 权限；输出改写建议、Schema.org JSON-LD 与引用建议（模型评估分不代表真实引用测量，费用与额度以账户实际三池套餐为准）。

---

## 一、在主流 MCP 客户端接入（Claude Code / Cursor / Claude Desktop / Codex）

需要 Node.js 18+。先在本目录安装依赖：

```powershell
npm ci
```

先到 [GeoAdwise API Key 页面](https://www.geoadwise.com/app/api-keys) 创建密钥：
- 仅查报告与真机监测证据：勾选 `geo:read`
- 允许创建待确认提案：额外勾选 `geo:actions:propose`
- 允许调用内容优化改写：勾选 `geo-skill`

### 1. Claude Code（命令行一键添加）

```bash
claude mcp add geoadwise \
  -e GEO_API_BASE=https://api.geoadwise.com/api/v1 \
  -e GEO_API_KEY=<你的_GEO_API_KEY> \
  -- node /绝对路径/geoadwise-mcp-server/mcp-server.js
```

### 2. Cursor / Claude Desktop（`mcp.json` / `claude_desktop_config.json`）

```json
{
  "mcpServers": {
    "geoadwise": {
      "command": "node",
      "args": ["/绝对路径/geoadwise-mcp-server/mcp-server.js"],
      "env": {
        "GEO_API_BASE": "https://api.geoadwise.com/api/v1",
        "GEO_API_KEY": "<你的_GEO_API_KEY>"
      }
    }
  }
}
```

### 3. OpenAI Codex CLI（`~/.codex/config.toml`）

```toml
[mcp_servers.geoadwise]
command = "node"
args = ["/绝对路径/geoadwise-mcp-server/mcp-server.js"]

[mcp_servers.geoadwise.env]
GEO_API_BASE = "https://api.geoadwise.com/api/v1"
GEO_API_KEY = "<你的_GEO_API_KEY>"
```

> 安全约束：远程 `GEO_API_BASE` 必须使用 HTTPS（仅本机开发允许 `http://127.0.0.1:3000/api/v1`）；严禁将 `GEO_API_KEY` 提交到 Git 或粘贴至公开聊天记录。

---

## 二、在 Dify / Coze（扣子）/ 飞书多维表格接入（国内营销与内容团队首选）

对于日常使用可视化 AI 工作流批量生产文章、检查落地页或同步周报的运营团队，无需部署本地 stdio MCP，直接导入标准 OpenAPI Schema 即可：

- **配置文件**：[integrations/geoadwise-openapi-dify-coze.yaml](integrations/geoadwise-openapi-dify-coze.yaml)

### 1. Dify 自定义工具导入（2 分钟完成）
1. 登录 Dify → 顶部导航 **工具（Tools）** → **自定义（Custom）** → **创建自定义工具**。
2. 将 `integrations/geoadwise-openapi-dify-coze.yaml` 全文粘贴进 Schema 框。
3. 鉴权方式选择 **API Key** → 认证类型选择 **Custom（自定义）** → Header 名称填写 `X-API-Key`，填入你的 GeoAdwise API Key。
4. 保存后即可在 Dify Workflow / Agent 中直接拖拽调用 `listGeoProjects`、`diagnoseBrandRun`、`optimizeGeoContent` 等节点。

### 2. Coze（扣子）插件导入
1. 进入 Coze 工作空间 → **插件** → **创建插件** → 选择 **通过 JSON/YAML 导入（OpenAPI）**。
2. 上传或粘贴 `integrations/geoadwise-openapi-dify-coze.yaml`。
3. 授权方式配置为 **Service / API Key in Header**，Header 键名填 `X-API-Key`。
4. 典型场景：搭建「每日竞品与品牌 AI 可见性诊断 Bot」或「公众号/官网发文前 GEO 自动改写工作流」。

### 3. 飞书多维表格 / n8n Webhook 接入
- 在飞书多维表格自动化或 n8n HTTP Request 节点中：
  - 请求地址：`POST https://api.geoadwise.com/api/v1/geo-skill/optimize`（或任意 `GET /api/v1/mcp/geo/*` 只读端点）
  - 请求头：`X-API-Key: <你的_GEO_API_KEY>`、`Content-Type: application/json`
  - 请求体：`{"title":"{{标题字段}}","content":"{{正文字段}}","optimizationLevel":"standard"}`

---

## 三、权限与工具对照表

| 工具（MCP / OpenAPI operationId） | 细分权限 | 参数与含义 |
| --- | --- | --- |
| `list_geo_projects` / `listGeoProjects` | `geo:projects:read` | `page`、`pageSize`，只读查询个人及机构品牌项目 |
| `get_brand_run` / `getBrandRun` | `geo:runs:read` | `runId`、`sampleOffset`、`sampleLimit`，读取真实采集样本与错误分类 |
| `get_geo_report` / `getGeoReport` | `geo:reports:read` | `reportId`、`kind=analysis\|doubao`，读取已有报告（未付款视频仅返回预览） |
| `get_task_status` / `getTaskStatus` | `geo:tasks:read` / `geo:actions:read` | 读取持久任务或审批动作状态；不恢复队列或执行动作 |
| `diagnose_brand_run` / `diagnoseBrandRun` | `geo:runs:read` | `runId`，返回规则与证据诊断、限制与建议，不调用模型、不扣费 |
| `get_agent_action` / `getAgentAction` | `geo:actions:read` | `actionId`，只读查询待审批动作或结果，不返回审批 hash |
| `propose_agent_action` / `proposeAgentAction`（非只读） | `geo:actions:propose` | `type=RESAMPLE`（配 `runId`）或 `type=CREATE_DRAFT`（配 `analysisId`），仅创建待审批提案 |
| `geo_optimize` / `optimizeGeoContent`（非只读） | `geo-skill` | `content`（≥50字符）、`title`、`targetPlatform`、`optimizationLevel`，生成改写与 JSON-LD |

> `geo:read` 汇总全部 6 项只读权限，不能创建提案、调用付费优化或执行动作。用户必须登录 `https://www.geoadwise.com/app/agent/actions/:actionId` 核对范围与额度后手动确认审批提案。

---

## 四、命令行脚本与本地验证

```powershell
# 运行 MCP 自动化测试套件（不连接真实模型或生产库）
npm test

# 依赖安全审计
npm audit --omit=dev

# 通过 CLI 直接优化本地文本文件
$env:GEO_API_KEY = "<你的_geo-skill_密钥>"
node scripts/geo-optimize.js -f article.txt -t "文章标题" -l standard
```
