import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { chromium, webkit } from 'playwright'

export async function verifyRendering(origin) {
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch()
    try {
      const page = await browser.newPage()
      const errors = []
      page.on('pageerror', (error) => errors.push(error.message))
      await page.goto(origin)
      const child = page.frameLocator('iframe')
      const trigger = child.getByRole('button', { name: '打开选择器' })
      const dialog = page.getByRole('dialog', { name: '选择元数据' })
      for (const mode of ['跨源消息', '同源 Portal']) {
        await page.getByRole('button', { name: mode }).click()
        await expect(trigger).toBeVisible()
        const sameOrigin = mode === '同源 Portal'
        await child.getByRole('button', { name: '测试通信' }).click()
        await expect(child.locator('span[role=status]')).toHaveText('宿主已回应')
        assert.equal(await trigger.evaluate(() => {
          try { return !!parent.document.body } catch { return false }
        }), sameOrigin)
        const height = page.locator('main output')
        const expand = child.getByRole('button', { name: '展开记录' })
        const collapsed = Math.max(235, await trigger.evaluate(() =>
          Math.ceil(document.querySelector('#app').getBoundingClientRect().height)))
        await expect(height).toHaveText(String(collapsed))
        await expand.click()
        await expect.poll(async () => Number(await height.textContent())).toBeGreaterThan(650)
        const expanded = Number(await height.textContent())
        assert.equal(await page.locator('iframe').evaluate(node => node.clientHeight), expanded)
        await expect(child.getByText('元数据记录 12')).toBeVisible()
        assert.equal(await trigger.evaluate(() =>
          document.documentElement.scrollHeight <= innerHeight), true)

        await trigger.click()
        await expect(dialog).toBeVisible()
        assert.equal(await dialog.evaluate(node =>
          node.ownerDocument === document && node.getRootNode() instanceof ShadowRoot), true)
        await expect(dialog.getByRole('heading')).toHaveCSS('color', 'rgb(7, 91, 102)')
        const select = dialog.getByRole('combobox', { name: '元数据级别' })
        await expect(select).toBeFocused()
        await page.keyboard.press('Enter')
        const listbox = page.getByRole('listbox')
        await expect(listbox).toBeVisible()
        await expect(height).toHaveText(String(expanded))
        await expect(listbox).toHaveCSS('background-color', 'rgb(255, 255, 255)')
        assert.equal(await listbox.evaluate(node => node.getRootNode() instanceof ShadowRoot), true)
        await page.keyboard.press('ArrowDown')
        await expect(listbox.getByRole('option', { name: '高级' })).toBeFocused()
        await page.keyboard.press('Enter')
        await expect(listbox).toHaveCount(0)
        await expect(select).toBeFocused()
        await page.keyboard.press('Tab')
        await expect(dialog.getByRole('button', { name: '取消' })).toBeFocused()
        await page.keyboard.press('Tab')
        await expect(dialog.getByRole('button', { name: '确认' })).toBeFocused()
        await page.keyboard.press('Enter')
        await expect(child.locator('output')).toHaveText('高级')
        await expect(dialog).toHaveCount(0)
        await expect(trigger).toBeFocused()

        await child.getByRole('button', { name: '收起记录' }).click()
        await expect(height).toHaveText(String(collapsed))
        assert.equal(await page.locator('iframe').evaluate(node => node.clientHeight), collapsed)
        await trigger.click()
        await expect(dialog).toBeVisible()
        await select.click()
        await expect(listbox).toBeVisible()
        await page.keyboard.press('Escape')
        await expect(listbox).toHaveCount(0)
        await expect(dialog).toBeVisible()
        await expect(select).toBeFocused()
        await page.keyboard.press('Escape')
        await expect(dialog).toHaveCount(0)
        await expect(trigger).toBeFocused()

        await trigger.click()
        await dialog.getByRole('combobox').click()
        await expect(listbox).toBeVisible()
        await page.getByRole('button', { name: '宿主概览', includeHidden: true }).evaluate(node => node.click())
        await expect(listbox).toHaveCount(0)
        await expect(dialog).toHaveCount(0)
        await expect(page.locator('iframe')).toHaveCount(0)
        await expect(page.locator('body')).toHaveCSS('pointer-events', 'auto')
        await expect(page.getByRole('heading', { name: '宿主概览' })).toBeVisible()
        if (!sameOrigin) await expect(page.getByRole('status')).toHaveText('已取消待处理的选择器调用')
        await page.getByRole('button', { name: mode }).click()
        await expect(child.locator('output')).toHaveText('未选择')
        console.log(engine.name(), mode, 'passed, height ' + collapsed + ' → ' + expanded + ' → ' + collapsed + ' px')
      }
      assert.deepEqual(errors, [])
    } finally {
      await browser.close()
    }
  }
}
