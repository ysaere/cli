import { describe, expect, it } from 'vitest';
import { ApiError, loadBaseUrl, loadConfig, redact } from './client.mjs';

// ── existing coverage ──────────────────────────────────────────────

describe('loadConfig', () => {
  it('requires API key', () => {
    expect(() => loadConfig({})).toThrow(/YSAERE_API_KEY/);
  });

  it('rejects sandbox keys without allow flag', () => {
    expect(() => loadConfig({ YSAERE_API_KEY: 'ysa_test_abc' })).toThrow(/YSAERE_ALLOW_SANDBOX/);
  });

  it('allows sandbox keys with YSAERE_ALLOW_SANDBOX=1', () => {
    const cfg = loadConfig({ YSAERE_API_KEY: 'ysa_test_abc', YSAERE_ALLOW_SANDBOX: '1' });
    expect(cfg.sandbox).toBe(true);
  });

  it('defaults API URL', () => {
    const cfg = loadConfig({ YSAERE_API_KEY: 'ysa_prod_abc' });
    expect(cfg.baseUrl).toBe('https://api.ysaere.com');
  });
});

// ── regression coverage added with the publish-readiness fixes ─────

describe('loadBaseUrl — credential safety', () => {
  // Regression (High): YSAERE_API_URL was accepted verbatim, so one env var
  // sent `Authorization: Bearer ysa_prod_…` in cleartext to any host.
  it('refuses plain http:// to a remote host', () => {
    expect(() => loadBaseUrl({ YSAERE_API_URL: 'http://attacker.example' })).toThrow(
      /Refusing to send your API key/,
    );
  });

  it('allows http:// to loopback for local development', () => {
    expect(loadBaseUrl({ YSAERE_API_URL: 'http://localhost:3000' })).toBe('http://localhost:3000');
    expect(loadBaseUrl({ YSAERE_API_URL: 'http://127.0.0.1:3000' })).toBe('http://127.0.0.1:3000');
  });

  it('allows http:// to a remote host only behind the explicit escape hatch', () => {
    expect(
      loadBaseUrl({ YSAERE_API_URL: 'http://staging.internal', YSAERE_ALLOW_INSECURE_BASE_URL: '1' }),
    ).toBe('http://staging.internal');
  });

  it('allows https anywhere', () => {
    expect(loadBaseUrl({ YSAERE_API_URL: 'https://api.ysaere.com' })).toBe('https://api.ysaere.com');
  });
});

describe('loadBaseUrl — parsing', () => {
  it('falls back to the default when unset', () => {
    expect(loadBaseUrl({})).toBe('https://api.ysaere.com');
  });

  // Regression: `??` only falls through on null/undefined, so an exported-but-
  // empty var produced baseUrl '' and every request became a relative URL.
  it('falls back when the env var is set but empty', () => {
    expect(loadBaseUrl({ YSAERE_API_URL: '' })).toBe('https://api.ysaere.com');
  });

  it('strips a trailing slash', () => {
    expect(loadBaseUrl({ YSAERE_API_URL: 'https://api.ysaere.com/' })).toBe('https://api.ysaere.com');
  });

  // The docs advertise the base as .../v1, and every path already prepends /v1.
  it('tolerates a pasted /v1 base rather than producing /v1/v1', () => {
    expect(loadBaseUrl({ YSAERE_API_URL: 'https://api.ysaere.com/v1' })).toBe('https://api.ysaere.com');
  });

  it('rejects a non-URL', () => {
    expect(() => loadBaseUrl({ YSAERE_API_URL: 'not a url' })).toThrow(/Invalid YSAERE_API_URL/);
  });
});

describe('loadConfig', () => {
  it('requires an API key', () => {
    expect(() => loadConfig({})).toThrow(/Missing YSAERE_API_KEY/);
  });

  it('refuses a sandbox key unless explicitly allowed', () => {
    expect(() => loadConfig({ YSAERE_API_KEY: 'ysa_test_abc' })).toThrow(/YSAERE_ALLOW_SANDBOX/);
  });

  it('accepts a sandbox key when allowed and marks the config', () => {
    const cfg = loadConfig({ YSAERE_API_KEY: 'ysa_test_abc', YSAERE_ALLOW_SANDBOX: '1' });
    expect(cfg.sandbox).toBe(true);
  });

  it('accepts a production key', () => {
    const cfg = loadConfig({ YSAERE_API_KEY: 'ysa_prod_abc' });
    expect(cfg.sandbox).toBe(false);
    expect(cfg.baseUrl).toBe('https://api.ysaere.com');
    expect(cfg.timeoutMs).toBe(30_000);
  });

  it('honors YSAERE_TIMEOUT_MS', () => {
    expect(loadConfig({ YSAERE_API_KEY: 'ysa_prod_a', YSAERE_TIMEOUT_MS: '5000' }).timeoutMs).toBe(5000);
  });

  it('never places the key in the returned baseUrl', () => {
    const cfg = loadConfig({ YSAERE_API_KEY: 'ysa_prod_secret' });
    expect(cfg.baseUrl).not.toContain('secret');
  });
});

describe('redact', () => {
  it('masks api keys so they cannot reach stderr or CI logs', () => {
    expect(redact('invalid key ysa_prod_abc123XYZ here')).toBe('invalid key ysa_prod_*** here');
    expect(redact('ysa_test_zzz and zyv_prod_qqq')).toBe('ysa_test_*** and zyv_prod_***');
  });

  it('leaves ordinary text alone', () => {
    expect(redact('nothing sensitive')).toBe('nothing sensitive');
  });
});

describe('ApiError', () => {
  it('carries status, code and body', () => {
    const e = new ApiError(402, 'insufficient_credits', 'nope', { balance: 3 });
    expect(e.status).toBe(402);
    expect(e.code).toBe('insufficient_credits');
    expect(e.body).toEqual({ balance: 3 });
    expect(e).toBeInstanceOf(Error);
  });
});
