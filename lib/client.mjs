import { readFileSync } from 'node:fs';

// CLI version for server-side attribution — read from package.json (drift-proof).
const CLI_VERSION = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
).version;
export const CLI_CLIENT_TAG = `cli/${CLI_VERSION}`;

export class ApiError extends Error {
  /**
   * @param {number} status
   * @param {string} code
   * @param {string} message
   * @param {unknown} [body]
   */
  constructor(status, code, message, body) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.body = body;
  }
}

const DEFAULT_BASE_URL = 'https://api.ysaere.com';
const LOOPBACK = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);
const DEFAULT_TIMEOUT_MS = 30_000;
const DEFAULT_MAX_RETRIES = 3;

/**
 * HTTP header names are case-insensitive, so an `idempotency-key` in any casing
 * must enable the safe-retry path. Exact-case matching silently disabled
 * retries for correct callers.
 * @param {Record<string,string>} [headers]
 */
export function hasIdempotencyKey(headers) {
  if (!headers) return false;
  return Object.keys(headers).some((k) => k.toLowerCase() === 'idempotency-key');
}

/** Redact anything that looks like an API key before it reaches stderr or CI logs. */
export function redact(text) {
  return String(text ?? '').replace(/\b(ysa|zyv)_(prod|test|oa)_[A-Za-z0-9_-]+/g, '$1_$2_***');
}

/**
 * Base URL only — for public (no-auth) endpoints like /v1/pricing.
 * Rejects plain HTTP to a non-loopback host: the API key rides in the
 * Authorization header, so http:// to an arbitrary host hands a live
 * credential to that host and to anyone on the wire.
 * @param {Record<string, string|undefined>} [env]
 */
export function loadBaseUrl(env = process.env) {
  // `||` not `??` — an exported-but-empty env var is '' and would otherwise
  // yield relative URLs ("Failed to parse URL from /v1/account/balance").
  const raw = (env.YSAERE_API_URL || env.YSA_API_URL || DEFAULT_BASE_URL).trim().replace(/\/+$/, '');
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`Invalid YSAERE_API_URL: ${JSON.stringify(raw)}`);
  }
  const allowInsecure =
    env.YSAERE_ALLOW_INSECURE_BASE_URL === '1' || env.YSAERE_ALLOW_INSECURE_BASE_URL === 'true';
  if (url.protocol !== 'https:' && !LOOPBACK.has(url.hostname) && !allowInsecure) {
    throw new Error(
      `Refusing to send your API key over ${url.protocol}// to ${url.hostname}. `
      + 'Use https://, or set YSAERE_ALLOW_INSECURE_BASE_URL=1 for a local dev server.',
    );
  }
  // Tolerate a pasted "/v1" base so paths don't become /v1/v1/...
  return raw.replace(/\/v1$/, '');
}

