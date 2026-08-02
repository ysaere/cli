/**
 * Flags that never take a value. Without this set the parser is greedy and a
 * boolean flag swallows the next positional — `ysaere status --json <run_id>`
 * parsed as `{json: "<run_id>"}` with no positionals, losing the run id AND
 * turning --json off.
 */
export const BOOLEAN_FLAGS = new Set(['json', 'ack', 'help', 'h', 'version', 'v', 'quiet']);

/**
 * Flags that take a value, so a `-`-leading value is accepted rather than
 * silently dropped (`--domain -acme.com` used to drop the flag and append
 * "-acme.com" to the target).
 */
export const VALUE_FLAGS = new Set([
  'domain',
  'format',
  'interval',
  'timeout',
  'category',
  'limit',
  'out',
]);

/**
 * @param {string[]} argv
 * @returns {{ command: string|null, positionals: string[], flags: Record<string, string|boolean> }}
 */
export function parseArgs(argv) {
  const args = argv.slice(2);
  /** @type {Record<string, string|boolean>} */
  const flags = {};
  /** @type {string[]} */
  const positionals = [];
  /** @type {string|null} */
  let command = null;

  /**
   * @param {string} key
   * @param {string|undefined} next
   * @returns {boolean} true when `next` was consumed as this flag's value
   */
  const takesValue = (key, next) => {
    if (BOOLEAN_FLAGS.has(key)) return false;
    if (next === undefined) return false;
    if (VALUE_FLAGS.has(key)) return true;
    return !next.startsWith('-');
  };

  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--') {
      positionals.push(...args.slice(i + 1));
      break;
    }
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq !== -1) {
        flags[a.slice(2, eq)] = a.slice(eq + 1);
        continue;
      }
      const key = a.slice(2);
      const next = args[i + 1];
      if (takesValue(key, next)) {
        flags[key] = next;
        i++;
      } else {
        flags[key] = true;
      }
      continue;
    }
    if (a.startsWith('-') && a.length === 2) {
      const key = a.slice(1);
      const next = args[i + 1];
      if (takesValue(key, next)) {
        flags[key] = next;
        i++;
      } else {
        flags[key] = true;
      }
      continue;
    }
    if (command === null) {
      command = a;
    } else {
      positionals.push(a);
    }
  }

  return { command, positionals, flags };
}

/**
 * @param {Record<string, string|boolean>} flags
 * @param {...string} keys
 */
export function flagString(flags, ...keys) {
  for (const k of keys) {
    const v = flags[k];
    if (typeof v === 'string' && v.length > 0) return v;
  }
  return undefined;
}

/**
 * @param {Record<string, string|boolean>} flags
 * @param {...string} keys
 */
export function flagBool(flags, ...keys) {
  for (const k of keys) {
    const v = flags[k];
    if (v === true || v === 'true' || v === '1') return true;
  }
  return false;
}
