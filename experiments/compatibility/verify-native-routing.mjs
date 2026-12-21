import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { nativeCheckBase } from './showcase-paths.mjs'

export async function verifyNativeRouting(browser, origin) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))

  try {
    const hostBase = origin + nativeCheckBase + '/catalog'
    const childBase = origin + '/frame/native/catalog'
    const overview = origin + nativeCheckBase + '/overview'
    const iframe = page.getByTitle('Catalog iframe')
    const child = iframe.contentFrame()
    const product = child.getByRole('link', { name: 'Transit Backpack · Slate', exact: true })
    const name = child.getByRole('textbox', { name: 'Name', exact: true })
    const menu = page.getByRole('navigation', { name: 'Workspace navigation' })
    const length = () => page.evaluate(() => history.length)
    const traverse = direction => page.evaluate(direction => history.go(direction), direction)

    async function expectRoute(path) {
      await expect(page).toHaveURL(hostBase + path)
      await expect.poll(() => iframe.evaluate(node => node.contentWindow.location.href)).toBe(childBase + path)
    }

    await page.goto(overview)
    await expect(iframe).toHaveCount(0)
    await menu.getByRole('button', { name: 'Catalog' }).click()
    await expectRoute('/products')
    await expect(product).toHaveAttribute('href', '/frame/native/catalog/products/1')
    await product.evaluate(() => { window.catalogDocument = 'original' })
    await page.evaluate(() => history.replaceState({ hostScroll: 24 }, ''))
    const baseline = await length()

    await product.click()
    await expectRoute('/products/1')
    await expect(name).toHaveValue('Transit Backpack · Slate')
    assert.equal(await length(), baseline + 1)
    const mirroredState = await page.evaluate(() => history.state)
    assert.ok(mirroredState === null || mirroredState.hostScroll === 24)

    await traverse(-1)
    await expectRoute('/products')
    await expect(product).toBeVisible()
    assert.deepEqual(await page.evaluate(() => history.state), { hostScroll: 24 })
    await traverse(1)
    await expectRoute('/products/1')
    await expect(name).toHaveValue('Transit Backpack · Slate')

    const deepLink = '/products/1?tag=one&tag=two#details'
    await name.evaluate(() => history.replaceState(history.state, '', '?tag=one&tag=two#details'))
    await expectRoute(deepLink)
    assert.equal(await length(), baseline + 1)

    await menu.getByRole('button', { name: 'Overview' }).click()
    await expect(page).toHaveURL(overview)
    await expect(iframe).toBeHidden()
    await expect(iframe).toHaveCount(1)
    await traverse(-1)
    await expectRoute(deepLink)
    await expect(name).toHaveValue('Transit Backpack · Slate')
    assert.equal(await name.evaluate(() => window.catalogDocument), 'original')
    await traverse(-1)
    await expectRoute('/products')
    await expect(product).toBeVisible()
    await traverse(1)
    await expectRoute(deepLink)
    await traverse(1)
    await expect(page).toHaveURL(overview)
    await menu.getByRole('button', { name: 'Catalog' }).click()
    await expectRoute(deepLink)
    await expect(name).toHaveValue('Transit Backpack · Slate')
    assert.equal(await name.evaluate(() => window.catalogDocument), 'original')

    await page.reload()
    await expectRoute(deepLink)
    await expect(name).toHaveValue('Transit Backpack · Slate')
    await expect(iframe).toHaveAttribute('src', childBase + deepLink)

    await page.goto(hostBase + '/products/2?tag=one&tag=two#details')
    await expectRoute('/products/2?tag=one&tag=two#details')
    await expect(name).toHaveValue('Ridge Bottle · Ochre')
    const detailLength = await length()
    await name.evaluate(() => { location.hash = '#next' })
    await expectRoute('/products/2?tag=one&tag=two#next')
    assert.equal(await length(), detailLength + 1)
    await traverse(-1)
    await expectRoute('/products/2?tag=one&tag=two#details')

    const [read] = await Promise.all([
      page.waitForResponse(response => response.url() === origin + '/api/catalog/1' && response.ok()),
      iframe.evaluate((node, url) => node.contentWindow.location.assign(url), childBase + '/products/1'),
    ])
    await expectRoute('/products/1')
    await expect(name).toHaveValue('Transit Backpack · Slate')
    assert.equal(read.request().frame().parentFrame(), page.mainFrame())
    await child.getByRole('link', { name: 'Open in a new tab' }).evaluate(link => link.removeAttribute('target'))
    await child.getByRole('link', { name: 'Open in a new tab' }).click()
    await expectRoute('/products/1?view=details#details')
    assert.deepEqual(errors, [])
    console.log(browser.browserType().name(), 'top history.state after iframe push:', JSON.stringify(mirroredState))
  } catch (error) {
    console.error('Native routing at', page.url(), 'iframe', page.frames().at(-1)?.url(), 'errors', errors)
    throw error
  } finally {
    await page.close()
  }
}
