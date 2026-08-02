import { describe, expect, it } from 'vitest';
import { OFFERINGS, offeringHelpLines, resolveOffering } from './offerings.mjs';

/** Debiting intel tools exposed on the Ysaere MCP server → REST path + credits. */
const MCP_DIRECTORY_INTEL = [
  { tool: 'company_intelligence', path: '/v1/intel/ci-report', credits: 100 },
  { tool: 'competitive_intelligence', path: '/v1/intel/ci-report', credits: 100 },
  { tool: 'market_intelligence', path: '/v1/intel/market-report', credits: 150 },
  { tool: 'angel_intelligence', path: '/v1/intel/angel-report', credits: 50 },
  { tool: 'angel_deep_intelligence', path: '/v1/intel/angel-deep-report', credits: 90 },
  { tool: 'due_diligence', path: '/v1/intel/dd-report', credits: 200 },
  { tool: 'security_assessment', path: '/v1/intel/security-scan', credits: 75 },
];

describe('resolveOffering', () => {
  it('resolves aliases case-insensitively', () => {
    expect(resolveOffering('ANGEL')?.path).toBe('/v1/intel/angel-report');
    expect(resolveOffering('company')?.path).toBe('/v1/intel/ci-report');
    expect(resolveOffering('angel-deep')?.credits).toBe(90);
  });

  it('resolves MCP Directory tool names as kebab aliases', () => {
    expect(resolveOffering('company-intelligence')?.mcpTool).toBe('company_intelligence');
    expect(resolveOffering('competitive')?.path).toBe('/v1/intel/ci-report');
    expect(resolveOffering('deal-analysis')?.credits).toBe(200);
    expect(resolveOffering('due-diligence')?.mcpTool).toBe('due_diligence');
    expect(resolveOffering('security-scan')?.path).toBe('/v1/intel/security-scan');
  });

  it('resolves Retail CLI aliases', () => {
    expect(resolveOffering('retail')?.credits).toBe(25);
    expect(resolveOffering('retail-deep')?.path).toBe('/v1/intel/retail-insights-deep');
  });

  it('does not resolve the retired Congress / politician aliases', () => {
    expect(resolveOffering('politician')).toBeNull();
    expect(resolveOffering('congress')).toBeNull();
    expect(resolveOffering('politician-trades')).toBeNull();
    expect(resolveOffering('congress-insider-trades')).toBeNull();
  });

  it('returns null for gated CRE / Trust Check offerings', () => {
    expect(resolveOffering('cre')).toBeNull();
    expect(resolveOffering('trust-check')).toBeNull();
  });
});

describe('MCP Directory parity', () => {
  it('covers every default Directory intel tool with matching path + credits', () => {
    for (const row of MCP_DIRECTORY_INTEL) {
      const hit = OFFERINGS.find((o) => o.mcpTool === row.tool);
      expect(hit, `missing mcpTool ${row.tool}`).toBeTruthy();
      expect(hit.path).toBe(row.path);
      expect(hit.credits).toBe(row.credits);
    }
  });

  it('does not expose gated CRE / Trust Check paths', () => {
    const paths = new Set(OFFERINGS.map((o) => o.path));
    expect(paths.has('/v1/intel/trust-check')).toBe(false);
    expect([...paths].some((p) => p.includes('/cre/'))).toBe(false);
  });

  it('exposes Retail REST paths with the catalog credits', () => {
    // These remain callable over REST/CLI/SDK; they are simply not on the
    // default MCP surface, so their mcpTool pointer is null rather than a
    // tool name that would not resolve.
    expect(resolveOffering('retail-insights')?.path).toBe('/v1/intel/retail-insights');
    expect(resolveOffering('retail-insights-deep')?.credits).toBe(75);
    expect(resolveOffering('retail-insights')?.mcpTool).toBeNull();
  });

  it('does not expose the retired politician-trades REST path', () => {
    const paths = new Set(OFFERINGS.map((o) => o.path));
    expect(paths.has('/v1/intel/politician-trades')).toBe(false);
  });
});

describe('offeringHelpLines', () => {
  it('dedupes paths', () => {
    const lines = offeringHelpLines();
    expect(lines.some((l) => l.includes('Angel Intelligence'))).toBe(true);
    expect(lines.filter((l) => l.includes('Company Intelligence')).length).toBe(1);
  });
});
