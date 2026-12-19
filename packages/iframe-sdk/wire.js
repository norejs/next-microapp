export const protocol = 'minister:iframe'
export const version = 1
export const disposeEvent = 'minister:iframe:dispose'

export function token() {
  return Array.from(globalThis.crypto.getRandomValues(new Uint32Array(4))).join('-')
}

export function httpUrl(value, base) {
  const url = new URL(value, base)
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new TypeError('Expected an HTTP(S) URL')
  }
  return url
}

export function httpOrigin(url, base) {
  return httpUrl(url, base).origin
}

export function isToken(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 128
}

export function isRevision(value) {
  return Number.isSafeInteger(value) && value >= 0
}

export function isRequestId(value) {
  return isRevision(value) && value > 0
}

export function isName(value) {
  return typeof value === 'string' && value.length > 0
}

export function send(target, origin, message) {
  target.postMessage({ ...message, protocol, version }, origin)
}

export function receive(event, target, origin) {
  if (!target || event.source !== target || event.origin !== origin) return
  const message = event.data
  if (message?.protocol === protocol && isName(message.type) && isRequestId(message.version)) return message
}

export function duration(value, fallback) {
  return Number.isFinite(value) && value > 0 ? Math.min(Math.ceil(value), 2_147_483_647) : fallback
}

export function error(code, message = code) {
  return Object.assign(new Error(message), { code })
}

export function isRoute(path) {
  if (typeof path !== 'string' || !/^\/(?!\/)/.test(path) || /[\\\u0000-\u001f\u007f]/.test(path)) {
    return false
  }
  const pathname = path.split(/[?#]/, 1)[0]
  return pathname.split('/').every(segment => {
    // Validate the encoded path separately so query/hash values remain opaque.
    let current = segment
    while (/%25/i.test(current)) current = current.replace(/%25/gi, '%')
    return !/%(?:2f|5c|[01][0-9a-f]|7f)/i.test(current)
      && !/^(?:\.|%2e){1,2}$/i.test(current)
  })
}

export function requirePathname(path, label) {
  if (!isRoute(path) || path.includes('?') || path.includes('#')
    || new URL(path, 'https://minister.invalid').pathname !== path) {
    throw new TypeError(label + ' must be an app-relative pathname')
  }
}

export function isRouteState(route) {
  return route && (route.path === null || isRoute(route.path))
    && isRevision(route.revision) && isRevision(route.epoch)
    && ['push', 'replace', 'pop'].includes(route.action)
    && (route.id === undefined || isRequestId(route.id))
}

function freezeJson(value) {
  if (value !== null && typeof value === 'object') {
    for (const entry of Object.values(value)) freezeJson(entry)
    Object.freeze(value)
  }
  return value
}

function validateJson(value, ancestors) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean'
    || (typeof value === 'number' && Number.isFinite(value))) return
  const array = Array.isArray(value)
  const prototype = typeof value === 'object' ? Object.getPrototypeOf(value) : null
  if (typeof value !== 'object' || (!array && prototype !== Object.prototype && prototype !== null)
    || ancestors.has(value)) throw new TypeError('Shared state must contain only JSON values')
  ancestors.add(value)
  if (array) {
    for (const item of value) validateJson(item, ancestors)
  } else {
    for (const item of Object.values(value)) validateJson(item, ancestors)
  }
  ancestors.delete(value)
}

export const emptyState = Object.freeze({})

export function stateProjection(value = emptyState) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError('Shared state projection must be a JSON object')
  }
  validateJson(value, new Set())
  const json = JSON.stringify(value)
  return { json, value: freezeJson(JSON.parse(json)) }
}
