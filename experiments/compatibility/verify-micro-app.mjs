import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { routerBase, runtimeCheckBase } from './showcase-paths.mjs'

export async function verifyMicroApp(browser, origin, otherOrigin, { strictReplay = false } = {}) {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const iframe = page.getByTitle('Catalog', { exact: true })
  const catalog = iframe.contentFrame()
  const secondary = page.getByTitle('Secondary')
  const secondaryContent = secondary.contentFrame()
  const menu = page.getByRole('navigation', { name: 'Catalog navigation' })
  const detail = '/products/2?tag=one&tag=two#stock'
  const other = '&otherOrigin=' + encodeURIComponent(otherOrigin)
  let releaseSlow

  async function assertRoute(mode, path, heading) {
    await expect(page).toHaveURL(origin + runtimeCheckBase + '/' + mode + path)
    await expect.poll(() => iframe.evaluate(node => node.contentWindow.location.href))
      .toBe(origin + '/frame/micro/' + mode + path)
    await expect(catalog.getByRole('heading', { name: heading, exact: true })).toBeVisible()
  }

  async function traverse(delta) {
    await page.evaluate(delta => history.go(delta), delta)
  }

  try {
    await page.goto(origin + runtimeCheckBase + '/native/products/2?tag=one&tag=two' + other + '#stock')
    await assertRoute('native', '/products/2?tag=one&tag=two' + other + '#stock', 'Product 2')
    await expect(catalog.getByLabel('Theme', { exact: true })).toHaveText('light')
    await expect(catalog.getByLabel('Effect runs')).toHaveText(strictReplay ? '2' : '1')
    await expect(catalog.getByLabel('Locale', { exact: true })).toHaveText('en')
    await expect(secondaryContent.getByLabel('Locale', { exact: true })).toHaveText('en-GB')
    await expect(secondaryContent.getByLabel('Theme', { exact: true })).toHaveText('local-theme')
    const plain = page.getByTitle('Plain').contentFrame()
    await expect(plain.getByRole('heading', { name: 'Plain iframe' })).toBeVisible()
    assert.equal(new URL(page.frames().find(frame => frame.url().includes('/frame/micro/plain')).url()).origin, otherOrigin)
    await secondaryContent.getByRole('button', { name: 'Toggle height' }).click()
    await expect.poll(() => secondary.evaluate(node => node.clientHeight)).toBeGreaterThan(350)
    await secondaryContent.getByRole('button', { name: 'Toggle height' }).click()
    await expect.poll(() => secondary.evaluate(node => node.clientHeight)).toBeLessThan(220)

    const draft = catalog.getByRole('textbox', { name: 'Draft' })
    await draft.fill('Keeping this draft')
    const background = frame => frame.locator('body').evaluate(body => getComputedStyle(body).backgroundColor)
    const originalBackground = await background(catalog)
    const secondaryBackground = await background(secondaryContent)
    await page.getByRole('button', { name: 'Change theme' }).click()
    await expect(catalog.getByLabel('Theme', { exact: true })).toHaveText('dark')
    await expect(secondaryContent.getByLabel('Theme', { exact: true })).toHaveText('local-theme')
    await expect.poll(() => background(catalog)).not.toBe(originalBackground)
    assert.equal(await background(secondaryContent), secondaryBackground)
    await expect(draft).toHaveValue('Keeping this draft')
    await catalog.getByRole('button', { name: 'Save product' }).click()
    await expect(page.getByLabel('Saved count')).toHaveText('1')
    await catalog.getByRole('button', { name: 'Wait for host' }).click()
    await expect(catalog.getByLabel('Request status')).toHaveText('pending')
    await menu.getByRole('button', { name: 'Revoke wait' }).click()
    await expect(catalog.getByLabel('Request status')).toHaveText('ABORTED')
    await expect(page.getByLabel('Call cancelled')).toHaveText('true')

    const initialLength = await page.evaluate(() => history.length)
    await menu.getByRole('button', { name: 'Catalog list' }).click()
    await assertRoute('native', '/products', 'Products')
    assert.equal(await page.evaluate(() => history.length), initialLength + 1)

    await catalog.getByRole('link', { name: 'View product two' }).click()
    await assertRoute('native', detail, 'Product 2')
    await traverse(-1)
    await assertRoute('native', '/products', 'Products')
    await traverse(1)
    await assertRoute('native', detail, 'Product 2')
    await page.reload()
    await assertRoute('native', detail, 'Product 2')
    await menu.getByRole('button', { name: 'Toggle delegate' }).click()
    await menu.getByRole('button', { name: 'Product one' }).click()
    await expect(catalog.getByRole('heading', { name: 'Product 2' })).toBeVisible()
    await menu.getByRole('button', { name: 'Toggle delegate' }).click()
    await assertRoute('native', '/products/1', 'Product 1')
    await menu.getByRole('button', { name: 'Product two' }).click()
    await assertRoute('native', detail, 'Product 2')
    await draft.fill('Hash draft')
    await menu.getByRole('button', { name: 'Product hash' }).click()
    await assertRoute('native', detail.replace('#stock', '#history'), 'Product 2')
    await catalog.getByRole('button', { name: 'Save product' }).click()
    await expect(page.getByLabel('Saved count')).toHaveText('1')
    await expect(draft).toHaveValue('Hash draft')
    await menu.getByRole('button', { name: 'Product two' }).click()
    await assertRoute('native', detail, 'Product 2')
    await menu.getByRole('button', { name: 'Product two' }).click()
    await expect(draft).toHaveValue('Hash draft')

    const slowUrl = origin + '/frame/micro/native/products/1?slow=1'
    const gate = new Promise(resolve => { releaseSlow = resolve })
    await page.route(slowUrl, async route => {
      await gate
      await route.continue().catch(error => {
        if (!route.request().failure()) throw error
      })
    }, { times: 1 })
    const intercepted = page.waitForRequest(slowUrl)
    await menu.getByRole('button', { name: 'Slow product' }).click()
    await intercepted
    const cancelled = page.waitForEvent('requestfailed', { predicate: request => request.url() === slowUrl })
    await menu.getByRole('button', { name: 'Product two' }).click()
    await cancelled
    releaseSlow()
    await assertRoute('native', detail, 'Product 2')
    await expect(draft).toHaveValue('Hash draft')
    await expect(catalog.getByLabel('Theme')).toHaveText('light')
    await catalog.getByRole('button', { name: 'Save product' }).click()
    await expect(page.getByLabel('Saved count')).toHaveText('2')

    await menu.getByRole('button', { name: 'Redirect mismatch' }).click()
    await expect(page.getByRole('alert')).toContainText('NATIVE_ROUTE_UNAVAILABLE')
    await expect(page).toHaveURL(origin + runtimeCheckBase + '/native/redirect')
    await menu.getByRole('button', { name: 'Catalog list' }).click()
    await assertRoute('native', '/products', 'Products')
    await menu.getByRole('button', { name: 'Toggle workspace' }).click()
    await expect(iframe).toHaveCount(0)
    await menu.getByRole('button', { name: 'Toggle workspace' }).click()
    await assertRoute('native', '/products', 'Products')

    await page.goto(origin + runtimeCheckBase + '/controlled' + detail)
    await assertRoute('controlled', detail, 'Product 2')
    await draft.fill('Controlled draft')
    await menu.getByRole('button', { name: 'Catalog list' }).click()
    await assertRoute('controlled', '/products', 'Products')
    await expect(draft).toHaveValue('Controlled draft')
    await catalog.getByRole('link', { name: 'View product two' }).click()
    await assertRoute('controlled', detail, 'Product 2')
    await traverse(-1)
    await assertRoute('controlled', '/products', 'Products')
    await expect(draft).toHaveValue('Controlled draft')
    await menu.getByRole('button', { name: 'Toggle delegate' }).click()
    await expect(catalog.getByRole('heading', { name: 'Products', exact: true })).toBeVisible()
    await menu.getByRole('button', { name: 'Product one' }).click()
    await menu.getByRole('button', { name: 'Toggle delegate' }).click()
    await assertRoute('controlled', '/products/1', 'Product 1')
    await expect(draft).toHaveValue('Controlled draft')

    await page.goto(origin + runtimeCheckBase + '/native-plain' + detail)
    await assertRoute('native-plain', detail, 'Product 2')
    await page.getByRole('button', { name: 'Catalog list' }).click()
    await assertRoute('native-plain', '/products', 'Products')
    await catalog.getByRole('link', { name: 'View product two' }).click()
    await assertRoute('native-plain', detail, 'Product 2')

    await page.goto(origin + runtimeCheckBase + '/shared-state')
    await expect(catalog.getByLabel('Theme', { exact: true })).toHaveText('light')
    await expect(catalog.getByLabel('Locale', { exact: true })).toHaveText('en')
    await draft.fill('Shared state draft')
    const changeTheme = page.getByRole('button', { name: 'Change theme' })
    await changeTheme.click()
    await expect(catalog.getByLabel('Theme', { exact: true })).toHaveText('local-theme')
    await expect(catalog.getByLabel('Locale', { exact: true })).toHaveText('local-locale')
    await expect(draft).toHaveValue('Shared state draft')
    await changeTheme.click()
    await expect(catalog.getByLabel('Theme', { exact: true })).toHaveText('light')
    await expect(draft).toHaveValue('Shared state draft')

    await page.goto(origin + '/frame/micro/native/products')
    await expect(page.getByRole('heading', { name: 'Products' })).toBeVisible()
    await expect(page.getByLabel('Theme')).toHaveText('local-theme')
    await verifyRouterProvider(page, origin, traverse)
    assert.deepEqual(errors, [])
  } catch (error) {
    console.error('MicroApp at', page.url(), 'frames', page.frames().map(frame => frame.url()), 'errors', errors)
    throw error
  } finally {
    releaseSlow?.()
    await page.close()
  }
}

