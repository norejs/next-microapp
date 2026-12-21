import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { build, preview } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import { compatibilityFixture } from './fixture.mjs'
import { verifyNativeRouting } from './verify-native-routing.mjs'
import { verifyMFrame } from './verify-mframe.mjs'
import { verifyShowcase } from './verify-showcase.mjs'
import { catalogBase, catalogExternal } from './showcase-paths.mjs'
import { chromium, expect, firefox, webkit } from '@playwright/test'

await mkdir('dist', { recursive: true })
const outDir = await mkdtemp(join(process.cwd(), 'dist/compatibility-'))
let server
let child
const strictReplay = process.argv.includes('--react-development')
const mframeOnly = process.argv.includes('--mframe-only') || process.argv.includes('--micro-only')
if (strictReplay) process.env.NODE_ENV = 'development'
try {
  await build({
    configFile: false,
    plugins: [tailwindcss()],
    logLevel: 'error',
    publicDir: 'experiments/compatibility/public',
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
      preview: { host: '127.0.0.1', port: 0 },
    })
    const childOrigin = new URL(child.resolvedUrls.local[0]).origin
    const url = new URL(server.resolvedUrls.local[0]).origin + catalogBase + '/products'
      + '?catalogOrigin=' + encodeURIComponent(childOrigin)
    const childEntry = childOrigin + '/frame/catalog/' + Buffer.from(new URL(url).origin).toString('base64url')
    const browser = await engine.launch()
    try {
      if (!process.argv.includes('--native-only') && !mframeOnly) {
        await verifyShowcase(browser, new URL(url).origin)
        console.log(engine.name(), 'showcase interactions and SDK examples passed')
      }
      if (process.argv.includes('--showcase-only')) continue
      if (!process.argv.includes('--native-only')) {
        await verifyMFrame(browser, new URL(url).origin, childOrigin, { strictReplay })
        console.log(engine.name(), 'MFrame integration, native and controlled routing, scope, height and cleanup passed')
      }
      if (mframeOnly) continue
      await verifyNativeRouting(browser, new URL(url).origin)
      console.log(engine.name(), 'native iframe routing passed: push, replace, query/hash, history, reload and menu retention')
      if (process.argv.includes('--native-only')) continue
      const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
      page.on('pageerror', error => console.error(engine.name(), error.message))
      const imageURL = childOrigin + '/media/catalog/transit-backpack.png'
      const [imageResponse] = await Promise.all([
        page.waitForResponse(response => response.url() === imageURL && response.ok()),
        page.goto(url),
      ])
      assert.equal(imageResponse.headers()['content-type'], 'image/png')
      const frame = page.frameLocator('iframe[title="Workspace"]')
      const iframe = page.locator('iframe[title="Workspace"]')
      const content = frame.getByTestId('catalog-content')
      const iframeHeight = () => iframe.evaluate(node => node.clientHeight)
      const contentHeight = () => content.evaluate(node => Math.ceil(node.getBoundingClientRect().height))
      const checkHeight = async () => {
        await expect.poll(async () => (await iframeHeight()) - Math.max(480, Math.min(1000, await contentHeight()))).toBe(0)
        return iframeHeight()
      }
      await expect(frame.getByTestId('catalog-style-probe')).toHaveCSS('color', 'rgb(177, 22, 50)')
      assert.equal(await page.getByRole('heading', { name: 'Catalog' })
        .evaluate(element => getComputedStyle(element).color), 'rgb(22, 35, 59)')
      const rows = frame.getByRole('combobox', { name: /rows per page/i })
      await expect(frame.getByRole('row')).toHaveCount(11)
      const tenRows = await checkHeight()
      assert.ok(tenRows > 480 && tenRows < 1000)
      await rows.click()
      await frame.getByRole('option', { name: '25', exact: true }).click()
      await expect(frame.getByRole('row')).toHaveCount(26)
      await expect.poll(iframeHeight).toBe(1000)
      assert.ok(await contentHeight() > 1000)
      assert.ok(await content.evaluate(node => {
        const document = node.ownerDocument
        const scroll = document.scrollingElement
        const initial = scroll.scrollTop
        scroll.scrollTop = scroll.scrollHeight
        const canScroll = scroll.scrollTop > 0
        scroll.scrollTop = initial
        return canScroll
      }))
      await rows.click()
      await frame.getByRole('option', { name: '5', exact: true }).click()
      await expect(frame.getByRole('row')).toHaveCount(6)
      const fiveRows = await checkHeight()
      assert.ok(fiveRows < tenRows)
      await rows.click()
      await frame.getByRole('option', { name: '10', exact: true }).click()
      await expect(frame.getByRole('row')).toHaveCount(11)
      await expect.poll(iframeHeight).toBe(tenRows)
      await content.evaluate(node => { node.style.paddingBottom = '40px' })
      await expect.poll(iframeHeight).toBe(tenRows + 40)
      await content.evaluate(node => { node.style.paddingBottom = '' })
      await expect.poll(iframeHeight).toBe(tenRows)
      console.log(engine.name(), 'catalog auto height', tenRows, '→ 1000 →', fiveRows, '→', tenRows)
      const productLink = frame.getByRole('link', { name: 'Transit Backpack · Slate', exact: true })
      await expect(productLink).toHaveAttribute('href', new URL(catalogBase + '/products/1', url).href)
      await productLink.click()
      const editor = frame.getByRole('textbox', { name: /name/i })
      await editor.waitFor()
      await expect(frame.getByRole('img', { name: 'Product thumbnail' })).toHaveAttribute('src', imageURL)
      await expect.poll(() => new URL(page.url()).pathname).toBe(catalogBase + '/products/1')
      const detail = page.url()
      await page.goBack()
      await frame.getByText('Transit Backpack · Slate', { exact: true }).waitFor()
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
        .toBe(childEntry + '/products/1?tag=one&tag=two#details')
      const childFrame = page.frames().find(item => item.url().startsWith(childEntry))
      await Promise.all([
        childFrame.waitForNavigation({ waitUntil: 'domcontentloaded' }),
        childFrame.evaluate(() => location.reload()),
      ])
      await editor.waitFor()
      assert.equal(page.url(), deepLink.href)
      await frame.getByRole('textbox', { name: /name/i }).fill('Updated product')
      const originalFrame = await page.locator('iframe').elementHandle()
      const metadata = frame.getByTestId('metadata-value')
      await expect(metadata).toHaveCSS('color', 'rgb(54, 89, 189)')
      await page.getByRole('button', { name: 'Dark theme' }).click()
      await expect(metadata).toHaveCSS('color', 'rgb(169, 186, 255)')
      await expect(page.locator('[data-catalog-workspace]')).toHaveCSS('background-color', 'rgb(18, 18, 18)')
      assert.equal(await originalFrame.evaluate(element => element.isConnected), true)
      await expect(editor).toHaveValue('Updated product')
      await frame.getByRole('combobox', { name: /status/i }).click()
      await frame.getByRole('option', { name: 'Draft' }).click()
      const editHeight = await checkHeight()
      await frame.getByRole('button', { name: 'Product notes' }).click()
      await frame.getByText('Inventory notes').waitFor()
      assert.equal(await checkHeight(), editHeight)
      await frame.getByRole('button', { name: 'Close notes' }).press('Escape')
      await frame.getByText('Inventory notes').waitFor({ state: 'hidden' })
      const picker = frame.getByRole('button', { name: 'Select shared metadata' })
      await picker.click()
      const dialog = page.getByRole('dialog', { name: 'Shared metadata' })
      await dialog.waitFor()
      assert.equal(await checkHeight(), editHeight)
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
      const desktopWidth = await iframe.evaluate(node => node.clientWidth)
      await page.setViewportSize({ width: 720, height: 900 })
      await expect.poll(() => iframe.evaluate(node => node.clientWidth)).toBeLessThan(desktopWidth)
      await checkHeight()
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
      const entryRequest = childEntry
      await page.route(entryRequest, route => route.abort())
      await page.getByRole('navigation').getByRole('button', { name: 'Catalog' }).click()
      const retry = page.getByRole('button', { name: 'Retry catalog' })
      await retry.waitFor()
      await page.unroute(entryRequest)
      await retry.click()
      await frame.getByText('Updated product', { exact: true }).waitFor()
      await expect(frame.getByTestId('metadata-value')).toHaveCount(0)
      console.log(engine.name(), 'connected catalog recovered after an entry failure')
      const deleteButton = frame.getByRole('button', { name: 'Delete', exact: true })
      await frame.getByText('Updated product', { exact: true }).click()
      await deleteButton.click()
      const localConfirmation = frame.getByRole('dialog', { name: 'Delete product' })
      await localConfirmation.waitFor()
      await expect(page.getByRole('dialog', { name: 'Delete product' })).toHaveCount(0)
      await localConfirmation.getByRole('button', { name: 'Cancel' }).press('Escape')
      await localConfirmation.waitFor({ state: 'hidden' })

      // The child deployment also serves a trusted same-origin host for workspace rendering.
      await page.goto(childOrigin + catalogBase + '/products')
      const workspace = page.locator('[data-minister-outlet="workspace"]')
      const nameLink = workspace.getByRole('link', { name: 'Updated product', exact: true })
      const openProduct = () => nameLink.click()
      await expect(nameLink).toHaveAttribute('href', childOrigin + catalogBase + '/products/1')
      assert.equal(await nameLink.evaluate(element => new URL('./1', element.baseURI).href), childOrigin + catalogBase + '/1')
      const [read] = await Promise.all([
        page.waitForResponse(response => response.url() === childOrigin + '/api/catalog/1'
          && response.request().method() === 'GET' && response.ok()),
        openProduct(),
      ])
      await expect.poll(() => new URL(page.url()).pathname).toBe(catalogBase + '/products/1')
      const workspaceEditor = workspace.getByRole('textbox', { name: /name/i })
      await expect(workspaceEditor).toHaveValue('Updated product')
      assert.equal((await read.json()).data.thumbnail, './transit-backpack.png')
      assert.equal(read.request().frame().parentFrame(), page.mainFrame())
      assert.match(new URL(read.request().frame().url()).pathname, /^\/frame\/catalog\/[^/]+\/workspace/)
      const image = workspace.getByRole('img', { name: 'Product thumbnail' })
      await expect.poll(() => image.evaluate(element => element.naturalWidth)).toBeGreaterThan(0)
      assert.deepEqual(await image.evaluate(element => ({
        image: element.currentSrc,
        rawImage: new URL('./transit-backpack.png', element.baseURI).href,
      })), {
        image: imageURL,
        rawImage: childOrigin + catalogBase + '/products/transit-backpack.png',
      })
      assert.ok(await workspaceEditor.evaluate(element =>
        element.ownerDocument === document && element.getRootNode() instanceof ShadowRoot
        && element.getRootNode().host.hasAttribute('data-minister-instance')))
      assert.equal(await frame.getByTestId('catalog-content').count(), 0)
      await page.goBack()
      await expect(nameLink).toBeVisible()
      await expect.poll(() => new URL(page.url()).pathname).toBe(catalogBase + '/products')
      await page.goForward()
      await expect(workspaceEditor).toHaveValue('Updated product')
      await expect.poll(() => new URL(page.url()).pathname).toBe(catalogBase + '/products/1')
      await page.reload()
      await expect(workspaceEditor).toHaveValue('Updated product')

      const share = workspace.getByRole('link', { name: 'Open in a new tab', exact: true })
      const shareURL = childOrigin + catalogBase + '/products/1?view=details#details'
      await expect(share).toHaveAttribute('href', shareURL)
      const [opened] = await Promise.all([page.waitForEvent('popup'), share.click()])
      try {
        await expect(opened).toHaveURL(shareURL)
        await expect(opened.getByRole('heading', { name: 'Catalog', exact: true })).toBeVisible()
        await expect(opened.getByRole('textbox', { name: /name/i })).toHaveValue('Updated product')
      } finally {
        await opened.close()
      }

      const workspaceDeepLink = childOrigin + catalogBase + '/products/1?tag=one&tag=two#details'
      const runtimeDeepLink = childOrigin + '/frame/catalog/' + Buffer.from(childOrigin).toString('base64url')
        + '/workspace/products/1?tag=one&tag=two#details'
      await page.goto(workspaceDeepLink)
      await expect(workspaceEditor).toHaveValue('Updated product')
      const findRuntime = () => page.frames().find(item => item.url() === runtimeDeepLink)
      await expect.poll(() => Boolean(findRuntime())).toBe(true)
      const runtime = findRuntime()
      await Promise.all([
        runtime.waitForNavigation({ waitUntil: 'domcontentloaded' }),
        runtime.evaluate(() => location.reload()),
      ])
      await expect(workspaceEditor).toHaveValue('Updated product')
      await expect(page).toHaveURL(workspaceDeepLink)
      await expect.poll(() => Boolean(findRuntime())).toBe(true)
      console.log(engine.name(), 'catalog Portal link, history, deep links, thumbnail and child API passed')
      await page.getByRole('button', { name: 'Dark theme' }).click()
      await expect(workspace.getByTestId('metadata-value')).toHaveCSS('color', 'rgb(169, 186, 255)')
      await page.addStyleTag({ content: '.MuiDialog-root { position: static !important; }' })

      const overlays = workspace.locator('[data-catalog-overlays]')
      const select = workspace.getByRole('combobox', { name: /status/i })
      await select.click()
      const listbox = overlays.getByRole('listbox')
      await listbox.waitFor()
      await listbox.getByRole('option', { name: 'Active' }).click()
      await listbox.waitFor({ state: 'hidden' })
      await expect(select).toHaveText('Active')

      const notes = workspace.getByRole('button', { name: 'Product notes' })
      await notes.click()
      const drawer = overlays.locator('.MuiDrawer-root')
      await drawer.getByText('Inventory notes').waitFor()
      await drawer.getByRole('button', { name: 'Close notes' }).press('Escape')
      await drawer.waitFor({ state: 'hidden' })
      await expect(notes).toBeFocused()

      const savedFromWorkspace = page.waitForResponse(response => response.request().method() === 'PUT')
      await workspace.getByRole('button', { name: 'Save', exact: true }).click()
      assert.equal((await savedFromWorkspace).url(), childOrigin + '/api/catalog/1')
      await workspace.getByText('Updated product', { exact: true }).waitFor()
      await openProduct()
      await expect(workspaceEditor).toHaveValue('Updated product')
      await expect(select).toHaveText('Active')

      let deletes = 0
      page.on('request', request => { if (request.method() === 'DELETE') deletes++ })
      const portalDelete = workspace.getByRole('button', { name: 'Delete', exact: true })
      const confirmation = overlays.getByRole('dialog', { name: 'Delete product' })
      await portalDelete.click()
      await confirmation.getByText('Delete Updated product? This action cannot be undone.').waitFor()
      await expect(overlays.locator('.MuiDialog-root')).toHaveCSS('position', 'fixed')
      await expect(confirmation).toHaveCSS('background-color', 'rgb(18, 18, 18)')
      await page.evaluate(() => window.scrollTo(0, 0))
      await expect.poll(() => page.evaluate(() => ['header', 'nav'].map(selector => {
        const target = document.querySelector(selector)
        const { x, y, width, height } = target.getBoundingClientRect()
        const hit = document.elementFromPoint(x + width / 2, y + Math.min(height / 2, 40))
        return hit?.getAttribute('data-minister-outlet')
      }))).toEqual(['workspace', 'workspace'])
      await confirmation.getByRole('button', { name: 'Cancel' }).press('Escape')
      await confirmation.waitFor({ state: 'hidden' })
      await expect(portalDelete).toBeFocused()
      assert.equal(deletes, 0)
      await portalDelete.click()
      await confirmation.waitFor()
      await page.goBack()
      await confirmation.waitFor({ state: 'hidden' })
      await openProduct()
      await portalDelete.click()
      await confirmation.waitFor()
      const deletion = page.waitForResponse(response => response.request().method() === 'DELETE')
      await confirmation.getByRole('button', { name: 'Confirm deletion' }).click()
      const deleted = await deletion
      assert.equal(deleted.url(), childOrigin + '/api/catalog/1')
      assert.equal(deleted.status(), 200)
      await workspace.getByText('Ridge Bottle · Ochre', { exact: true }).waitFor()
      await expect(workspace.getByText('Updated product', { exact: true })).toHaveCount(0)
      assert.equal((await page.request.get(childOrigin + '/api/catalog/1')).status(), 404)
      assert.equal(deletes, 1)
      console.log(engine.name(), 'full catalog DOM, unified MUI overlays, reload, save and deletion passed')
      await page.getByRole('navigation').getByRole('button', { name: 'Tasks', exact: true }).click()
      await expect(workspace).toHaveCount(0)
      const newTask = frame.getByRole('textbox', { name: 'New task' })
      await newTask.waitFor()
      await expect.poll(iframeHeight).toBe(180)
      for (let index = 1; index <= 5; index++) {
        await newTask.fill('Plan ' + index)
        await newTask.press('Enter')
      }
      await expect.poll(iframeHeight).toBeGreaterThan(350)
      await expect.poll(() => newTask.evaluate(element => element.ownerDocument.documentElement.scrollHeight
        <= element.ownerDocument.defaultView.innerHeight)).toBe(true)
      for (let index = 1; index <= 5; index++) {
        await frame.getByRole('button', { name: 'Remove Plan ' + index }).click()
      }
      await expect.poll(iframeHeight).toBe(180)
      console.log(engine.name(), 'connected tasks grow and shrink without inner scrolling')
      if (process.argv.includes('--local-only')) continue
      await page.getByRole('navigation').getByRole('button', { name: 'React TodoMVC' }).click()
      const input = frame.getByPlaceholder('What needs to be done?')
      await input.fill('External React task')
      assert.equal(await iframeHeight(), 760)
      await input.press('Enter')
      const task = frame.getByText('External React task', { exact: true })
      await task.waitFor()
      await frame.locator('.todo-list .toggle').check()
      await frame.getByRole('link', { name: 'Active', exact: true }).click()
      await task.waitFor({ state: 'hidden' })
      await frame.getByRole('link', { name: 'Completed', exact: true }).click()
      await task.waitFor()
      assert.equal(new URL(page.url()).pathname, catalogExternal)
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
