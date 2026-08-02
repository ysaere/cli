import { describe, expect, it } from 'vitest';
import { normalizeSections, sectionsToMarkdown } from './format.mjs';

// ── existing coverage ──────────────────────────────────────────────

describe('sectionsToMarkdown', () => {
  it('renders array sections', () => {
    const md = sectionsToMarkdown('Acme', 'CI_ANGEL', [
      { section_id: 'angel_verdict', narrative: 'Take the meeting.' },
    ]);
    expect(md).toContain('# Acme');
    expect(md).toContain('## Angel Verdict');
    expect(md).toContain('Take the meeting.');
  });
});

// ── regression coverage added with the publish-readiness fixes ─────

describe('sectionsToMarkdown', () => {
  it('renders an array of sections', () => {
    const md = sectionsToMarkdown('Acme', 'CI', [
      { title: 'Positioning', narrative: 'They sell to mid-market.' },
    ]);
    expect(md).toContain('# Acme');
    expect(md).toContain('_CI_');
    expect(md).toContain('## Positioning');
    expect(md).toContain('They sell to mid-market.');
  });

  it('falls back to a humanized section id when there is no title', () => {
    const md = sectionsToMarkdown('Acme', null, [{ section_id: 'risk_flags', narrative: 'x' }]);
    expect(md).toContain('## Risk Flags');
  });

  it('marks an empty body rather than emitting a blank section', () => {
    expect(sectionsToMarkdown('Acme', null, [{ title: 'Gaps' }])).toContain('_Empty_');
  });

  // Regression: only the scalar branch of normalizeSections coerced, so
  // structured narrative hit `.trim` on an object and threw a raw TypeError —
  // after the user had already paid for the report.
  it('does not crash when narrative is an object', () => {
    expect(() =>
      sectionsToMarkdown('Acme', 'CI', [{ title: 'A', narrative: { deep: 'obj' } }]),
    ).not.toThrow();
    const md = sectionsToMarkdown('Acme', 'CI', [{ title: 'A', narrative: { deep: 'obj' } }]);
    expect(md).toContain('deep');
  });

  it('does not crash when narrative is an array', () => {
    expect(() => sectionsToMarkdown('Acme', 'CI', [{ title: 'A', narrative: ['a', 'b'] }])).not.toThrow();
  });

  it('does not crash on a non-string target or section id', () => {
    expect(() => sectionsToMarkdown(undefined, null, [{ section_id: 42, narrative: 'x' }])).not.toThrow();
    expect(sectionsToMarkdown(undefined, null, [])).toContain('# Report');
  });

  it('does not crash on a non-string title', () => {
    expect(() => sectionsToMarkdown('Acme', null, [{ title: { a: 1 }, narrative: 'x' }])).not.toThrow();
  });
});

describe('normalizeSections', () => {
  it('passes an array through, dropping non-objects', () => {
    expect(normalizeSections([{ a: 1 }, null, 'x'])).toEqual([{ a: 1 }]);
  });

  it('converts an object map into sections keyed by id', () => {
    const out = normalizeSections({ risk: 'high' });
    expect(out).toEqual([{ section_id: 'risk', narrative: 'high' }]);
  });

  // Regression: the spread came AFTER the computed id, so an explicit
  // `section_id: undefined` clobbered the fallback and the heading rendered empty.
  it('an explicit undefined section_id does not clobber the computed id', () => {
    const out = normalizeSections({ risk: { section_id: undefined, narrative: 'x' } });
    expect(out[0].section_id).toBe('risk');
  });

  it('an explicit section_id wins over the key', () => {
    const out = normalizeSections({ risk: { section_id: 'explicit', narrative: 'x' } });
    expect(out[0].section_id).toBe('explicit');
  });

  it('returns an empty list for junk input', () => {
    expect(normalizeSections(null)).toEqual([]);
    expect(normalizeSections('nope')).toEqual([]);
  });
});