export function loadConfig(env = process.env) {
  const apiKey = (env.YSAERE_API_KEY ?? env.YSA_API_KEY ?? '').trim();
  if (!apiKey) {
    throw new Error(
      'Missing YSAERE_API_KEY. Create a production key at https://app.ysaere.com/developer/keys',
    );
  }
  const sandbox = apiKey.startsWith('ysa_test_') || apiKey.startsWith('zyv_test_');
  const allowSandbox = env.YSAERE_ALLOW_SANDBOX === '1' || env.YSAERE_ALLOW_SANDBOX === 'true';
  if (sandbox && !allowSandbox) {
    throw new Error(
      'Sandbox/test keys need YSAERE_ALLOW_SANDBOX=1 (API returns mock runs; no credits). Or use ysa_prod_*.',
    );
  }
  const baseUrl = loadBaseUrl(env);
  const timeoutMs = Number(env.YSAERE_TIMEOUT_MS) > 0 ? Number(env.YSAERE_TIMEOUT_MS) : DEFAULT_TIMEOUT_MS;
  return { apiKey, baseUrl, sandbox, timeoutMs };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Exponential backoff with full jitter, capped at 8s. */
const backoffMs = (attempt) => Math.floor(Math.random() * Math.min(8_000, 250 * 2 ** attempt));

function retryAfterMs(res) {
  const raw = res.headers.get('retry-after');
  if (!raw) return null;
  const secs = Number(raw);
  if (Number.isFinite(secs)) return Math.max(0, secs * 1000);
  const at = Date.parse(raw);
  return Number.isFinite(at) ? Math.max(0, at - Date.now()) : null;
}

/**
 * One HTTP path for both authed and public calls, with a hard per-request
 * timeout and bounded retry on transient failures.
 *
 * Retries only requests that cannot double-charge: GETs, plus POSTs carrying an
 * Idempotency-Key. A bare POST starts a paid run and is never replayed.
 *
 * @template T
 * @param {{ baseUrl: string, apiKey?: string, timeoutMs?: number }} cfg
 * @param {'GET'|'POST'} method
 * @param {string} path
 * @param {unknown} [body]
 * @param {{ headers?: Record<string,string>, maxRetries?: number }} [opts]
 * @returns {Promise<T>}
 */
async function httpCall(cfg, method, path, body, opts = {}) {
  const url = `${cfg.baseUrl}${path.startsWith('/') ? path : `/${path}`}`;
  const timeoutMs = cfg.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxRetries = opts.maxRetries ?? DEFAULT_MAX_RETRIES;
  const headers = {
    accept: 'application/json',
    'x-ysaere-client': CLI_CLIENT_TAG,
    ...(cfg.apiKey ? { authorization: `Bearer ${cfg.apiKey}` } : {}),
    ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
    ...(opts.headers ?? {}),
  };
  const idempotent = method === 'GET' || hasIdempotencyKey(headers);

  for (let attempt = 0; ; ) {
    let res;
    try {
      res = await fetch(url, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        // Node's fetch has NO default timeout — without this a stalled socket
        // hangs forever, which also defeats the CLI's own --timeout flag.
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      const isTimeout = err?.name === 'TimeoutError' || err?.name === 'AbortError';
      if (idempotent && attempt < maxRetries) {
        await sleep(backoffMs(attempt));
        attempt++;
        continue;
      }
      if (isTimeout) {
        throw new ApiError(0, 'timeout', `Request timed out after ${timeoutMs}ms`);
      }
      throw err;
    }

    const text = await res.text();
    let json = null;
    if (text) {
      try {
        json = JSON.parse(text);
      } catch {
        if (res.ok) {
          throw new ApiError(res.status, 'invalid_json', `Non-JSON response (${res.status})`);
        }
        json = null; // proxy/edge error page — keep it retryable
      }
    }

    if (!res.ok) {
      if ((res.status === 429 || res.status >= 500) && idempotent && attempt < maxRetries) {
        await sleep(retryAfterMs(res) ?? backoffMs(attempt));
        attempt++;
        continue;
      }
      const errObj = json?.error;
      throw new ApiError(
        res.status,
        errObj?.code ?? 'http_error',
        redact(errObj?.message ?? `HTTP ${res.status}`),
        json,
      );
    }

    return /** @type {T} */ (json);
  }
}

/**
 * @template T
 * @param {{ apiKey: string, baseUrl: string, timeoutMs?: number }} cfg
 * @param {'GET'|'POST'} method
 * @param {string} path
 * @param {unknown} [body]
 * @param {{ headers?: Record<string,string> }} [opts]
 * @returns {Promise<T>}
 */
export async function apiCall(cfg, method, path, body, opts) {
  return httpCall(cfg, method, path, body, opts);
}

/**
 * Public GET (no API key) — pricing catalog, OpenAPI, etc.
 * @template T
 * @param {string} path
 * @param {Record<string, string|undefined>} [env]
 * @returns {Promise<T>}
 */
export async function publicGet(path, env = process.env) {
  return httpCall({ baseUrl: loadBaseUrl(env) }, 'GET', path);
}
