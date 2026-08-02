/**
 * Machine offerings for the CLI — REST /v1/intel paths + credits.
 *
 * `mcpTool` is DOCUMENTATION ONLY — nothing resolves through it at runtime; the
 * CLI calls `path`. It names the equivalent tool on the Ysaere MCP server, or
 * null where that server exposes no equivalent. The MCP catalog is narrower
 * than this one by design; reach the rest over REST.
 *
 * Credits below are a convenience mirror and can drift.
 * `ysaere pricing` is authoritative.
 */

/** @typedef {{
 *   alias: string,
 *   path: string,
 *   credits: number,
 *   label: string,
 *   swarmType: string,
 *   mcpTool: string | null,
 *   sync?: boolean,
 *   vaultQuery?: boolean,
 * }} Offering */

/** @type {readonly Offering[]} */
export const OFFERINGS = [
  { alias: 'classify', path: '/v1/intel/classify', credits: 10, label: 'Entity Classify (sync)', swarmType: 'CLASSIFY', mcpTool: null, sync: true },
  { alias: 'entity-classify', path: '/v1/intel/classify', credits: 10, label: 'Entity Classify (sync)', swarmType: 'CLASSIFY', mcpTool: null, sync: true },
  { alias: 'classify-entities', path: '/v1/intel/classify', credits: 10, label: 'Entity Classify (sync)', swarmType: 'CLASSIFY', mcpTool: null, sync: true },
  { alias: 'quick-brief', path: '/v1/intel/quick-brief', credits: 20, label: 'Quick Brief (sync)', swarmType: 'QUICK_BRIEF', mcpTool: null, sync: true },
  { alias: 'brief', path: '/v1/intel/quick-brief', credits: 20, label: 'Quick Brief (sync)', swarmType: 'QUICK_BRIEF', mcpTool: null, sync: true },
  { alias: 'nemotron-brief', path: '/v1/intel/quick-brief', credits: 20, label: 'Quick Brief (sync)', swarmType: 'QUICK_BRIEF', mcpTool: null, sync: true },
  { alias: 'sourced-brief', path: '/v1/intel/sourced-brief', credits: 40, label: 'Sourced Brief (sync)', swarmType: 'SOURCED_BRIEF', mcpTool: null, sync: true },
  { alias: 'evidence-brief', path: '/v1/intel/sourced-brief', credits: 40, label: 'Sourced Brief (sync)', swarmType: 'SOURCED_BRIEF', mcpTool: null, sync: true },
  { alias: 'vault-search', path: '/v1/intel/vault-search', credits: 5, label: 'Vault Search (sync)', swarmType: 'VAULT_SEARCH', mcpTool: null, sync: true, vaultQuery: true },
  { alias: 'ci', path: '/v1/intel/ci-report', credits: 100, label: 'Company Intelligence', swarmType: 'CI', mcpTool: 'company_intelligence' },
  { alias: 'company', path: '/v1/intel/ci-report', credits: 100, label: 'Company Intelligence', swarmType: 'CI', mcpTool: 'company_intelligence' },
  { alias: 'company-intelligence', path: '/v1/intel/ci-report', credits: 100, label: 'Company Intelligence', swarmType: 'CI', mcpTool: 'company_intelligence' },
  { alias: 'competitive', path: '/v1/intel/ci-report', credits: 100, label: 'Company Intelligence', swarmType: 'CI', mcpTool: 'competitive_intelligence' },
  { alias: 'competitive-intelligence', path: '/v1/intel/ci-report', credits: 100, label: 'Company Intelligence', swarmType: 'CI', mcpTool: 'competitive_intelligence' },
  { alias: 'market', path: '/v1/intel/market-report', credits: 150, label: 'Market Intelligence', swarmType: 'CI_MARKET', mcpTool: 'market_intelligence' },
  { alias: 'market-intelligence', path: '/v1/intel/market-report', credits: 150, label: 'Market Intelligence', swarmType: 'CI_MARKET', mcpTool: 'market_intelligence' },
  { alias: 'angel', path: '/v1/intel/angel-report', credits: 50, label: 'Angel Intelligence', swarmType: 'CI_ANGEL', mcpTool: 'angel_intelligence' },
  { alias: 'angel-intelligence', path: '/v1/intel/angel-report', credits: 50, label: 'Angel Intelligence', swarmType: 'CI_ANGEL', mcpTool: 'angel_intelligence' },
  { alias: 'angel-deep', path: '/v1/intel/angel-deep-report', credits: 90, label: 'Angel Deep', swarmType: 'CI_ANGEL_DEEP', mcpTool: 'angel_deep_intelligence' },
  { alias: 'angel-deep-intelligence', path: '/v1/intel/angel-deep-report', credits: 90, label: 'Angel Deep', swarmType: 'CI_ANGEL_DEEP', mcpTool: 'angel_deep_intelligence' },
  { alias: 'dd', path: '/v1/intel/dd-report', credits: 200, label: 'Due Diligence', swarmType: 'DD', mcpTool: 'due_diligence' },
  { alias: 'deal-analysis', path: '/v1/intel/dd-report', credits: 200, label: 'Due Diligence', swarmType: 'DD', mcpTool: 'due_diligence' },
  { alias: 'due-diligence', path: '/v1/intel/dd-report', credits: 200, label: 'Due Diligence', swarmType: 'DD', mcpTool: 'due_diligence' },
  { alias: 'security', path: '/v1/intel/security-scan', credits: 75, label: 'Security Assessment', swarmType: 'SECURITY', mcpTool: 'security_assessment' },
  { alias: 'security-assessment', path: '/v1/intel/security-scan', credits: 75, label: 'Security Assessment', swarmType: 'SECURITY', mcpTool: 'security_assessment' },
  { alias: 'security-scan', path: '/v1/intel/security-scan', credits: 75, label: 'Security Assessment', swarmType: 'SECURITY', mcpTool: 'security_assessment' },
  { alias: 'retail', path: '/v1/intel/retail-insights', credits: 25, label: 'Retail Insights', swarmType: 'RETAIL_INSIGHTS', mcpTool: null },
  { alias: 'retail-insights', path: '/v1/intel/retail-insights', credits: 25, label: 'Retail Insights', swarmType: 'RETAIL_INSIGHTS', mcpTool: null },
  { alias: 'retail-deep', path: '/v1/intel/retail-insights-deep', credits: 75, label: 'Retail Insights Deep Dive', swarmType: 'RETAIL_INSIGHTS_DEEP', mcpTool: null },
  { alias: 'retail-insights-deep', path: '/v1/intel/retail-insights-deep', credits: 75, label: 'Retail Insights Deep Dive', swarmType: 'RETAIL_INSIGHTS_DEEP', mcpTool: null },
];

const BY_ALIAS = new Map(OFFERINGS.map((o) => [o.alias, o]));

/** @param {string} alias */
export function resolveOffering(alias) {
  return BY_ALIAS.get(alias.trim().toLowerCase()) ?? null;
}

export function offeringHelpLines() {
  const seen = new Set();
  const lines = [];
  for (const o of OFFERINGS) {
    if (seen.has(o.path)) continue;
    seen.add(o.path);
    const aliases = OFFERINGS.filter((x) => x.path === o.path)
      .map((x) => x.alias)
      .join('|');
    lines.push(`  ${aliases.padEnd(42)} ${String(o.credits).padStart(3)} cr  ${o.label}`);
  }
  return lines;
}
