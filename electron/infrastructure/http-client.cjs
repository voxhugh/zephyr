const { net } = require('electron')
const cfg = require('../config/network.cjs')
const { getAlternateSession } = require('./proxy-manager.cjs')

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function createHttpError(status, useAlt) {
  const via = useAlt ? '（已切换备用网络仍失败）' : ''
  if (status === 403 || status === 429) {
    return new Error(`Steam 拒绝访问 ${status}${via}，可能是网络受限，请稍后重试或更换网络`)
  }
  return new Error(`HTTP ${status}${via}`)
}

function shouldRetry(status, error) {
  if (typeof status === 'number') return status === 408 || status >= 500
  return Boolean(error)
}

/** Performs a GET with a full response-body timeout; retries network errors, 408, and 5xx only. */
async function requestOnce(url, options = {}) {
  const {
    retries = cfg.NETWORK.retryCount,
    headers = {},
    useAlt = false,
    htmlMode = false,
    timeoutMs = cfg.NETWORK.timeoutMs,
  } = options

  let lastResult
  for (let attempt = 0; attempt <= retries; attempt++) {
    lastResult = await new Promise((resolve) => {
      let settled = false
      let timer = null
      const finish = (result) => {
        if (settled) return
        settled = true
        if (timer) clearTimeout(timer)
        resolve(result)
      }

      const reqOptions = {
        method: 'GET',
        url,
        headers: {
          'User-Agent': cfg.HTTP_HEADERS.userAgent,
          'Accept-Language': cfg.HTTP_HEADERS.acceptLanguage,
          Cookie: cfg.HTTP_HEADERS.ageGateCookie,
          ...headers,
        },
      }
      if (useAlt) reqOptions.session = getAlternateSession()

      let req
      try {
        req = net.request(reqOptions)
      } catch (error) {
        finish({ ok: false, err: error })
        return
      }

      timer = setTimeout(() => {
        finish({ ok: false, err: new Error('请求超时') })
        try { req.abort() } catch {}
      }, timeoutMs)

      req.on('response', (response) => {
        const chunks = []
        response.on('data', (chunk) => chunks.push(chunk))
        response.on('error', (error) => finish({ ok: false, status: response.statusCode, err: error }))
        response.on('aborted', () => finish({ ok: false, status: response.statusCode, err: new Error('响应提前中断') }))
        response.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8')
          const status = response.statusCode
          const validBody = raw.trim() && (!htmlMode || /<html|<!doctype/i.test(raw))
          if (status >= 200 && status < 300 && validBody) {
            finish({ ok: true, data: raw, status })
            return
          }
          const error = status >= 200 && status < 300
            ? new Error('响应内容异常')
            : createHttpError(status, useAlt)
          finish({ ok: false, status, err: error })
        })
      })
      req.on('error', (error) => finish({ ok: false, err: error }))
      req.end()
    })

    if (lastResult.ok || attempt >= retries || !shouldRetry(lastResult.status, lastResult.err)) {
      return lastResult
    }
    await delay(cfg.NETWORK.retryBaseDelayMs * (attempt + 1))
  }
  return lastResult
}

async function requestWithFallback(url, options = {}) {
  const primary = await requestOnce(url, options)
  // 429 means throttling and 3xx is a redirect, neither is fixed by switching network.
  if (primary.ok || primary.status === 429 || (primary.status >= 300 && primary.status < 400)) return primary
  const alternate = await requestOnce(url, { ...options, retries: 0, useAlt: true })
  return alternate.ok ? alternate : { ...alternate, err: alternate.err || primary.err }
}

async function getJSON(url, options = {}) {
  const result = await requestWithFallback(url, options)
  if (!result.ok) throw result.err || new Error('网络请求失败')
  try {
    return JSON.parse(result.data)
  } catch (error) {
    throw new Error(`JSON 解析失败: ${url} - ${error.message}`)
  }
}

async function getText(url, options = {}) {
  const result = await requestWithFallback(url, { ...options, htmlMode: true })
  if (!result.ok) throw result.err || new Error('网络请求失败')
  return result.data
}

module.exports = { requestOnce, requestWithFallback, getJSON, getText, shouldRetry }
