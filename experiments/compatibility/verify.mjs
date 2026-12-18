import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { build, preview } from 'vite'
import { compatibilityFixture } from './fixture.mjs'
import { chromium, expect, firefox, webkit } from '@playwright/test'

await mkdir('dist', { recursive: true })
const outDir = await mkdtemp(join(process.cwd(), 'dist/compatibility-'))
let server
let child
try {
  await build({
    configFile: false,
    build: { outDir, rollupOptions: { input: 'experiments/compatibility/index.html' } },
  })
  server = await preview({
    configFile: false,
    plugins: [compatibilityFixture()],
    build: { outDir },
    preview: { host: '127.0.0.1', port: 0 },
  })
  const engines = process.argv.includes('--firefox') ? [chromium, webkit, firefox] : [chromium, webkit]
  for (const engine of engines) {
    child = await preview({
      configFile: false,
      plugins: [compatibilityFixture()],
      build: { outDir },
      preview: { host: '127.0.0.1' },
    })
    const childOrigin = new URL(child.resolvedUrls.local[0]).origin
    const url = server.resolvedUrls.local[0] + 'experiments/compatibility/index.html'
      + '?catalogOrigin=' + encodeURIComponent(childOrigin)
    const browser = await engine.launch()
    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
      page.on('pageerror', error => console.error(engine.name(), error.message))
      await page.goto(url)
      const frame = page.frameLocator('iframe[title="Workspace"]')
      const childHeading = frame.getByText('Product workspace', { exact: true })
      await childHeading.waitFor()
      assert.equal(await childHeading.evaluate(element => getComputedStyle(element).color), 'rgb(177, 22, 50)')
      assert.equal(await page.getByRole('heading', { name: 'Catalog' })
        .evaluate(element => getComputedStyle(element).color), 'rgb(22, 35, 59)')
      await frame.getByText('Product 01', { exact: true }).click()
      const editor = frame.getByRole('textbox', { name: /name/i })
      await editor.waitFor()
      assert.equal(new URL(page.url()).pathname, '/catalog/products/1')
      const detail = page.url()
      await page.goBack()
      await frame.getByText('Product 01', { exact: true }).waitFor()
      await page.goForward()
      await editor.waitFor()
      await page.reload()
      await editor.waitFor()
      assert.equal(page.url(), detail)
      const deepLink = new URL(detail)
      deepLink.search = '?tag=one&tag=two'
      deepLink.hash = '#details'
      await page.goto(deepLink.href)
      await editor.waitFor()
      await expect.poll(() => page.frames().find(item => item.url().startsWith(childOrigin))?.url())
        .toBe(childOrigin + '/products/1?tag=one&tag=two#details')
      await frame.getByRole('textbox', { name: /name/i }).fill('Updated product')
      const originalFrame = await page.locator('iframe').elementHandle()
      const metadata = frame.getByTestId('metadata-value')
      await expect(metadata).toHaveCSS('color', 'rgb(54, 89, 189)')
      await page.getByRole('button', { name: 'Dark theme' }).click()
      await expect(metadata).toHaveCSS('color', 'rgb(169, 186, 255)')
      await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(18, 18, 18)')
      assert.equal(await originalFrame.evaluate(element => element.isConnected), true)
      await expect(editor).toHaveValue('Updated product')
      await frame.getByRole('combobox', { name: /status/i }).click()
      await frame.getByRole('option', { name: 'Draft' }).click()
      await frame.getByRole('button', { name: 'Product notes' }).click()
      await frame.getByText('Inventory notes').waitFor()
      await frame.getByRole('button', { name: 'Close notes' }).press('Escape')
      await frame.getByText('Inventory notes').waitFor({ state: 'hidden' })
      const picker = frame.getByRole('button', { name: 'Select shared metadata' })
      await picker.click()
      const dialog = page.getByRole('dialog', { name: 'Shared metadata' })
      await dialog.waitFor()
      await dialog.getByRole('button', { name: 'Cancel' }).press('Escape')
      await dialog.waitFor({ state: 'hidden' })
      await expect(picker).toBeFocused()
      await frame.getByText('Metadata: None').waitFor()
      await picker.click()
      await dialog.getByRole('button', { name: 'Summer collection' }).click()
      await frame.getByText('Metadata: Summer collection').waitFor()
      await expect(picker).toBeFocused()
      const write = page.waitForResponse(response => response.request().method() === 'PUT')
      await frame.getByRole('button', { name: 'Save', exact: true }).click()
      const response = await write
      assert.equal(new URL(response.url()).origin, childOrigin)
      assert.equal(response.status(), 200)
      await frame.getByText('Updated product', { exact: true }).waitFor()
      await page.getByRole('status').filter({ hasText: 'Saved Updated product' }).waitFor()
      await page.getByRole('button', { name: 'Overview' }).click()
      await page.getByRole('heading', { name: 'Overview' }).waitFor()
      assert.equal(await page.locator('iframe').count(), 0)
      await page.getByRole('navigation').getByRole('button', { name: 'Catalog' }).click()
      await frame.getByText('Updated product', { exact: true }).waitFor()
      console.log(engine.name(), 'React Admin/MUI edit, select, save and remount passed')
      await page.setViewportSize({ width: 720, height: 900 })
      await page.getByRole('button', { name: 'Menu', exact: true }).click()
      const mobileNav = page.getByRole('navigation', { name: 'Mobile navigation' })
      await mobileNav.getByRole('button', { name: 'Overview' }).click()
      await page.getByRole('heading', { name: 'Overview' }).waitFor()
      await mobileNav.waitFor({ state: 'hidden' })
      await page.setViewportSize({ width: 1440, height: 1000 })
      await page.getByRole('navigation').getByRole('button', { name: 'Catalog' }).click()
      await frame.getByText('Updated product', { exact: true }).click()
      await picker.click()
      await dialog.waitFor()
      await page.goBack()
      await page.goBack()
      await page.getByRole('heading', { name: 'Overview' }).waitFor()
      await dialog.waitFor({ state: 'hidden' })
      assert.equal(await page.locator('iframe').count(), 0)
      const entryRequest = childOrigin + '/experiments/compatibility/index.html?*'
      await page.route(entryRequest, route => route.abort())
      await page.getByRole('navigation').getByRole('button', { name: 'Catalog' }).click()
      const retry = page.getByRole('button', { name: 'Retry catalog' })
      await retry.waitFor()
      await page.unroute(entryRequest)
      await retry.click()
      await frame.getByText('Updated product', { exact: true }).waitFor()
      await expect(frame.getByTestId('metadata-value')).toHaveCount(0)
      console.log(engine.name(), 'connected catalog recovered after an entry failure')
      if (process.argv.includes('--local-only')) continue
      await page.getByRole('navigation').getByRole('button', { name: 'React TodoMVC' }).click()
      const input = frame.getByPlaceholder('What needs to be done?')
      await input.fill('External React task')
      await input.press('Enter')
      const task = frame.getByText('External React task', { exact: true })
      await task.waitFor()
      await frame.locator('.todo-list .toggle').check()
      await frame.getByRole('link', { name: 'Active', exact: true }).click()
      await task.waitFor({ state: 'hidden' })
      await frame.getByRole('link', { name: 'Completed', exact: true }).click()
      await task.waitFor()
      assert.equal(new URL(page.url()).pathname, '/tasks')
      console.log(engine.name(), 'unmodified React TodoMVC add, completion and filters passed')
    } finally {
      await browser.close()
      await child.close()
      child = undefined
    }
  }
} finally {
  await child?.close()
  await server?.close()
  await rm(outDir, { recursive: true, force: true })
}
