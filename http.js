/** @param {string} code @param {string} message @param {unknown} [cause] */
export function webError(code, message, cause) {
  return Object.assign(new Error(message, cause === undefined ? undefined : { cause }), { code })
}

/** @param {unknown} value @returns {string | undefined} */
export function nonEmpty(value) {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined
}

/** @param {string} raw @returns {string} */
export function assertFetchUrl(raw) {
  if (typeof raw !== 'string') throw webError('WEB_INVALID_URL', 'URL must be a string')
  let url
  try { url = new URL(raw) } catch (err) { throw webError('WEB_INVALID_URL', `Invalid URL: ${raw}`, err) }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw webError('WEB_INVALID_URL', `Unsupported URL scheme: ${url.protocol}`)
  if (url.username !== '' || url.password !== '') throw webError('WEB_INVALID_URL', 'URL credentials are not allowed')
  return url.href
}

/** @param {string} text @param {number} maxBodyChars */
export function truncateBody(text, maxBodyChars) {
  return text.length <= maxBodyChars ? { content: text, truncated: false } : { content: text.slice(0, maxBodyChars), truncated: true }
}

/** @param {string} raw @returns {string} */
function vendorDetail(raw) {
  try {
    const d = JSON.parse(raw)
    if (Array.isArray(d?.errors) && d.errors.length > 0) {
      const msg = d.errors.map(e => nonEmpty(e?.message) ?? (e?.code !== undefined ? String(e.code) : undefined)).filter(Boolean).join('; ')
      if (msg) return msg
    }
    return nonEmpty(d?.error?.message) ?? nonEmpty(d?.error) ?? nonEmpty(d?.detail?.error)
      ?? nonEmpty(d?.detail?.message) ?? nonEmpty(d?.detail) ?? nonEmpty(d?.message) ?? raw.trim().slice(0, 500)
  } catch { return raw.trim().slice(0, 500) }
}

/** @param {string} label @param {string} url @param {RequestInit} init @param {number} timeoutMs @param {AbortSignal | undefined} signal @returns {Promise<any>} */
export async function requestJson(label, url, init, timeoutMs, signal) {
  if (signal?.aborted) throw webError('WEB_ABORTED', `${label} aborted`, signal.reason)
  const timeoutSignal = AbortSignal.timeout(timeoutMs)
  const combined = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal
  let res, text
  try {
    res = await fetch(url, { ...init, signal: combined })
    text = await res.text()
  } catch (err) {
    if (signal?.aborted) throw webError('WEB_ABORTED', `${label} aborted`, signal.reason ?? err)
    if (timeoutSignal.aborted) throw webError('WEB_FETCH_TIMEOUT', `${label} timed out after ${timeoutMs}ms`, timeoutSignal.reason ?? err)
    throw webError('WEB_PROVIDER_ERROR', `${label} request failed: ${err instanceof Error ? err.message : String(err)}`, err)
  }
  if (!res.ok) {
    const detail = vendorDetail(text)
    throw webError('WEB_PROVIDER_ERROR', `${label} HTTP ${res.status}${detail ? `: ${detail}` : ''}`)
  }
  try { return JSON.parse(text) } catch (err) {
    throw webError('WEB_PROVIDER_ERROR', `${label} returned invalid JSON`, err)
  }
}
