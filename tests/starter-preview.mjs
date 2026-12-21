import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium, webkit } from 'playwright'
import { listen } from '@norejs/esmapp/node'

// Also usable against a project built outside the repository from npm.
export async function checkStarter(directory, prefix = '') {
  const { createHandler } = await import(pathToFileURL(resolve(directory, 'dist/app/server/index.mjs')))
  let app
  const server = await listen({ fetch: request => app.fetch(request) }, { port: 0 })
  try {
    const base = 'http://127.0.0.1:' + server.address().port + prefix + '/'
    app = createHandler({ base })
    for (const engine of [chromium, webkit]) {
      const browser = await engine.launch()
      try {
        const page = await browser.newPage()
        const errors = []
        page.setDefaultTimeout(6000)
        page.on('pageerror', error => errors.push(error.message))
        page.on('console', message => {
          if (message.type() === 'error') errors.push(message.text())
        })
        const list = base + '?tag=one&tag=two#list'
        const ready = () => page.locator('[data-esmapp-ready=true]').waitFor()
        const heading = name => page.getByRole('heading', { name, exact: true }).waitFor()
        await page.goto(list)
        await ready()
        await heading('Workspace application')
        await page.getByRole('link', { name: 'First record' }).click()
        await heading('First record')
        assert.equal(page.url(), base + 'records/one')
        await page.reload()
        await ready()
        await heading('First record')
        await page.goBack()
        await heading('Workspace application')
        assert.equal(page.url(), list)
        await page.goForward()
        await heading('First record')
        assert.equal(page.url(), base + 'records/one')
        assert.deepEqual(errors, [])
        console.log(engine.name(), 'starter preview, reload and history passed at', prefix || '/')
      } finally {
        await browser.close()
      }
    }
  } finally {
    await new Promise(resolve => server.close(resolve))
  }
}
