#!/usr/bin/env node
/**
 * Ysaere CLI — thin /v1 client for builders and machine users.
 * JSON on stdout for machine parsing; human hints on stderr.
 */
import { ApiError, apiCall, loadConfig, publicGet } from './lib/client.mjs';
import { sectionsToMarkdown } from './lib/format.mjs';
import { printHelp } from './lib/help.mjs';
import { resolveOffering } from './lib/offerings.mjs';
import { flagBool, flagString, parseArgs } from './lib/parse-args.mjs';

function outJson(value) {
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
}

/**
 * @param {string} message
 * @param {number} [code]
 * @returns {never}
 */
function die(message, code = 1) {
  console.error(`ysaere: ${message}`);
  process.exit(code);
}

async function cmdBalance() {
  const cfg = loadConfig();
  const json = await apiCall(cfg, 'GET', '/v1/account/balance');
  outJson(json.data ?? json);
}

/**
 * Public machine pricing — no API key required.
 * @param {string|undefined} sku
 */
async function cmdPricing(sku) {
  const path = sku?.trim()
    ? `/v1/pricing/${encodeURIComponent(sku.trim())}`
    : '/v1/pricing';
  const json = await publicGet(path);
  outJson(json.data ?? json);
}

/**
 * @param {string|undefined} offeringAlias
 * @param {string|undefined} target
 * @param {Record<string, string|boolean>} flags
 */
async function cmdRun(offeringAlias, target, flags) {
  if (!offeringAlias || !target?.trim()) {
    die('usage: ysaere run <offering> <target> [--domain host]');
  }
  const offering = resolveOffering(offeringAlias);
  if (!offering) {
    die(`unknown offering "${offeringAlias}". Run: ysaere help`);
  }
  const cfg = loadConfig();
  const domain = flagString(flags, 'domain');
  /** @type {Record<string, unknown>} */
  let body;
  if (offering.vaultQuery) {
    body = { query: target.trim() };
  } else {
    body = { target: target.trim() };
    if (domain) {
      body.config = { company_domain: domain };
    }
  }
  const json = await apiCall(cfg, 'POST', offering.path, body);

  // Sync micro-SKUs return payload in one response — no run_id / wait.
  if (offering.sync) {
    const results = json.data?.results ?? null;
    const brief = json.data?.brief ?? null;
    const chunks = json.data?.chunks ?? null;
    const syncHint = Array.isArray(results)
      ? `${results.length} label(s)`
      : Array.isArray(chunks)
        ? `${chunks.length} chunk(s)`
        : brief
          ? 'brief'
          : 'ok';
    console.error(
      `ysaere: ${offering.label} (${json.usage?.credits_consumed ?? offering.credits} cr) → ${syncHint}`,
    );
    outJson({
      sync: true,
      offering: offering.alias,
      label: offering.label,
      request_id: json.data?.request_id ?? null,
      results,
      brief,
      chunks,
      target: json.data?.target ?? null,
      retrieve: json.data?.retrieve ?? null,
      model: json.data?.model ?? null,
      connector: json.data?.connector ?? null,
      usage: json.usage ?? null,
    });
    return;
  }

  const runId = json.data?.run_id;
  if (!runId) die('API returned no run_id');
  console.error(
    `ysaere: queued ${offering.label} (${offering.credits} cr) → ${runId}\nysaere: next: ysaere wait ${runId}`,
  );
  outJson({
    run_id: runId,
    status: json.data?.status ?? 'queued',
    offering: offering.alias,
    label: offering.label,
    credits: offering.credits,
    poll_url: json.data?.poll_url ?? `/v1/reports/${runId}`,
    usage: json.usage ?? null,
    next: ['ysaere', 'wait', runId],
  });
}

/**
 * @param {string|undefined} runId
 * @param {Record<string, string|boolean>} flags
 */
async function cmdStatus(runId, flags) {
  if (!runId) die('usage: ysaere status <run_id>');
  const cfg = loadConfig();
  const json = await apiCall(cfg, 'GET', `/v1/reports/${encodeURIComponent(runId)}`);
  const data = json.data ?? {};
  if (flagBool(flags, 'json') || !process.stdout.isTTY) {
    outJson(data);
    return;
  }
  console.log(`run_id:  ${data.run_id ?? runId}`);
  console.log(`status:  ${data.status ?? 'unknown'}`);
  if (data.swarm_type) console.log(`swarm:   ${data.swarm_type}`);
  if (data.target) console.log(`target:  ${data.target}`);
  if (data.estimated_completion) console.log(`eta:     ${data.estimated_completion}`);
}

/** @param {number} ms */
async function sleep(ms) {
  await new Promise((r) => setTimeout(r, ms));
}

/**
 * @param {string|undefined} runId
 * @param {Record<string, string|boolean>} flags
 */
