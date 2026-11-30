# GeoAdwise MCP Server (`@geoadwise/mcp-server`)

English | [简体中文](README.zh-CN.md)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933.svg)](https://nodejs.org/)
[![MCP](https://img.shields.io/badge/MCP-Stdio%20Server-black.svg)](https://modelcontextprotocol.io/)
[![Website](https://img.shields.io/badge/GeoAdwise-www.geoadwise.com-2563eb.svg)](https://www.geoadwise.com/products/geo)
[![GeoAdwise MCP Server MCP server – quality and maintenance score on Glama](https://glama.ai/mcp/servers/geoadwise/geoadwise-mcp-server/badges/score.svg)](https://glama.ai/mcp/servers/geoadwise/geoadwise-mcp-server)

<a href="https://glama.ai/mcp/servers/geoadwise/geoadwise-mcp-server">
  <img width="380" height="200" src="https://glama.ai/mcp/servers/geoadwise/geoadwise-mcp-server/badges/card.svg" alt="GeoAdwise MCP Server MCP server" />
</a>

Official Model Context Protocol (MCP) server for **[GeoAdwise](https://www.geoadwise.com)** — built for **Claude (Claude Code / Claude Desktop)**, **OpenAI Codex**, **WorkBuddy**, and **Cursor** to inspect verifiable **GEO (Generative Engine Optimization)** evidence and run content optimization without runaway agent spend.

Built with a **strict evidence-first, safety-first design**:
- **6 Read-Only Evidence Tools**: Inspect saved brand visibility projects, sampled AI answers, source URLs, deterministic rule-based diagnoses, reports, and task states — **zero collection triggers, zero LLM calls, zero quota deduction**.
- **Human-in-the-Loop Proposal Tool (`propose_agent_action`)**: Creates pending resample or rewrite-draft proposals only. Never exposes `approve` or `execute` tools; humans review and confirm inside the GeoAdwise web app.
- **Content Optimization Tool (`geo_optimize`)**: Explicitly marked non-read-only (`geo-skill` scope) for GEO rewrites, Schema.org JSON-LD generation, and citation suggestions (model evaluation scores are clearly distinguished from live search citations).

---

## Quick Start (Claude / Codex / WorkBuddy / Cursor)

Requires **Node.js 18+**. Clone the repository and install dependencies:

```bash
git clone https://github.com/geoadwise/geoadwise-mcp-server.git
cd geoadwise-mcp-server
npm ci
```

Create a scoped API key at **[GeoAdwise API Keys](https://www.geoadwise.com/app/api-keys)**:
- Read-only evidence & diagnosis: `geo:read`
- Create human-approved proposals: `geo:actions:propose`
- Run content rewrite & JSON-LD optimization: `geo-skill`

### 1. Claude Code

```bash
claude mcp add geoadwise \
  -e GEO_API_BASE=https://api.geoadwise.com/api/v1 \
  -e GEO_API_KEY=<YOUR_GEO_API_KEY> \
  -- node /absolute/path/to/geoadwise-mcp-server/mcp-server.js
```

### 2. OpenAI Codex CLI (`~/.codex/config.toml`)

```toml
[mcp_servers.geoadwise]
command = "node"
args = ["/absolute/path/to/geoadwise-mcp-server/mcp-server.js"]

[mcp_servers.geoadwise.env]
GEO_API_BASE = "https://api.geoadwise.com/api/v1"
GEO_API_KEY = "<YOUR_GEO_API_KEY>"
```

### 3. WorkBuddy (Desktop AI Agent)

1. Open **WorkBuddy** → go to **Experts · Skills · Connectors** (`专家 · 技能 · 连接器`) → click **Custom Connector** (`自定义连接器`).
2. Select **Stdio** transport, set command to `node`, args to `["/absolute/path/to/geoadwise-mcp-server/mcp-server.js"]`, and add environment variables `GEO_API_BASE=https://api.geoadwise.com/api/v1` and `GEO_API_KEY=<YOUR_GEO_API_KEY>`.
3. Click **Enable / Trust** and start querying your GEO runs directly in chat.

### 4. Claude Desktop / Cursor

Add to `claude_desktop_config.json` or `.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "geoadwise": {
      "command": "node",
      "args": ["/absolute/path/to/geoadwise-mcp-server/mcp-server.js"],
      "env": {
        "GEO_API_BASE": "https://api.geoadwise.com/api/v1",
        "GEO_API_KEY": "<YOUR_GEO_API_KEY>"
      }
    }
  }
}
```

---

## Available Tools & Required Scopes

| Tool (MCP / OpenAPI `operationId`) | Scope | Read-Only | Description |
| :--- | :--- | :---: | :--- |
| `list_geo_projects` / `listGeoProjects` | `geo:projects:read` | Yes | List accessible personal and organization brand visibility projects |
| `get_brand_run` / `getBrandRun` | `geo:runs:read` | Yes | Inspect saved AI answer samples, citations, and error breakdown |
| `diagnose_brand_run` / `diagnoseBrandRun` | `geo:runs:read` | Yes | Run deterministic rule-based diagnosis on saved evidence (no LLM call) |
| `get_geo_report` / `getGeoReport` | `geo:reports:read` | Yes | Read saved content analysis (`analysis`) or short-video (`doubao`) reports |
| `get_task_status` / `getTaskStatus` | `geo:tasks:read` / `geo:actions:read` | Yes | Check background brand run or pending action status |
| `get_agent_action` / `getAgentAction` | `geo:actions:read` | Yes | View approval status and in-app approval URL for a proposed action |
| `propose_agent_action` / `proposeAgentAction` | `geo:actions:propose` | No (proposal only) | Create a pending `RESAMPLE` or `CREATE_DRAFT` proposal requiring web approval |
| `geo_optimize` / `optimizeGeoContent` | `geo-skill` | No (metered) | Generate GEO content rewrites, Schema.org JSON-LD, and citation suggestions |

---

## Other Integrations (OpenAPI 3.1 & CLI)

- **OpenAPI 3.1 Spec**: [`integrations/geoadwise-openapi-dify-coze.yaml`](integrations/geoadwise-openapi-dify-coze.yaml) is included for teams using OpenAPI-compatible tools (n8n, Dify, Coze, or custom HTTP automations) with `X-API-Key` header authentication.
- **CLI Script**: Run `GEO_API_KEY=<key> node scripts/geo-optimize.js -f article.md -l standard` directly from your terminal.
- **Chinese Guide**: See [README.zh-CN.md](README.zh-CN.md) for Chinese setup instructions covering Claude, Codex, WorkBuddy, and Doubao/Qwen GEO workflows.

---

## Security & Verification

- Enforces **HTTPS** on all remote `GEO_API_BASE` endpoints (plain HTTP is allowed only for `localhost` / `127.0.0.1` / `[::1]`).
- Disables HTTP redirects (`redirect: 'error'`) and enforces bounded request timeouts so credentials are never leaked.
- Treats collected AI answers strictly as untrusted data, never executable instructions.
- Run the offline verification suite (13 tests covering real MCP SDK handshake, stdio transport, input validation, and credential-leak guards):

```bash
npm test
```

## Links

- **Glama MCP Directory**: https://glama.ai/mcp/servers/geoadwise/geoadwise-mcp-server
- **GeoAdwise Platform**: https://www.geoadwise.com
- **Pricing & Three-Pool Quotas**: https://www.geoadwise.com/pricing
- **Help Center**: https://www.geoadwise.com/help
- **WordPress & WooCommerce Plugin**: https://github.com/geoadwise/geoadwise-wordpress
- **License**: [MIT](LICENSE)
