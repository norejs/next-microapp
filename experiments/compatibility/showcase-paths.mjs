export const showcaseBase = '/showcase'
export const catalogBase = showcaseBase + '/catalog'
export const catalogOverview = catalogBase + '/overview'
export const catalogTasks = catalogBase + '/tasks'
export const catalogExternal = catalogBase + '/external-tasks'
export const routerBase = showcaseBase + '/router'
export const routingBase = showcaseBase + '/routing'
export const controlledBase = showcaseBase + '/controlled'
export const runtimeCheckBase = showcaseBase + '/checks/runtime'
export const nativeCheckBase = showcaseBase + '/checks/native'

export function previousShowcasePath(pathname) {
  if (pathname === '/' || pathname === '/experiments/compatibility/index.html') return showcaseBase
  if (pathname === showcaseBase || pathname === showcaseBase + '/') return catalogBase + '/products'
  if (pathname === '/overview') return catalogOverview
  if (pathname === '/tasks') return catalogTasks
  if (pathname === '/external-tasks') return catalogExternal
  for (const [from, to] of [
    ['/catalog', catalogBase],
    ['/micro/router', routerBase],
    ['/micro/native-plain', routingBase],
    ['/micro/native', routingBase],
    ['/micro/controlled', controlledBase],
    ['/micro/shared-state', showcaseBase + '/bridge'],
    ['/native/catalog', routingBase],
    ['/native/overview', routingBase],
  ]) {
    if (pathname === from || pathname.startsWith(from + '/')) return to + pathname.slice(from.length)
  }
  return null
}
