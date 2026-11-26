#!/usr/bin/env node
const { McpServer } = require('@modelcontextprotocol/sdk/server/mcp.js');
const { StdioServerTransport } = require('@modelcontextprotocol/sdk/server/stdio.js');
const { z } = require('zod');
const { registerReadTools, registerActionProposalTool } = require('./read-tools');

const DEFAULT_API_BASE = 'https://api.geoadwise.com/api/v1';
const API_BASE = (process.env.GEO_API_BASE || DEFAULT_API_BASE).replace(/\/$/, '');
const API_KEY = process.env.GEO_API_KEY;

function assertSafeApiBase(rawBase) {
  const parsed = new URL(rawBase);
  const isLocalHttp = parsed.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname);
  if (parsed.username || parsed.password || parsed.search || parsed.hash || (parsed.protocol !== 'https:' && !isLocalHttp)) {
    throw new Error('INVALID_BASE');
  }
  return parsed;
}

const server = new McpServer({
  name: 'geoadwise-mcp',
  version: '1.1.0',
});
registerReadTools(server, { apiBase: API_BASE, apiKey: API_KEY });
registerActionProposalTool(server, { apiBase: API_BASE, apiKey: API_KEY });

server.tool(
  'geo_optimize',
  '付费 GEO 内容优化：生成改写、结构化标记和来源建议。分数及预期提升为模型评估，不是真实引用测量；费用与额度扣除以 GeoAdwise API 实际账单为准。只读查询请使用 get_brand_run 等工具。',
  {
    content: z.string().min(50).describe('待优化的文本内容（至少50字符）'),
    title: z.string().optional().describe('内容标题'),
    targetPlatform: z.string().optional().describe('目标AI平台（chatgpt/claude/perplexity/deepseek等）'),
    optimizationLevel: z.enum(['light', 'standard', 'aggressive']).default('standard')
      .describe('优化强度：light=轻度修正，standard=平衡优化，aggressive=全面重写。费用以 API 实际账单为准。'),
  },
  { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  async (params) => {
    if (!API_KEY) {
      return {
        content: [{ type: 'text', text: '错误: 请设置 GEO_API_KEY 环境变量。获取 API Key: https://www.geoadwise.com/app/api-keys' }],
        isError: true,
      };
    }

    try {
      assertSafeApiBase(API_BASE);
    } catch {
      return {
        content: [{ type: 'text', text: '错误: GEO_API_BASE 必须为合法 HTTPS 地址（仅本机开发允许 localhost/127.0.0.1 HTTP）。' }],
        isError: true,
      };
    }

    try {
      const response = await fetch(`${API_BASE}/geo-skill/optimize`, {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(120000),
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key': API_KEY,
        },
        body: JSON.stringify(params),
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        return {
          content: [{ type: 'text', text: `API错误 (${response.status}): ${err.error?.message || response.statusText}` }],
          isError: true,
        };
      }

      const result = await response.json();
      const data = result.data;

      let output = `## GeoAdwise GEO 优化结果\n\n`;
      output += `**模型评估分数（非真实引用测量）**: ${data.originalScore} → ${data.optimizedScore} (+${data.scoreImprovement})\n\n`;

      if (data.appliedOptimizations?.length > 0) {
        output += `### 已执行优化\n`;
        data.appliedOptimizations.forEach(opt => output += `- ${opt}\n`);
        output += '\n';
      }

      if (data.rewrites?.length > 0) {
        output += `### 内容改写 (${data.rewrites.length}处)\n\n`;
        data.rewrites.forEach((rw, i) => {
          output += `**改写 #${i + 1}** (预期提升 +${rw.scoreImpact})\n`;
          output += `- 原文: ${rw.original.substring(0, 200)}...\n`;
          output += `- 改写: ${rw.rewritten.substring(0, 200)}...\n`;
          output += `- 说明: ${rw.explanation}\n\n`;
        });
      }

      if (data.schemaMarkup?.length > 0) {
        output += `### Schema.org 结构化标记\n\n`;
        data.schemaMarkup.forEach(s => {
          output += `**${s.type}**\n\`\`\`json\n${s.jsonLd}\n\`\`\`\n\n`;
        });
      }

      if (data.citations?.length > 0) {
        output += `### 权威引用建议\n\n`;
        data.citations.forEach(c => {
          output += `- [${c.sourceType}] **${c.source}** → ${c.suggestedCitation}\n`;
        });
        output += '\n';
      }

      output += `### 优化后完整内容\n\n${data.optimizedContent}\n`;

      if (result.meta?.billing) {
        output += `\n---\n*本次调用账单: ${result.meta.billing.cost} (${result.meta.billing.level})*`;
      }

      return {
        content: [{ type: 'text', text: output }],
      };
    } catch {
      return {
        content: [{ type: 'text', text: '执行失败：无法连接到 GeoAdwise API，请检查网络、API 地址或密钥权限。' }],
        isError: true,
      };
    }
  }
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

if (require.main === module) main().catch(() => { console.error('GeoAdwise MCP 服务启动失败'); process.exitCode = 1; });
module.exports = { server, DEFAULT_API_BASE };
