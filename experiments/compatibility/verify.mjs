import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { build, preview } from 'vite'
import { chromium, webkit } from '@playwright/test'

await mkdir('dist', { recursive: true })
const outDir = await mkdtemp(join(process.cwd(), 'dist/compatibility-'))
let server
try {
  await build({
    configFile: false,
    build: { outDir, rollupOptions: { input: 'experiments/compatibility/index.html' } },
  })
  server = await preview({
    configFile: false,
    build: { outDir },
    preview: { host: '127.0.0.1', port: 0 },
  })
  const url = server.resolvedUrls.local[0] + 'experiments/compatibility/index.html'
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch()
    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
      page.on('pageerror', error => console.error(engine.name(), error.message))
      await page.goto(url)
      const frame = page.frameLocator('iframe[title="Workspace"]')
      await frame.getByText('Product 01', { exact: true }).click()
      await frame.getByRole('textbox', { name: /name/i }).fill('Updated product')
      await frame.getByRole('combobox', { name: /status/i }).click()
      await frame.getByRole('option', { name: 'Draft' }).click()
      await frame.getByRole('button', { name: 'Save', exact: true }).click()
      await frame.getByText('Updated product', { exact: true }).waitFor()
      assert.equal(page.url(), url)
      await page.getByRole('button', { name: 'Overview' }).click()
      await page.getByRole('heading', { name: 'Overview' }).waitFor()
      assert.equal(await page.locator('iframe').count(), 0)
      await page.getByRole('button', { name: 'Catalog' }).click()
      await frame.getByText('Product 01', { exact: true }).waitFor()
      console.log(engine.name(), 'React Admin/MUI edit, select, save and remount passed')
      if (process.argv.includes('--local-only')) continue
      await page.getByRole('button', { name: 'React TodoMVC' }).click()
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
      assert.equal(page.url(), url)
      console.log(engine.name(), 'unmodified React TodoMVC add, completion and filters passed')
    } finally {
      await browser.close()
    }
  }
} finally {
  await server?.close()
  await rm(outDir, { recursive: true, force: true })
}
