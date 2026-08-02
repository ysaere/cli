/**
 * @param {string|null|undefined} target
 * @param {string|null|undefined} swarmType
 * @param {unknown} sections
 */
export function sectionsToMarkdown(target, swarmType, sections) {
  const list = normalizeSections(sections);
  const lines = [];
  const title = typeof target === 'string' ? target.trim() : '';
  lines.push(`# ${title || 'Report'}`);
  if (swarmType) lines.push(`_${swarmType}_`);
  lines.push('');
  for (const s of list) {
    const rawTitle = typeof s.title === 'string' ? s.title.trim() : '';
    const heading = rawTitle || humanize(s.section_id) || 'Section';
    const raw = s.narrative ?? s.content ?? s.body ?? '';
    // The API may return structured narrative (ReportSection[] | Record<...>),
    // and only the scalar branch of normalizeSections coerced. `.trim` on an
    // object threw a raw TypeError AFTER the user had already paid for the run.
    const body = (typeof raw === 'string' ? raw : JSON.stringify(raw, null, 2)).trim();
    lines.push(`## ${heading}`);
    lines.push('');
    lines.push(body || '_Empty_');
    lines.push('');
  }
  return `${lines.join('\n').trimEnd()}\n`;
}

/** @param {unknown} sections */
export function normalizeSections(sections) {
  if (Array.isArray(sections)) {
    return sections.filter((s) => !!s && typeof s === 'object');
  }
  if (sections && typeof sections === 'object') {
    return Object.entries(sections).map(([id, val]) => {
      if (val && typeof val === 'object') {
        const o = /** @type {Record<string, unknown>} */ (val);
        // Spread FIRST — otherwise an explicit `section_id: undefined` on `o`
        // clobbers the computed fallback and the heading renders empty.
        return { ...o, section_id: o.section_id ?? id };
      }
      return { section_id: id, narrative: String(val) };
    });
  }
  return [];
}

/** @param {string|undefined} id */
function humanize(id) {
  if (typeof id !== 'string' || !id) return '';
  return id.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}
