const { test } = require('node:test');
const assert = require('node:assert/strict');
const { McpServer } = require('@modelcontextprotocol/sdk/server/mcp.js');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { InMemoryTransport } = require('@modelcontextprotocol/sdk/inMemory.js');
const { StdioClientTransport } = require('@modelcontextprotocol/sdk/client/stdio.js');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { registerReadTools, registerActionProposalTool } = require('./read-tools');

async function session(options = {}) {
  const server = new McpServer({ name: 'test', version: '1.0.0' });
  const requests = [];
  const config = { apiBase: 'http://127.0.0.1:3000/api/v1', apiKey: 'test-key',
    fetchImpl: async (url, init) => { requests.push({ url: String(url), init }); return { ok: true, json: async () => ({ success: true, data: { source: 'saved' } }) }; }, ...options };
  registerReadTools(server, config);
  if (options.includeProposal) registerActionProposalTool(server, config);
  const client = new Client({ name: 'test-client', version: '1.0.0' });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await server.connect(a); await client.connect(b);
  return { client, requests, close: async () => { await client.close(); await server.close(); } };
}
test('advertises six validated read-only tools on the real SDK', async () => {
  const s = await session();
  try {
    const { tools } = await s.client.listTools();
    assert.deepEqual(tools.map(tool => tool.name), ['list_geo_projects', 'get_brand_run', 'get_geo_report', 'get_task_status', 'diagnose_brand_run', 'get_agent_action']);
    for (const tool of tools) { assert.equal(tool.annotations.readOnlyHint, true); assert.equal(tool.inputSchema.additionalProperties, false); }
  } finally { await s.close(); }
});
test('calls only GET, carries the key in a header, and encodes IDs without query injection', async () => {
  const s = await session();
  try {
    await s.client.callTool({ name: 'get_brand_run', arguments: { runId: 'run/one?x=2' } });
    assert.equal(s.requests.length, 1);
    assert.match(s.requests[0].url, /runs\/run%2Fone%3Fx%3D2\?sampleOffset=0&sampleLimit=20$/);
    assert.equal(s.requests[0].init.method, 'GET');
    assert.equal(s.requests[0].init.headers['X-API-Key'], 'test-key');
    assert.equal(s.requests[0].init.redirect, 'error');
    assert.ok(s.requests[0].init.signal);
    assert.equal(s.requests[0].url.includes('test-key'), false);
  } finally { await s.close(); }
});
test('rejects oversized pagination and unknown arguments before any request', async () => {
  const s = await session();
  try {
    const invalid = await s.client.callTool({ name: 'list_geo_projects', arguments: { pageSize: 5000 } });
    assert.equal(invalid.isError, true);
    const injection = await s.client.callTool({ name: 'get_task_status', arguments: { taskId: 'task', userId: 'another' } });
    assert.equal(injection.isError, true); assert.equal(s.requests.length, 0);
  } finally { await s.close(); }
});
test('preserves report kind and diagnoses without exposing a write tool', async () => {
  const s = await session();
  try {
    await s.client.callTool({ name: 'get_geo_report', arguments: { reportId: 'report1', kind: 'doubao' } });
    await s.client.callTool({ name: 'diagnose_brand_run', arguments: { runId: 'run1' } });
    assert.match(s.requests[0].url, /reports\/report1\?kind=doubao$/);
    assert.match(s.requests[1].url, /runs\/run1\/diagnosis$/);
  } finally { await s.close(); }
});
test('fails closed on missing key and blocks remote plain HTTP before leaking credentials', async () => {
  for (const options of [{ apiKey: '' }, { apiBase: 'http://untrusted.example/api/v1' }, { apiBase: 'https://key@api.example/api/v1' }]) {
    const s = await session(options);
    try { assert.equal((await s.client.callTool({ name: 'list_geo_projects', arguments: {} })).isError, true); assert.equal(s.requests.length, 0); }
    finally { await s.close(); }
  }
});
test('sanitizes network and upstream failures so neither credential nor raw provider body is returned', async () => {
  for (const fetchImpl of [async () => { throw new Error('secret-key http://secret-url'); }, async () => ({ ok: false, status: 403 })]) {
    const s = await session({ fetchImpl });
    try { const result = await s.client.callTool({ name: 'list_geo_projects', arguments: {} });
      assert.equal(result.isError, true); assert.equal(JSON.stringify(result).includes('secret-key'), false); }
    finally { await s.close(); }
  }
});
test('keeps the legacy optimization tool explicitly non-read-only', async () => {
  const { server } = require('./mcp-server');
  const client = new Client({ name: 'compat-test', version: '1.0.0' });
  const [a, b] = InMemoryTransport.createLinkedPair();
  try {
    await server.connect(a); await client.connect(b);
    const { tools } = await client.listTools();
    assert.equal(tools.find(tool => tool.name === 'geo_optimize').annotations.readOnlyHint, false);
    assert.equal(tools.length, 8);
  } finally { await client.close(); await server.close(); }
});

test('starts the real stdio subprocess and completes SDK discovery without network or a key', async () => {
  const client = new Client({ name: 'stdio-smoke', version: '1.0.0' });
  const transport = new StdioClientTransport({ command: process.execPath,
    args: [path.join(__dirname, 'mcp-server.js')], env: { GEO_API_KEY: '', GEO_API_BASE: 'http://127.0.0.1:3000/api/v1' }, stderr: 'pipe' });
  try {
    await client.connect(transport);
    const { tools } = await client.listTools();
    assert.equal(tools.length, 8);
    assert.equal((await client.callTool({ name: 'list_geo_projects', arguments: {} })).isError, true);
  } finally { await client.close(); }
});

