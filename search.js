import { nonEmpty, requestJson, webError } from './http.js'

/** @typedef {{ url: string, title?: string, snippet?: string, publishedAt?: string }} WebSearchSource */
/** @typedef {{ sources: WebSearchSource[], truncated: false }} WebSearchResult */

/** @param {unknown} raw @returns {string | undefined} */
function httpUrl(raw) {
  if (typeof raw !== 'string') return undefined
  const trimmed = raw.trim()
  try {
    const u = new URL(trimmed)
    return u.protocol === 'http:' || u.protocol === 'https:' ? trimmed : undefined
  } catch { return undefined }
}

/** @param {unknown[]} items @param {(item: any) => { url?: unknown, title?: unknown, snippet?: unknown, publishedAt?: unknown }} pick @returns {WebSearchResult} */
function mapSources(items, pick) {
  /** @type {WebSearchSource[]} */
  const sources = []
  for (const item of items) {
    if (!item || typeof item !== 'object') continue
    const f = pick(item)
    const url = httpUrl(f.url)
    if (!url) continue
    /** @type {WebSearchSource} */
    const source = { url }
    const title = nonEmpty(f.title)
    const snippet = nonEmpty(f.snippet)
    const publishedAt = nonEmpty(f.publishedAt)
    if (title !== undefined) source.title = title
    if (snippet !== undefined) source.snippet = snippet
    if (publishedAt !== undefined) source.publishedAt = publishedAt
    sources.push(source)
  }
  return { sources, truncated: false }
}

/** @param {number | undefined} n @param {number} max */
function clampLimit(n, max) {
  return typeof n === 'number' && Number.isFinite(n) && n >= 1 ? Math.min(Math.trunc(n), max) : undefined
}

/** @param {string} apiKey @param {number} timeoutMs @param {{ query: string, maxResults?: number }} req @param {AbortSignal | undefined} signal */
export async function searchTinyFish(apiKey, timeoutMs, req, signal) {
  const url = `https://api.search.tinyfish.ai?query=${encodeURIComponent(req.query)}`
  const data = await requestJson('TinyFish search', url, {
    method: 'GET',
    headers: { 'x-api-key': apiKey, accept: 'application/json' },
  }, timeoutMs, signal)
  const items = Array.isArray(data?.results) ? data.results : []
  return mapSources(items, r => ({ url: r.url, title: r.title, snippet: r.snippet, publishedAt: r.date }))
}

/** @param {string} apiKey @param {number} timeoutMs @param {{ query: string, maxResults?: number }} req @param {AbortSignal | undefined} signal */
export async function searchTavily(apiKey, timeoutMs, req, signal) {
  const maxResults = clampLimit(req.maxResults, 20)
  const body = { query: req.query, search_depth: 'basic', ...(maxResults !== undefined ? { max_results: maxResults } : {}) }
  const data = await requestJson('Tavily search', 'https://api.tavily.com/search', {
    method: 'POST',
    headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify(body),
  }, timeoutMs, signal)
  const items = Array.isArray(data?.results) ? data.results : []
  return mapSources(items, r => ({ url: r.url, title: r.title, snippet: r.content, publishedAt: r.published_date }))
}

/** @param {string} apiKey @param {number} timeoutMs @param {{ query: string, maxResults?: number }} req @param {AbortSignal | undefined} signal */
export async function searchFirecrawl(apiKey, timeoutMs, req, signal) {
  const limit = clampLimit(req.maxResults, 100)
  const body = { query: req.query, ...(limit !== undefined ? { limit } : {}) }
  const data = await requestJson('Firecrawl search', 'https://api.firecrawl.dev/v2/search', {
    method: 'POST',
    headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify(body),
  }, timeoutMs, signal)
  if (data?.success === false) {
    throw webError('WEB_PROVIDER_ERROR', `Firecrawl search: ${nonEmpty(data.error) ?? 'request failed'}`)
  }
  const items = Array.isArray(data?.data?.web) ? data.data.web : Array.isArray(data?.data) ? data.data : []
  return mapSources(items, r => ({ url: r.url, title: r.title, snippet: r.description }))
}
