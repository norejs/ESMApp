import assert from 'node:assert/strict'
import { cp } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { exec, repo } from './fixture.mjs'

export async function orderHandler(fixture, mode, base) {
  const cwd = resolve(fixture.dir, 'orders-' + mode)
  await exec(fixture.cli, ['init', cwd, '--app-id', 'catalog', '--render-mode', mode])
  await cp(resolve(repo, 'tests/order-router'), resolve(cwd, 'src'), { recursive: true })
  await exec(fixture.cli, ['build'], { cwd })
  const module = await import(pathToFileURL(resolve(cwd, 'dist/app/server/index.mjs')))
  return module.createHandler({ base })
}

export async function checkOrders(browser, origin, calls, mode) {
  const context = await browser.newContext()
  await context.addCookies([{ name: 'esmapp_demo', value: 'editor', url: origin }])
  const page = await context.newPage()
  page.setDefaultTimeout(6500)
  const errors = []
  const rsc = []
  let activations = 0
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text())
    if (message.text() === 'order-router:activate') activations++
  })
  page.on('request', request => {
    if (request.headers().rsc === '1' || request.url().includes('_rsc=')) rsc.push(request.url())
  })
  const link = name => page.getByRole('link', { name, exact: true })
  const click = name => page.getByRole('button', { name, exact: true }).click()
  async function check(title, child) {
    await page.getByRole('heading', { name: title, exact: true }).waitFor()
    assert.equal(page.url(), origin + '/catalog' + child)
    await page.waitForFunction(() => {
      const host = document.querySelector('[data-host-path]')
      return host?.dataset.hostPath === location.pathname && host.dataset.hostQuery === location.search.slice(1)
    })
    if (child.startsWith('/order')) assert.equal(await page.locator('output').textContent(), child)
  }
  const list = '/order?app=demo&tag=a&tag=b'
  const detail = list + '&order=one'
  const second = list + '&order=two'
  const ready = () => page.locator('[data-esmapp-ready=true]').waitFor()
  const fragments = () => calls.filter(call => call.url.pathname.endsWith('/fragment')).length
  try {
    await page.goto(origin + '/catalog' + list + '#list')
    await ready()
    await page.waitForFunction(() => document.querySelector('output')?.textContent.endsWith('#list'))
    await check('Order list', list + '#list')
    assert.equal(await link('Invoice').getAttribute('href'), '/catalog/invoice/42#receipt')
    const count = fragments()
    const historyLength = await page.evaluate(() => history.length)
    if (mode === 'hydrate') {
      await link('Blocked link').click()
      await click('Stay')
      await check('Order list', list + '#list')
      assert.equal(await page.evaluate(() => history.length), historyLength)
    }
    await click('Open order')
    await check('Order one', detail)
    await page.goBack()
    await check('Order list', list + '#list')
    await page.goForward()
    await check('Order one', detail)
    await click('Replace order')
    await check('Order two', second)
    assert.equal(await page.evaluate(() => history.length), historyLength + 1)
    await click('Back')
    await check('Order list', list + '#list')
    await page.goForward()
    await check('Order two', second)
    await click('All orders')
    await check('Order list', list)
    await link('Invoice').click()
    await check('Invoice 42', '/invoice/42#receipt')
    await page.goBack()
    await check('Order list', list)
    await page.goBack()
    await check('Order two', second)
    if (mode === 'hydrate') {
      await link('Legacy redirect').click()
      await check('Invoice 42', '/invoice/42#receipt')
      await page.goBack()
      await check('Order two', second)
    }
    assert.equal(activations, 1)
    assert.equal(fragments(), count)
    assert.deepEqual(rsc, [])
    await page.reload()
    await ready()
    await check('Order two', second)
    await page.goBack()
    await check('Order list', list + '#list')
    await page.goForward()
    await check('Order two', second)
    await page.goto(origin + '/catalog/order?order=old')
    await ready()
    await check('Order old', '/order?order=old')
    await click('All orders')
    await check('Order list', '/order')
    await page.goBack()
    await check('Order old', '/order?order=old')
    await link('Overview').click()
    await page.getByRole('heading', { name: 'Overview' }).waitFor()
    assert.equal(await page.locator('[data-esmapp-instance]').count(), 0)
    assert.deepEqual(errors, [])
    console.log(browser.browserType().name(), mode, 'query replay, numeric back, replace, deep links and teardown passed')
  } catch (error) {
    console.error({ mode, activations, errors, url: page.url(), text: await page.locator('body').innerText() })
    throw error
  } finally {
    await context.close()
  }
}