async function verifyRouterProvider(page, origin, traverse) {
  const base = origin + routerBase
  const catalog = page.getByTitle('Router catalog').contentFrame()
  const reports = page.getByTitle('Router reports').contentFrame()
  const router = page.getByLabel('Host router location')
  const state = page.getByLabel('Host router state')
  const detail = '/products/2?tag=one&tag=two#stock'
  await page.goto(base + '/catalog' + detail)
  await expect(catalog.getByRole('heading', { name: 'Product 2', exact: true })).toBeVisible()
  await expect(router).toHaveText('/catalog' + detail)
  await expect(page.getByRole('navigation', { name: 'Feature demos' })).toBeVisible()

  await page.getByRole('link', { name: 'Catalog list' }).click()
  await expect(catalog.getByRole('heading', { name: 'Products', exact: true })).toBeVisible()
  await expect(state).toHaveText('catalog')
  await catalog.getByRole('link', { name: 'View product two' }).click()
  await expect(page).toHaveURL(base + '/catalog' + detail)
  await expect(router).toHaveText('/catalog' + detail)
  await expect(page.getByRole('navigation', { name: 'Feature demos' })).toBeVisible()

  await page.getByRole('link', { name: 'Reports detail' }).click()
  await expect(reports.getByRole('heading', { name: 'Product 2', exact: true })).toBeVisible()
  await expect(reports.getByLabel('Locale', { exact: true })).toHaveText('en-GB')
  await expect(state).toHaveText('reports')
  await catalog.getByRole('heading', { name: 'Product 2', exact: true }).evaluate(async heading => {
    const frame = heading.ownerDocument.defaultView
    frame.history.replaceState(frame.history.state, '', '/frame/micro/native-plain/products/1')
    await new Promise(resolve => frame.requestAnimationFrame(() => frame.requestAnimationFrame(resolve)))
  })
  await expect(page).toHaveURL(base + '/reports' + detail)
  await reports.getByRole('textbox', { name: 'Draft' }).fill('Host router draft')

  await page.getByRole('button', { name: 'Filter reports' }).click()
  await expect(page).toHaveURL(base + '/reports/products?filter=stock#results')
  await expect(reports.getByLabel('Child route')).toHaveText('/products?filter=stock#results')
  await expect(router).toHaveText('/reports/products?filter=stock#results')
  await expect(state).toHaveText('filter')
  await reports.getByRole('link', { name: 'View product two' }).click()
  await expect(page).toHaveURL(base + '/reports' + detail)
  await expect(router).toHaveText('/reports' + detail)
  await expect(reports.getByRole('textbox', { name: 'Draft' })).toHaveValue('Host router draft')

  await traverse(-1)
  await expect(reports.getByRole('heading', { name: 'Products', exact: true })).toBeVisible()
  await expect(router).toHaveText('/reports/products?filter=stock#results')
  await expect(state).toHaveText('filter')
  await traverse(1)
  await expect(reports.getByRole('heading', { name: 'Product 2', exact: true })).toBeVisible()
  await expect(router).toHaveText('/reports' + detail)
  await page.getByRole('link', { name: 'Catalog list' }).click()
  await expect(catalog.getByRole('heading', { name: 'Products', exact: true })).toBeVisible()
  await expect(router).toHaveText('/catalog/products')
}
