[English](README.md) | 简体中文

# GeoAdwise MCP Server（`@geoadwise/mcp-server`）

> 官网：https://www.geoadwise.com ｜ API Key 管理：https://www.geoadwise.com/app/api-keys ｜ Glama 官方收录：https://glama.ai/mcp/servers/geoadwise/geoadwise-mcp-server

面向 **Claude（Claude Code / Claude Desktop）**、**OpenAI Codex**、**腾讯 WorkBuddy** 与 **Cursor** 的官方标准 MCP Server（基于 `@modelcontextprotocol/sdk`），把 GeoAdwise 的“只读证据监测 + 人工审批提案 + GEO 内容改写”安全接入日常桌面办公与开发工作流：

- **6 个只读证据工具（0 扣费）**：查询项目、真实采集样本、来源 URL、规则诊断、已有报告（含内容分析与抖音×豆包短视频报告）和任务状态——不启动采集、不调用模型、不扣额度。
- **1 个审批提案工具（`propose_agent_action`）**：仅创建待用户站内确认的补采样或改写草稿提案，MCP 永不暴露 `approve` 或 `execute` 工具。
- **1 个内容优化工具（`geo_optimize`）**：需独立 `geo-skill` 权限，生成改写对照、Schema.org JSON-LD 与引用建议（模型评估分不代表真实引用测量；失败任务自动退还额度）。

---

## 一、主流桌面端与命令行接入（Claude / Codex / WorkBuddy / Cursor）

需要 Node.js 18+。先克隆仓库并安装依赖：

```bash
git clone https://github.com/geoadwise/geoadwise-mcp-server.git
cd geoadwise-mcp-server
npm ci
```

先到 [GeoAdwise API Key 页面](https://www.geoadwise.com/app/api-keys) 按最小权限原则创建密钥：
- 仅查报告与监测证据：勾 `geo:read`
- 允许提待审批建议：额外勾 `geo:actions:propose`
- 允许调用内容改写与 JSON-LD 生成：勾 `geo-skill`

### 1. Claude Code（命令行一键添加）

```bash
claude mcp add geoadwise \
  -e GEO_API_BASE=https://api.geoadwise.com/api/v1 \
  -e GEO_API_KEY=<你的_GEO_API_KEY> \
  -- node /绝对路径/geoadwise-mcp-server/mcp-server.js
```

### 2. OpenAI Codex CLI（`~/.codex/config.toml`）

```toml
[mcp_servers.geoadwise]
command = "node"
args = ["/绝对路径/geoadwise-mcp-server/mcp-server.js"]

[mcp_servers.geoadwise.env]
GEO_API_BASE = "https://api.geoadwise.com/api/v1"
GEO_API_KEY = "<你的_GEO_API_KEY>"
```

### 3. 腾讯 WorkBuddy（桌面智能体可视化配置）

1. 打开 WorkBuddy 客户端 → 左侧导航进入 **「专家 · 技能 · 连接器」** → 点击右上角 **「自定义连接器」**。
2. 传输类型选择 **stdio**，配置启动命令为 `node`，参数为 `["/绝对路径/geoadwise-mcp-server/mcp-server.js"]`。
3. 填入环境变量：`GEO_API_BASE=https://api.geoadwise.com/api/v1`、`GEO_API_KEY=<你的_GEO_API_KEY>`。
4. 在连接器列表中点击 **「启用 / 信任」** 后，即可在 WorkBuddy 对话中直接让它拉取 GEO 监测批次、做规则诊断或给文档做 GEO 改写。

### 4. Claude Desktop / Cursor

写入 `claude_desktop_config.json` 或 `.cursor/mcp.json`：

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

> 安全约束：远程 `GEO_API_BASE` 强制要求 HTTPS（仅本机开发允许 `http://127.0.0.1:3000/api/v1`），所有请求禁用重定向（`redirect: 'error'`），严禁将密钥提交到 Git。

---

## 二、配合豆包、通义千问日常内容与商品优化（零安装用法）

如果团队平时直接用 **豆包** 或 **通义千问** 写文章初稿、做竞品对比或测商品推荐，无需搭建复杂工作流：
- **查证据与复盘**：在 WorkBuddy / Claude / Codex 里用 `geo:read` 密钥直接拉取 GeoAdwise 已保存的批次与诊断，对照你在豆包/千问里观察到的真实问答变化；
- **改稿与商品体检**：将豆包/千问产出的初稿、官网页面或商品标题/属性直接贴进 https://www.geoadwise.com 官网（或命令行 `node scripts/geo-optimize.js -f draft.md`），输出结构化改写与 Schema.org JSON-LD；抖音口播稿可直接走 `/geo-doubao` 诊断入口。

---

## 三、权限与工具对照表

| 工具（MCP / OpenAPI） | 细分权限 | 参数与含义 |
| --- | --- | --- |
| `list_geo_projects` | `geo:projects:read` | `page`、`pageSize`，只读查询个人及机构品牌项目 |
| `get_brand_run` | `geo:runs:read` | `runId`、`sampleOffset`、`sampleLimit`，读取真实采集样本与错误分类 |
| `get_geo_report` | `geo:reports:read` | `reportId`、`kind=analysis\|doubao`，读取已有报告（未付款视频仅返回预览） |
| `get_task_status` | `geo:tasks:read` / `geo:actions:read` | 读取持久任务或审批动作状态；不恢复队列或执行动作 |
| `diagnose_brand_run` | `geo:runs:read` | `runId`，返回规则与证据诊断、限制与建议，不调用模型、不扣费 |
| `get_agent_action` | `geo:actions:read` | `actionId`，只读查询待审批动作或结果，不返回审批 hash |
| `propose_agent_action`（非只读） | `geo:actions:propose` | `type=RESAMPLE`（配 `runId`）或 `type=CREATE_DRAFT`（配 `analysisId`），仅创建待审批提案 |
| `geo_optimize`（非只读） | `geo-skill` | `content`（≥50字符）、`title`、`targetPlatform`、`optimizationLevel`，生成改写与 JSON-LD |

---

## 四、其他兼容方式（OpenAPI 3.1 与本地 CLI）

- **OpenAPI 3.1 配置**：仓库附带 [integrations/geoadwise-openapi-dify-coze.yaml](integrations/geoadwise-openapi-dify-coze.yaml)（使用 `X-API-Key` 请求头），供需要接入 n8n、飞书多维表格或 Dify / Coze 的团队按需导入。
- **离线验证与 CLI 脚本**：

```powershell
# 运行 13 项离线 MCP 安全与 SDK 握手测试
npm test

# 命令行直接优化本地 Markdown / 文本文件
$env:GEO_API_KEY = "<你的_geo-skill_密钥>"
node scripts/geo-optimize.js -f article.md -t "文章标题" -l standard
```
