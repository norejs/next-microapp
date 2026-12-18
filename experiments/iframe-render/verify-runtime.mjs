import assert from 'node:assert/strict'
import { chromium, expect, webkit } from '@playwright/test'

export async function verifyRuntime(origin) {
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch()
    try {
      const page = await browser.newPage()
      const errors = []
      page.on('pageerror', error => errors.push(error.message))
      await page.goto(origin + '/runtime')
      const a = page.frameLocator('iframe[title=A]')
      const b = page.frameLocator('iframe[title=B]')
      await expect(a.locator('output')).toHaveText('ready en A-only')
      await expect(b.locator('output')).toHaveText('ready en -')
      await page.getByRole('button', { name: 'Update locale' }).click()
      await expect(a.locator('output')).toHaveText('ready zh -')
      await expect(b.locator('output')).toHaveText('ready zh -')
      await Promise.all([a.getByRole('button', { name: 'Echo' }).click(),
        b.getByRole('button', { name: 'Echo' }).click()])
      await expect(a.locator('span[role=status]')).toHaveText('A:reply')
      await expect(b.locator('span[role=status]')).toHaveText('B:reply')
      await a.getByRole('button', { name: 'Time out' }).click()
      await expect(a.locator('span[role=status]')).toHaveText('TIMEOUT')
      await expect(page.getByText('Aborted 1')).toBeVisible()

      await page.goto(origin + '/runtime?case=recovery')
      await expect(page.getByText('Plain loaded')).toBeVisible()
      await expect(page.getByRole('alert')).toContainText('TIMEOUT', { timeout: 6000 })
      await page.locator('iframe[title=Recovery]').evaluate(node => { window.oldAttempt = node })
      await page.getByRole('button', { name: 'Enable SDK' }).click()
      await page.getByRole('button', { name: 'Retry' }).click()
      await expect(page.frameLocator('iframe[title=Recovery]').locator('output')).toHaveText('ready - -')
      assert.equal(await page.locator('iframe[title=Recovery]')
        .evaluate(node => node === window.oldAttempt), false)

      await page.goto(origin + '/runtime?case=portal')
      await a.getByRole('button', { name: 'Open portal-A' }).click()
      await b.getByRole('button', { name: 'Open portal-B' }).click()
      await expect(page.getByText('portal-A', { exact: true })).toBeVisible()
      await expect(page.getByText('portal-B', { exact: true })).toBeVisible()
      await expect(page.getByText('portal-B', { exact: true })).toHaveCSS('color', 'rgb(0, 120, 80)')
      await page.getByRole('button', { name: 'Toggle outlet' }).click()
      await expect(b.getByText('Waiting for outlet')).toBeVisible()
      await expect(page.getByText('portal-B', { exact: true })).toHaveCount(0)
      await page.getByRole('button', { name: 'Toggle outlet' }).click()
      await expect(page.getByText('portal-A', { exact: true })).toBeVisible()
      await expect(page.getByText('portal-B', { exact: true })).toBeVisible()
      await a.locator('output').evaluate(() => location.reload())
      await expect(a.getByRole('button', { name: 'Open portal-A' })).toBeVisible()
      await expect(page.getByText('portal-A', { exact: true })).toHaveCount(0)
      await a.getByRole('button', { name: 'Open portal-A' }).click()
      await expect(page.getByText('portal-A', { exact: true })).toBeVisible()
      await page.getByRole('button', { name: 'Remove A' }).click()
      await expect(page.getByText('portal-A', { exact: true })).toHaveCount(0)
      await expect(page.getByText('portal-B', { exact: true })).toBeVisible()
      assert.deepEqual(errors, [])
      console.log(engine.name(), 'runtime passed: shared state, RPC timeout, plain, retry, scoped portals')
    } finally {
      await browser.close()
    }
  }
}
