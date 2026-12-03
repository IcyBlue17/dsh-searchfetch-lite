import { assertFetchUrl, nonEmpty, requestJson, truncateBody, webError } from './http.js'

/** @typedef {{ url: string, statusCode: number, body: { kind: 'text', content: string }, truncated: boolean }} WebFetchResult */

/** @param {string} url @param {number} statusCode @param {string} text @param {number} maxBodyChars @returns {WebFetchResult} */
function textResult(url, statusCode, text, maxBodyChars) {
  const { content, truncated } = truncateBody(text, maxBodyChars)
  return { url, statusCode, body: { kind: 'text', content }, truncated }
}

/** @param {string} accountId @param {string} apiToken @param {number} maxBodyChars @param {number} timeoutMs @param {{ url: string }} req @param {AbortSignal | undefined} signal */
export async function fetchCloudflare(accountId, apiToken, maxBodyChars, timeoutMs, req, signal) {
  const targetUrl = assertFetchUrl(req.url)
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/browser-rendering/markdown`
  const data = await requestJson('Cloudflare Browser Run', endpoint, {
    method: 'POST',
    headers: { authorization: `Bearer ${apiToken}`, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ url: targetUrl }),
  }, timeoutMs, signal)
  if (data?.success === false) {
    const msgs = Array.isArray(data.errors)
      ? data.errors.map(e => nonEmpty(e?.message) ?? (e?.code !== undefined ? String(e.code) : undefined)).filter(Boolean).join('; ')
      : ''
    throw webError('WEB_PROVIDER_ERROR', `Cloudflare Browser Run: ${msgs || 'request failed'}`)
  }
  if (typeof data?.result !== 'string') {
    throw webError('WEB_PROVIDER_ERROR', 'Cloudflare Browser Run: missing markdown result')
  }
  return textResult(targetUrl, 200, data.result, maxBodyChars)
}

/** @param {string} apiKey @param {number} maxBodyChars @param {number} timeoutMs @param {{ url: string }} req @param {AbortSignal | undefined} signal */
export async function fetchTinyFish(apiKey, maxBodyChars, timeoutMs, req, signal) {
  const targetUrl = assertFetchUrl(req.url)
  const data = await requestJson('TinyFish fetch', 'https://api.fetch.tinyfish.ai', {
    method: 'POST',
    headers: { 'x-api-key': apiKey, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ urls: [targetUrl], format: 'markdown' }),
  }, timeoutMs, signal)
  const ok = Array.isArray(data?.results) ? data.results[0] : undefined
  if (ok && typeof ok.text === 'string') {
    const finalUrl = nonEmpty(ok.final_url) ?? nonEmpty(ok.url) ?? targetUrl
    const statusCode = Number.isInteger(ok.status) ? ok.status : 200
    return textResult(finalUrl, statusCode, ok.text, maxBodyChars)
  }
  const err = Array.isArray(data?.errors) ? data.errors[0] : undefined
  if (err) {
    const hasStatus = Number.isInteger(err.status)
    const isHttpStatusError = (err.error === 'target_http_error' || err.error === 'page_not_found') && hasStatus
    const detail = nonEmpty(err.message) ?? nonEmpty(err.detail) ?? `${nonEmpty(err.error) ?? 'fetch failed'}${hasStatus ? ` (HTTP ${err.status})` : ''}`
    if (isHttpStatusError) {
      return textResult(nonEmpty(err.final_url) ?? nonEmpty(err.url) ?? targetUrl, err.status, detail, maxBodyChars)
    }
    throw webError('WEB_PROVIDER_ERROR', `TinyFish fetch: ${detail}`)
  }
  throw webError('WEB_PROVIDER_ERROR', 'TinyFish fetch: empty response')
}

/** @param {string} apiKey @param {number} maxBodyChars @param {number} timeoutMs @param {{ url: string }} req @param {AbortSignal | undefined} signal */
export async function fetchTavily(apiKey, maxBodyChars, timeoutMs, req, signal) {
  const targetUrl = assertFetchUrl(req.url)
  const data = await requestJson('Tavily extract', 'https://api.tavily.com/extract', {
    method: 'POST',
    headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ urls: [targetUrl] }),
  }, timeoutMs, signal)
  const failed = Array.isArray(data?.failed_results) ? data.failed_results[0] : undefined
  if (failed) {
    throw webError('WEB_PROVIDER_ERROR', `Tavily extract: ${nonEmpty(failed.error) ?? nonEmpty(failed.message) ?? 'failed'}`)
  }
  const ok = Array.isArray(data?.results) ? data.results[0] : undefined
  if (ok && typeof ok.raw_content === 'string') {
    return textResult(nonEmpty(ok.url) ?? targetUrl, 200, ok.raw_content, maxBodyChars)
  }
  throw webError('WEB_PROVIDER_ERROR', 'Tavily extract: missing raw_content')
}

/** @param {string} apiKey @param {number} maxBodyChars @param {number} timeoutMs @param {{ url: string }} req @param {AbortSignal | undefined} signal */
export async function fetchFirecrawl(apiKey, maxBodyChars, timeoutMs, req, signal) {
  const targetUrl = assertFetchUrl(req.url)
  const data = await requestJson('Firecrawl scrape', 'https://api.firecrawl.dev/v2/scrape', {
    method: 'POST',
    headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ url: targetUrl, formats: ['markdown'] }),
  }, timeoutMs, signal)
  if (data?.success === false) {
    throw webError('WEB_PROVIDER_ERROR', `Firecrawl scrape: ${nonEmpty(data.error) ?? 'request failed'}`)
  }
  const doc = data?.data
  const meta = doc?.metadata
  const content = nonEmpty(doc?.markdown) ?? nonEmpty(meta?.error) ?? (typeof doc?.markdown === 'string' ? '' : undefined)
  if (content === undefined) {
    throw webError('WEB_PROVIDER_ERROR', 'Firecrawl scrape: missing markdown content')
  }
  const statusCode = Number.isInteger(meta?.statusCode) ? meta.statusCode : 200
  const finalUrl = nonEmpty(meta?.url) ?? nonEmpty(meta?.sourceURL) ?? targetUrl
  return textResult(finalUrl, statusCode, content, maxBodyChars)
}
