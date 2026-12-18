export const listPath = '/items'
export const detailPath = '/items/sku-101?tag=one&tag=two#details'

export function childPath(value) {
  return typeof value === 'string'
    && /^\/items(?:\/[a-z0-9-]+)?(?:\?[^#]*)?(?:#.*)?$/.test(value)
    ? value : null
}

export function readRoute(url, prefix) {
  const match = new RegExp('^/' + prefix + '/(message|portal)(/items(?:/[a-z0-9-]+)?)?$').exec(url.pathname)
  return match ? { mode: match[1], path: (match[2] ?? listPath) + url.search + url.hash } : null
}

export function hostPath({ mode, path }) {
  return mode === 'home' ? '/overview' : '/apps/' + mode + path
}
