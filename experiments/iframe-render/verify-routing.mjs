import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { chromium, webkit } from 'playwright'
import { createPathnameController } from '@norejs/next-microapp/router'
import { detailPath, listPath } from './routes.js'

function verifyPathnameController() {
  const browser = new EventTarget()
  browser.location = new URL('https://admin.example.test/catalog')
  browser.history = {
    pushState(_state, _unused, path) {
      browser.location = new URL(path, browser.location.href)
    },
  }
  const routing = createPathnameController(browser)
  const catalog = routing.delegate({ base: '/catalog', fallback: listPath })
  const inventory = routing.delegate({ base: '/catalog/inventory' })
  const unsubscribe = routing.subscribe(() => {})
  try {
    assert.equal(catalog.childPath(routing.getSnapshot()), listPath)
    assert.equal(catalog.childPath({ path: '/catalogue/items' }), null)
    const intent = { action: 'push', hostEpoch: routing.getSnapshot().epoch }
    assert.equal(catalog.onNavigate('/%252e%252e', intent), false)
    assert.equal(catalog.onNavigate('//elsewhere.example', intent), false)
    assert.equal(catalog.onNavigate('/inventory/sku-101', intent), false)
    assert.equal(catalog.onNavigate(detailPath, intent), detailPath)

    browser.location = new URL('https://admin.example.test/catalog/inventory/sku-101')
    browser.dispatchEvent(new Event('popstate'))
    assert.equal(catalog.childPath(routing.getSnapshot()), null)
    assert.equal(inventory.childPath(routing.getSnapshot()), '/sku-101')

    assert.equal(routing.navigate('/catalog'), true)
    assert.equal(catalog.onNavigate(detailPath, intent), false)
    assert.equal(browser.location.pathname, '/catalog')
  } finally {
    unsubscribe()
  }
}

export async function verifyRouting(origin) {
  verifyPathnameController()
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch()
    try {
      for (const mode of ['message', 'portal']) {
        const page = await browser.newPage()
        try {
          const errors = []
          page.on('pageerror', error => errors.push(error.message))
          const url = path => origin + '/apps/' + mode + path
          const child = page.frameLocator('iframe')
          const list = child.getByRole('heading', { name: '商品列表' })
          const detail = child.getByRole('heading', { name: '商品详情 · sku-101' })

          async function expectDetails() {
            await expect(page).toHaveURL(url(detailPath))
            await expect(detail).toBeVisible()
            await expect(child.locator('#details')).toHaveText('标签 one、two 锚点 #details')
            assert.deepEqual(await detail.evaluate(() => [
              location.pathname,
              new URLSearchParams(location.search).getAll('tag'),
              location.hash,
            ]), ['/frame/' + mode + '/items/sku-101', ['one', 'two'], '#details'])
          }

          await page.goto(url('/items'))
          await expect(list).toBeVisible()
          const historyLength = await page.evaluate(() => history.length)
          await list.evaluate(() => { window.probeDocument = 'mounted' })
          const link = child.getByRole('link', { name: '打开商品详情' })
          await expect(link).toHaveAttribute('href', url(detailPath))
          await link.click()
          await expectDetails()
          assert.equal(await page.evaluate(() => history.length), historyLength + 1)
          assert.equal(await detail.evaluate(() => window.probeDocument), 'mounted')

          await page.goBack()
          await expect(page).toHaveURL(url('/items'))
          await expect(list).toBeVisible()
          assert.equal(await list.evaluate(() => window.probeDocument), 'mounted')
          await page.goForward()
          await expectDetails()
          assert.equal(await detail.evaluate(() => window.probeDocument), 'mounted')
          assert.equal(await page.evaluate(() => history.length), historyLength + 1)

          await page.reload()
          await expectDetails()
          await page.getByRole('button', { name: '宿主概览' }).click()
          await expect(page).toHaveURL(origin + '/overview')
          await expect(page.locator('iframe')).toHaveCount(0)
          await page.goBack()
          await expectDetails()
          await page.goForward()
          await expect(page).toHaveURL(origin + '/overview')
          await expect(page.locator('iframe')).toHaveCount(0)

          await page.goto(url(detailPath))
          await expectDetails()
          await child.getByRole('link', { name: '返回商品列表' }).click()
          await expect(page).toHaveURL(url('/items'))
          await expect(list).toBeVisible()
          await page.goBack()
          await expectDetails()

          await page.goto(url(listPath))
          await expect(list).toBeVisible()
          const beforeRedirect = await page.evaluate(() => history.length)
          await child.getByRole('button', { name: '打开最新商品' }).click()
          await expectDetails()
          assert.equal(await page.evaluate(() => history.length), beforeRedirect + 1)
          await child.getByRole('button', { name: '返回上一步' }).click()
          await expect(page).toHaveURL(url(listPath))
          await expect(list).toBeVisible()
          await page.goForward()
          await expectDetails()
          await child.getByRole('button', { name: '替换为列表' }).click()
          await expect(page).toHaveURL(url(listPath))
          await expect(list).toBeVisible()
          assert.equal(await page.evaluate(() => history.length), beforeRedirect + 1)

          await expect(child.locator('#shared-locale')).toHaveText('zh-CN')
          await list.evaluate(() => { window.probeDocument = 'shared-state' })
          await page.getByRole('button', { name: '切换共享语言' }).click()
          await expect(child.locator('#shared-locale')).toHaveText('en-US')
          assert.equal(await list.evaluate(() => window.probeDocument), 'shared-state')
          assert.deepEqual(errors, [])
          console.log(engine.name(), mode, 'routing passed')
        } finally {
          await page.close()
        }
      }
      const standalone = await browser.newPage()
      try {
        await standalone.goto(origin + '/frame/portal' + listPath)
        await standalone.getByRole('link', { name: '打开商品详情' }).click()
        await expect(standalone).toHaveURL(origin + '/frame/portal' + detailPath)
        await expect(standalone.getByRole('heading', { name: '商品详情 · sku-101' })).toBeVisible()
      } finally {
        await standalone.close()
      }
    } finally {
      await browser.close()
    }
  }
}
