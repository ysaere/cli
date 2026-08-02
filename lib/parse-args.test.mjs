import { describe, expect, it } from 'vitest';
import { flagBool, flagString, parseArgs } from './parse-args.mjs';

// ── existing coverage ──────────────────────────────────────────────

describe('parseArgs', () => {
  it('parses command, positionals, and flags', () => {
    const p = parseArgs(['node', 'ysaere', 'run', 'angel', 'Acme Co', '--domain', 'acme.com', '--json']);
    expect(p.command).toBe('run');
    expect(p.positionals).toEqual(['angel', 'Acme Co']);
    expect(flagString(p.flags, 'domain')).toBe('acme.com');
    expect(flagBool(p.flags, 'json')).toBe(true);
  });

  it('supports --key=value', () => {
    const p = parseArgs(['node', 'ysaere', 'report', 'rid', '--format=md']);
    expect(p.command).toBe('report');
    expect(flagString(p.flags, 'format')).toBe('md');
  });
});

// ── regression coverage added with the publish-readiness fixes ─────

describe('parseArgs — boolean flags must not swallow positionals', () => {
  // Regression: `--json` had no declared arity, so it consumed the run id.
  // The user lost the id AND --json read as false, then the CLI printed
  // "usage: ysaere status <run_id>" at someone who had supplied it.
  it('status --json <run_id> keeps the run id', () => {
    const r = parseArgs(['node', 'ysaere', 'status', '--json', 'run_abc123']);
    expect(r.command).toBe('status');
    expect(r.positionals).toEqual(['run_abc123']);
    expect(flagBool(r.flags, 'json')).toBe(true);
  });

  it('agents run --ack <slug> keeps the slug and the acknowledgement', () => {
    const r = parseArgs(['node', 'ysaere', 'agents', 'run', '--ack', 'my-agent-slug']);
    expect(r.positionals).toEqual(['run', 'my-agent-slug']);
    expect(flagBool(r.flags, 'ack')).toBe(true);
  });

  it('a trailing boolean flag is still true', () => {
    const r = parseArgs(['node', 'ysaere', 'status', 'run_1', '--json']);
    expect(r.positionals).toEqual(['run_1']);
    expect(flagBool(r.flags, 'json')).toBe(true);
  });
});

describe('parseArgs — value flags accept "-" leading values', () => {
  // Regression: `--domain -acme.com` dropped the flag and appended the value to
  // the target, so a 100-credit run executed against a corrupted target.
  it('--domain -acme.com binds to the flag', () => {
    const r = parseArgs(['node', 'ysaere', 'run', 'ci', 'Acme', '--domain', '-acme.com']);
    expect(r.positionals).toEqual(['ci', 'Acme']);
    expect(flagString(r.flags, 'domain')).toBe('-acme.com');
  });

  it('--interval -5 does not become a bare flag', () => {
    const r = parseArgs(['node', 'ysaere', 'wait', 'run_1', '--interval', '-5']);
    expect(flagString(r.flags, 'interval')).toBe('-5');
    expect(r.positionals).toEqual(['run_1']);
  });
});

describe('parseArgs — ordinary behavior', () => {
  it('parses a normal run invocation', () => {
    const r = parseArgs(['node', 'ysaere', 'run', 'angel', 'Acme Robotics', '--domain', 'acme.example']);
    expect(r.command).toBe('run');
    expect(r.positionals).toEqual(['angel', 'Acme Robotics']);
    expect(flagString(r.flags, 'domain')).toBe('acme.example');
  });

  it('supports --flag=value', () => {
    const r = parseArgs(['node', 'ysaere', 'report', 'r1', '--format=md']);
    expect(flagString(r.flags, 'format')).toBe('md');
    expect(r.positionals).toEqual(['r1']);
  });

  it('everything after -- is positional', () => {
    const r = parseArgs(['node', 'ysaere', 'run', 'ci', '--', '--not-a-flag']);
    expect(r.positionals).toEqual(['ci', '--not-a-flag']);
  });

  it('flagBool accepts true, "true" and "1" only', () => {
    expect(flagBool({ a: true }, 'a')).toBe(true);
    expect(flagBool({ a: 'true' }, 'a')).toBe(true);
    expect(flagBool({ a: '1' }, 'a')).toBe(true);
    expect(flagBool({ a: 'no' }, 'a')).toBe(false);
    expect(flagBool({}, 'a')).toBe(false);
  });

  it('flagString ignores boolean and empty values', () => {
    expect(flagString({ a: true }, 'a')).toBeUndefined();
    expect(flagString({ a: '' }, 'a')).toBeUndefined();
    expect(flagString({ a: 'x' }, 'b', 'a')).toBe('x');
  });
});
