import { fetchCloudflare, fetchFirecrawl, fetchTavily, fetchTinyFish } from './fetch.js'
import { nonEmpty, webError } from './http.js'
import { searchFirecrawl, searchTavily, searchTinyFish } from './search.js'

const MAX_TIMEOUT_MS = 2_147_483_647
const STRING_KEYS = ['cloudflareAccountId', 'cloudflareApiToken', 'tinyfishApiKey', 'tavilyApiKey', 'firecrawlApiKey']

export const name = 'searchfetch-lite'
export const inject = ['web']

/** @param {unknown} value @param {string} field @returns {string | undefined} */
function readString(value, field) {
  if (value === undefined) return undefined
  const trimmed = nonEmpty(value)
  if (trimmed === undefined) throw new TypeError(`searchfetch-lite: ${field} must be a non-empty string`)
  return trimmed
}

/** @param {unknown} value @param {string} field @param {number} fallback @param {number} [max] @returns {number} */
function readPositiveNumber(value, field, fallback, max = Infinity) {
  if (value === undefined) return fallback
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || value > max) {
    throw new RangeError(`searchfetch-lite: ${field} must be a positive finite number${max < Infinity ? ` <= ${max}` : ''}`)
  }
  return value
}

/** @param {unknown} [raw] */
function parseConfig(raw = {}) {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new TypeError('searchfetch-lite: config must be an object')
  }
  const obj = /** @type {Record<string, unknown>} */ (raw)
  /** @type {Record<string, any>} */
  const cfg = {
    maxBodyChars: readPositiveNumber(obj.maxBodyChars, 'maxBodyChars', 100_000),
    timeoutMs: readPositiveNumber(obj.timeoutMs, 'timeoutMs', 60_000, MAX_TIMEOUT_MS),
  }
  for (const key of STRING_KEYS) cfg[key] = readString(obj[key], key)
  return cfg
}

/** @param {string} id @param {string} title @param {{ en: string, zh: string }} description @param {'search' | 'fetch'} op @param {() => boolean} available @param {(req: any, signal?: AbortSignal) => Promise<any>} run */
function makeProvider(id, title, description, op, available, run) {
  return {
    id,
    title,
    description,
    available,
    ready: async () => available(),
    async [op](req, signal) {
      if (!available()) throw webError('WEB_PROVIDER_CONFIGURED_UNAVAILABLE', `${title} ${op} provider is not configured`)
      return run(req, signal)
    },
  }
}

/**
 * Register search (TinyFish, Tavily, Firecrawl) and fetch (Cloudflare, TinyFish, Tavily, Firecrawl) providers on `ctx.web`.
 * @param {{ web: { registerSearchProvider(p: any): any, registerFetchProvider(p: any): any } }} ctx
 * @param {Record<string, unknown>} [config]
 */
export function apply(ctx, config) {
  const cfg = parseConfig(config)
  const hasCf = () => Boolean(cfg.cloudflareAccountId && cfg.cloudflareApiToken)
  const hasTinyFish = () => Boolean(cfg.tinyfishApiKey)
  const hasTavily = () => Boolean(cfg.tavilyApiKey)
  const hasFirecrawl = () => Boolean(cfg.firecrawlApiKey)

  ctx.web.registerSearchProvider(makeProvider(
    'tinyfish', 'TinyFish',
    { en: 'Web search via TinyFish TinySearch.', zh: '通过 TinyFish TinySearch 搜索网页。' },
    'search', hasTinyFish, (req, signal) => searchTinyFish(cfg.tinyfishApiKey, cfg.timeoutMs, req, signal),
  ))
  ctx.web.registerSearchProvider(makeProvider(
    'tavily', 'Tavily',
    { en: 'Web search via Tavily Search.', zh: '通过 Tavily Search 搜索网页。' },
    'search', hasTavily, (req, signal) => searchTavily(cfg.tavilyApiKey, cfg.timeoutMs, req, signal),
  ))
  ctx.web.registerSearchProvider(makeProvider(
    'firecrawl', 'Firecrawl',
    { en: 'Web search via Firecrawl Search v2.', zh: '通过 Firecrawl Search v2 搜索网页。' },
    'search', hasFirecrawl, (req, signal) => searchFirecrawl(cfg.firecrawlApiKey, cfg.timeoutMs, req, signal),
  ))

  ctx.web.registerFetchProvider(makeProvider(
    'cloudflare', 'Cloudflare Browser Run',
    { en: 'Headless browser Markdown fetch via Cloudflare Browser Run.', zh: '通过 Cloudflare Browser Run 无头浏览器抓取页面为 Markdown。' },
    'fetch', hasCf, (req, signal) => fetchCloudflare(cfg.cloudflareAccountId, cfg.cloudflareApiToken, cfg.maxBodyChars, cfg.timeoutMs, req, signal),
  ))
  ctx.web.registerFetchProvider(makeProvider(
    'tinyfish', 'TinyFish',
    { en: 'Browser-rendered Markdown fetch via TinyFish TinyFetch.', zh: '通过 TinyFish TinyFetch 抓取页面为 Markdown。' },
    'fetch', hasTinyFish, (req, signal) => fetchTinyFish(cfg.tinyfishApiKey, cfg.maxBodyChars, cfg.timeoutMs, req, signal),
  ))
  ctx.web.registerFetchProvider(makeProvider(
    'tavily', 'Tavily',
    { en: 'Web page content extraction via Tavily Extract.', zh: '通过 Tavily Extract 提取网页正文。' },
    'fetch', hasTavily, (req, signal) => fetchTavily(cfg.tavilyApiKey, cfg.maxBodyChars, cfg.timeoutMs, req, signal),
  ))
  ctx.web.registerFetchProvider(makeProvider(
    'firecrawl', 'Firecrawl',
    { en: 'Browser-rendered Markdown scrape via Firecrawl v2.', zh: '通过 Firecrawl v2 抓取页面为 Markdown。' },
    'fetch', hasFirecrawl, (req, signal) => fetchFirecrawl(cfg.firecrawlApiKey, cfg.maxBodyChars, cfg.timeoutMs, req, signal),
  ))
}