async function cmdWait(runId, flags) {
  if (!runId) die('usage: ysaere wait <run_id> [--interval 5] [--timeout 3600]');
  const cfg = loadConfig();
  const intervalSec = Number(flagString(flags, 'interval') ?? '5');
  // Measured, not guessed: Company Intelligence ~1,185s and Market Intelligence
  // ~2,119s. The old 900s default expired before a healthy CI run finished.
  const timeoutSec = Number(flagString(flags, 'timeout') ?? '3600');
  if (!Number.isFinite(intervalSec) || intervalSec < 1) die('--interval must be >= 1');
  if (!Number.isFinite(timeoutSec) || timeoutSec < 1) die('--timeout must be >= 1');

  const deadline = Date.now() + timeoutSec * 1000;
  let lastStatus = '';

  while (Date.now() < deadline) {
    const json = await apiCall(cfg, 'GET', `/v1/reports/${encodeURIComponent(runId)}`);
    const status = String(json.data?.status ?? 'unknown');
    if (status !== lastStatus) {
      console.error(`ysaere: status=${status}`);
      lastStatus = status;
    }
    if (status === 'completed') {
      outJson({ run_id: runId, status, next: ['ysaere', 'report', runId, '--format', 'md'] });
      return;
    }
    if (status === 'failed' || status === 'cancelled' || status === 'error') {
      outJson({ run_id: runId, status });
      process.exit(2);
    }
    await sleep(intervalSec * 1000);
  }
  die(`timeout after ${timeoutSec}s (last status=${lastStatus || 'unknown'})`, 3);
}

/**
 * @param {string|undefined} runId
 * @param {Record<string, string|boolean>} flags
 */
async function cmdReport(runId, flags) {
  if (!runId) die('usage: ysaere report <run_id> [--format json|md]');
  const cfg = loadConfig();
  const format = (flagString(flags, 'format', 'f') ?? 'json').toLowerCase();
  const json = await apiCall(cfg, 'GET', `/v1/reports/${encodeURIComponent(runId)}`);

  const data = json.data;
  if (!data) die('empty report response');
  if (data.status !== 'completed' || !data.report) {
    die(`report not ready (status=${data.status ?? 'unknown'}). Use: ysaere wait ${runId}`);
  }

  if (format === 'md' || format === 'markdown') {
    process.stdout.write(sectionsToMarkdown(data.target, data.swarm_type, data.report.sections));
    return;
  }
  outJson(data);
}

/** @param {string|undefined} runId */
async function cmdVerify(runId) {
  if (!runId) die('usage: ysaere verify <run_id>');
  const cfg = loadConfig();
  const json = await apiCall(cfg, 'GET', `/v1/reports/${encodeURIComponent(runId)}/provenance`);
  outJson(json.data ?? json);
  console.error('ysaere: provenance proves integrity hashes — not factual truth.');
}

/**
 * Machine marketplace discover + invoke (prepaid credits).
 * @param {string|undefined} sub
 * @param {string[]} positionals
 * @param {Record<string, string|boolean>} flags
 */
async function cmdAgents(sub, positionals, flags) {
  const cfg = loadConfig();
  if (!sub || sub === 'search' || sub === 'list') {
    const qs = new URLSearchParams();
    const search = flagString(flags, 'search', 'q') || positionals[0];
    const category = flagString(flags, 'category');
    const limit = flagString(flags, 'limit');
    if (search) qs.set('search', search);
    if (category) qs.set('category', category);
    if (limit) qs.set('limit', limit);
    const path = `/v1/marketplace/agents${qs.toString() ? `?${qs}` : ''}`;
    const json = await apiCall(cfg, 'GET', path);
    outJson(json.data ?? json);
    return;
  }
  if (sub === 'run') {
    const idOrSlug = positionals[0];
    if (!idOrSlug) die('usage: ysaere agents run <slug|id> [--target …] [--ack]');
    /** @type {Record<string, unknown>} */
    const body = { input: {} };
    const target = flagString(flags, 'target') || positionals.slice(1).join(' ').trim();
    if (target) body.target = target;
    if (flagBool(flags, 'ack')) body.acknowledge_third_party_agent = true;
    const json = await apiCall(
      cfg,
      'POST',
      `/v1/marketplace/agents/${encodeURIComponent(idOrSlug)}/run`,
      body,
    );
    const runId = json.data?.run_id;
    if (!runId) die('API returned no run_id');
    console.error(`ysaere: marketplace agent queued → ${runId}\nysaere: next: ysaere wait ${runId}`);
    outJson({
      run_id: runId,
      status: json.data?.status ?? 'queued',
      agent_id: json.data?.agent_id ?? null,
      agent_slug: json.data?.agent_slug ?? idOrSlug,
      poll_url: json.data?.poll_url ?? `/v1/reports/${runId}`,
      usage: json.usage ?? null,
      next: ['ysaere', 'wait', runId],
    });
    return;
  }
  die('usage: ysaere agents search [--search q] | ysaere agents run <slug> [--target …] [--ack]');
}

async function main() {
  const { command, positionals, flags } = parseArgs(process.argv);

  if (!command || command === 'help' || flagBool(flags, 'help', 'h')) {
    printHelp();
    return;
  }

  try {
    switch (command) {
      case 'balance':
        await cmdBalance();
        break;
      case 'pricing':
        await cmdPricing(positionals[0]);
        break;
      case 'run':
        await cmdRun(positionals[0], positionals.slice(1).join(' ') || undefined, flags);
        break;
      case 'agents':
        await cmdAgents(positionals[0], positionals.slice(1), flags);
        break;
      case 'status':
        await cmdStatus(positionals[0], flags);
        break;
      case 'wait':
        await cmdWait(positionals[0], flags);
        break;
      case 'report':
        await cmdReport(positionals[0], flags);
        break;
      case 'verify':
        await cmdVerify(positionals[0]);
        break;
      default:
        die(`unknown command "${command}". Run: ysaere help`);
    }
  } catch (err) {
    if (err instanceof ApiError) {
      die(
        `${err.code}: ${err.message} (HTTP ${err.status})`,
        err.status === 401 || err.status === 403 ? 4 : 1,
      );
    }
    die(err instanceof Error ? err.message : String(err));
  }
}

void main();
