#!/usr/bin/env node
const fs = require('fs');

const DEFAULT_API_BASE = 'https://api.geoadwise.com/api/v1';
const API_BASE = (process.env.GEO_API_BASE || DEFAULT_API_BASE).replace(/\/$/, '');
const API_KEY = process.env.GEO_API_KEY;

function assertSafeApiBase(rawBase) {
  const parsed = new URL(rawBase);
  const isLocalHttp = parsed.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname);
  if (parsed.username || parsed.password || parsed.search || parsed.hash || (parsed.protocol !== 'https:' && !isLocalHttp)) {
    throw new Error('GEO_API_BASE 必须为合法 HTTPS 地址（仅本机开发允许 localhost/127.0.0.1 HTTP）');
  }
}

async function main() {
  const args = process.argv.slice(2);
  let content = '';
  let level = 'standard';
  let title = '';
  let platform = '';

  for (let i = 0; i < args.length; i++) {
    switch (args[i]) {
      case '--content': case '-c': content = args[++i]; break;
      case '--level': case '-l': level = args[++i]; break;
      case '--title': case '-t': title = args[++i]; break;
      case '--platform': case '-p': platform = args[++i]; break;
      case '--file': case '-f':
        content = fs.readFileSync(args[++i], 'utf-8');
        break;
      case '--help': case '-h':
        console.log(`
GeoAdwise CLI - AI 内容可见性优化工具

用法: node geo-optimize.js [选项]

选项:
  -c, --content <text>     待优化的文本内容（至少50字符）
  -f, --file <path>        从文件读取内容
  -l, --level <level>      优化强度: light | standard | aggressive (默认: standard)
  -t, --title <title>      内容标题
  -p, --platform <name>    目标AI平台（如 deepseek / chatgpt / perplexity）
  -h, --help               显示帮助

环境变量:
  GEO_API_KEY              API密钥 (必需，需要 geo-skill 权限)
  GEO_API_BASE             API基础URL (默认: https://api.geoadwise.com/api/v1)

示例:
  export GEO_API_KEY="your-key"
  node geo-optimize.js -c "你的待优化内容..." -l standard
  node geo-optimize.js -f article.txt -l aggressive -t "文章标题"
`);
        process.exit(0);
    }
  }

  if (!API_KEY) {
    console.error('错误: 请设置 GEO_API_KEY 环境变量');
    console.error('获取 API Key: https://www.geoadwise.com/app/api-keys');
    process.exit(1);
  }

  assertSafeApiBase(API_BASE);

  if (!content || content.trim().length < 50) {
    console.error('错误: 内容长度至少50个字符');
    process.exit(1);
  }

  const body = {
    content: content.trim(),
    optimizationLevel: level,
  };
  if (title) body.title = title;
  if (platform) body.targetPlatform = platform;

  console.log(`\n🚀 GeoAdwise 正在执行内容优化 (强度: ${level})...\n`);

  const response = await fetch(`${API_BASE}/geo-skill/optimize`, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(120000),
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': API_KEY,
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    console.error(`错误 (${response.status}): ${err.error?.message || response.statusText}`);
    if (response.status === 401) console.error('API Key 无效、已过期或缺少 geo-skill 权限');
    if (response.status === 429) console.error('调用配额已用尽，请前往 https://www.geoadwise.com/pricing 查看套餐');
    process.exit(1);
  }

  const result = await response.json();
  const data = result.data;

  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log(`  优化前模型评估分: ${data.originalScore}`);
  console.log(`  优化后模型评估分: ${data.optimizedScore}`);
  console.log(`  预期提升（非真实引用测量）: +${data.scoreImprovement} 分`);
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  if (data.appliedOptimizations?.length > 0) {
    console.log('\n✅ 已执行的优化:');
    data.appliedOptimizations.forEach(opt => console.log(`   • ${opt}`));
  }

  if (data.rewrites?.length > 0) {
    console.log('\n📝 内容改写:');
    data.rewrites.forEach((rw, i) => {
      console.log(`\n   [改写 #${i + 1}] 预期提升 +${rw.scoreImpact}`);
      console.log(`   原文: ${rw.original.substring(0, 80)}...`);
      console.log(`   改写: ${rw.rewritten.substring(0, 80)}...`);
      console.log(`   说明: ${rw.explanation}`);
    });
  }

  if (data.schemaMarkup?.length > 0) {
    console.log('\n📋 Schema.org 结构化标记:');
    data.schemaMarkup.forEach(s => {
      console.log(`   类型: ${s.type}`);
      console.log(`   ${s.jsonLd.substring(0, 120)}...`);
    });
  }

  if (data.citations?.length > 0) {
    console.log('\n📚 权威引用建议:');
    data.citations.forEach(c => {
      console.log(`   [${c.sourceType}] ${c.source}`);
      console.log(`   → ${c.suggestedCitation}`);
    });
  }

  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('优化后完整内容:');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log(data.optimizedContent);
}

main().catch(err => {
  console.error('执行失败:', err.message);
  process.exit(1);
});