test('legacy optimization sends no redirects and has a bounded request timeout', () => {
  const script = `
    const assert = require('node:assert/strict');
    let called = false;
    global.fetch = async (_url, options) => {
      called = true;
      assert.equal(options.redirect, 'error');
      assert.ok(options.signal instanceof AbortSignal);
      return { ok: true, json: async () => ({ data: { originalScore: 10, optimizedScore: 20, scoreImprovement: 10, optimizedContent: 'draft' } }) };
    };
    const { server } = require('./mcp-server');
    const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
    const { InMemoryTransport } = require('@modelcontextprotocol/sdk/inMemory.js');
    (async () => {
      const client = new Client({ name: 'legacy-http-test', version: '1.0.0' });
      const [a, b] = InMemoryTransport.createLinkedPair();
      await server.connect(a); await client.connect(b);
      const result = await client.callTool({ name: 'geo_optimize', arguments: { content: 'x'.repeat(100) } });
      assert.equal(result.isError, undefined); assert.equal(called, true);
      await client.close(); await server.close();
      console.log('bounded');
    })().catch(() => { process.exitCode = 1; });
  `;
  const output = execFileSync(process.execPath, ['-e', script], { cwd: __dirname, timeout: 10000,
    env: { ...process.env, GEO_API_KEY: 'fixture-key', GEO_API_BASE: 'http://127.0.0.1:3000/api/v1' } });
  assert.equal(output.toString().trim(), 'bounded');
});

test('routes action task reads to the pure GET action endpoint', async () => {
  const s = await session();
  try {
    await s.client.callTool({ name: 'get_task_status', arguments: { taskId: 'action1', kind: 'agent_action' } });
    await s.client.callTool({ name: 'get_agent_action', arguments: { actionId: 'action1' } });
    assert.equal(s.requests.length, 2);
    for (const request of s.requests) { assert.match(request.url, /\/actions\/action1$/); assert.equal(request.init.method, 'GET'); }
  } finally { await s.close(); }
});

test('creates only pending proposals with a write annotation and exposes no approval or execution tool', async () => {
  const s = await session({ includeProposal: true });
  try {
    const { tools } = await s.client.listTools();
    assert.equal(tools.find(tool => tool.name === 'propose_agent_action').annotations.readOnlyHint, false);
    assert.equal(tools.some(tool => /approve|execute|reconcile/.test(tool.name)), false);
    const invalid = await s.client.callTool({ name: 'propose_agent_action', arguments: { type: 'RESAMPLE', runId: 'r1', analysisId: 'a1' } });
    assert.equal(invalid.isError, true); assert.equal(s.requests.length, 0);
    await s.client.callTool({ name: 'propose_agent_action', arguments: { type: 'RESAMPLE', runId: 'r1', requestKey: 'retry-key' } });
    assert.equal(s.requests[0].init.method, 'POST');
    assert.match(s.requests[0].url, /\/actions$/);
    assert.deepEqual(JSON.parse(s.requests[0].init.body), { type: 'RESAMPLE', runId: 'r1', requestKey: 'retry-key' });
  } finally { await s.close(); }
});

test('uses canonical geoadwise production API base and ships a valid Dify/Coze OpenAPI schema', () => {
  const fs = require('node:fs');
  const { DEFAULT_API_BASE } = require('./mcp-server');
  assert.equal(DEFAULT_API_BASE, 'https://api.geoadwise.com/api/v1');

  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8'));
  assert.equal(pkg.name, '@geoadwise/mcp-server');

  const cliSource = fs.readFileSync(path.join(__dirname, 'scripts', 'geo-optimize.js'), 'utf8');
  assert.equal(cliSource.includes('geo-analyzer.pro'), false);
  assert.equal(cliSource.includes('/analysis/geo-skill/optimize'), false);
  assert.match(cliSource, /\/geo-skill\/optimize/);

  const schema = fs.readFileSync(path.join(__dirname, 'integrations', 'geoadwise-openapi-dify-coze.yaml'), 'utf8');
  assert.match(schema, /openapi:\s*3\.1\.0/);
  assert.match(schema, /url:\s*https:\/\/api\.geoadwise\.com\/api\/v1/);
  assert.match(schema, /\/mcp\/geo\/projects:/);
  assert.match(schema, /\/geo-skill\/optimize:/);
  assert.match(schema, /name:\s*X-API-Key/);
});

test('blocks remote plain HTTP on geo_optimize before sending credentials', () => {
  const script = `
    const assert = require('node:assert/strict');
    let called = false;
    global.fetch = async () => { called = true; throw new Error('should not fetch'); };
    const { server } = require('./mcp-server');
    const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
    const { InMemoryTransport } = require('@modelcontextprotocol/sdk/inMemory.js');
    (async () => {
      const client = new Client({ name: 'http-guard-test', version: '1.0.0' });
      const [a, b] = InMemoryTransport.createLinkedPair();
      await server.connect(a); await client.connect(b);
      const result = await client.callTool({ name: 'geo_optimize', arguments: { content: 'x'.repeat(100) } });
      assert.equal(result.isError, true);
      assert.equal(called, false);
      await client.close(); await server.close();
      console.log('blocked');
    })().catch(() => { process.exitCode = 1; });
  `;
  const output = execFileSync(process.execPath, ['-e', script], { cwd: __dirname, timeout: 10000,
    env: { ...process.env, GEO_API_KEY: 'fixture-key', GEO_API_BASE: 'http://untrusted.example/api/v1' } });
  assert.equal(output.toString().trim(), 'blocked');
});
