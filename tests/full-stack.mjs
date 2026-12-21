import assert from 'node:assert/strict'
import { cp, mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium, webkit } from 'playwright'
import { listen } from '@norejs/esmapp/node'
import { checkStarter } from './starter-preview.mjs'
import { createReferenceHost } from '../examples/node-host/host.mjs'
import { exec, packedCatalog, repo } from './fixture.mjs'

function close(server) {
  return new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
}

function counting(handler, calls) {
  return {
    fetch(request) {
      const url = new URL(request.url)
      calls.push({ method: request.method, path: url.pathname, search: url.search })
      return handler.fetch(request)
    },
  }
}

async function launch(make, prefix = '') {
  let handler
  const server = await listen({ fetch: request => handler.fetch(request) }, { port: 0 })
  const origin = `http://127.0.0.1:${server.address().port}`
  try {
    handler = await make(origin, origin + prefix + '/')
    return { origin, base: origin + prefix + '/', close: () => close(server) }
  } catch (error) {
    await close(server)
    throw error
  }
}

async function exercise({ engine, host, app, calls, expectedVersion }) {
  const browser = await engine.launch()
  try {
    const raw = await browser.newContext({ javaScriptEnabled: false })
    await raw.addCookies([{ name: 'esmapp_demo', value: 'editor', url: host.origin }])
    const cold = await raw.newPage()
    const start = '/catalog/products/1?tag=a&sort=price&tag=b#inventory'
    const response = await cold.goto(host.origin + start)
    assert.equal(response.status(), 200)
    await cold.getByRole('heading', { name: 'Everyday travel bag' }).waitFor()
    await cold.getByRole('link', { name: 'All products' }).waitFor()
    assert.equal(await cold.locator('#esmapp-plan').textContent().then(JSON.parse).then(value => value.plan.fragment.appVersion), expectedVersion)
    await raw.close()

    const context = await browser.newContext()
    await context.addInitScript(() => {
      const observe = () => {
        const node = document.querySelector('#workspace main')
        if (node && !window.originalWorkspace) window.originalWorkspace = node
      }
      const observer = new MutationObserver(observe)
      observer.observe(document, { childList: true, subtree: true })
      document.addEventListener('DOMContentLoaded', observe, { once: true })
    })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', message => {
      if (message.type() === 'error' && !message.text().includes('Failed to load resource')) errors.push(message.text())
    })
    assert.equal((await page.goto(host.origin + '/catalog/products')).status(), 403)
    await page.getByRole('heading', { name: 'Sign-in required' }).waitFor()
    await context.addCookies([{ name: 'esmapp_demo', value: 'editor', url: host.origin }])
    const mark = calls.length
    await page.goto(host.origin + start)
    await page.locator('[data-esmapp-ready=true]').waitFor({ timeout: 6000 }).catch(error => {
      throw new Error('Activation: ' + JSON.stringify(errors) + ' ' + JSON.stringify(calls.slice(-12)), { cause: error })
    })
    assert.equal(await page.evaluate(() => window.originalWorkspace === document.querySelector('#workspace main')), true)
    assert.equal(calls.slice(mark).filter(call => call.path.includes('/api/')).length, 0)
    let fragments = calls.slice(mark).filter(call => call.path.endsWith('/_esmapp/fragment'))
    assert.equal(fragments.length, 1)
    assert.equal(new URLSearchParams(fragments[0].search).get('search'), '?tag=a&sort=price&tag=b')
    assert.equal(new URLSearchParams(fragments[0].search).get('hash'), '')
    const image = page.getByRole('img', { name: 'Illustration of a shipping box' })
    await image.evaluate(node => node.decode())
    assert.ok((await image.getAttribute('src')).startsWith(app.base + '_esmapp/assets/'))
    assert.equal(await page.getByRole('heading', { level: 1 }).evaluate(node => getComputedStyle(node).color), 'rgb(23, 48, 51)')

    const dialogTrigger = page.getByRole('button', { name: 'Inventory details' })
    await dialogTrigger.click()
    const dialog = page.getByRole('dialog', { name: 'Inventory details' })
    await dialog.waitFor()
    await dialog.getByRole('button', { name: 'Load notes' }).click()
    await dialog.getByText('Stock counts update after a successful save.').waitFor()
    assert.ok(calls.some(call => call.path.includes('/chunks/notes-')))
    await page.keyboard.press('Escape')
    await dialog.waitFor({ state: 'hidden' })
    assert.equal(await dialogTrigger.evaluate(node => node === document.activeElement), true)

    const navigation = calls.length
    await page.getByRole('link', { name: 'All products' }).click()
    await page.getByRole('heading', { name: 'Product catalog' }).waitFor()
    assert.equal(new URL(page.url()).pathname, '/catalog/products')
    await page.getByRole('link', { name: 'Field notebook' }).click()
    await page.getByRole('heading', { name: 'Field notebook' }).waitFor()
    assert.equal(page.url(), host.origin + '/catalog/products/2?tag=stock&tag=active#inventory')
    await page.goBack()
    await page.getByRole('heading', { name: 'Product catalog' }).waitFor()
    await page.goForward()
    await page.getByRole('heading', { name: 'Field notebook' }).waitFor()
    assert.equal(calls.slice(navigation).filter(call => call.path.endsWith('/_esmapp/fragment')).length, 0)
    assert.deepEqual(calls.slice(navigation).filter(call => call.path.includes('/api/')).map(call => call.path.split('/api/')[1]),
      ['products', 'products/2', 'products', 'products/2'])

    await context.addCookies([{ name: 'esmapp_demo', value: 'viewer', url: host.origin }])
    await page.getByLabel('Stock quantity').fill('125')
    await page.getByRole('button', { name: 'Save stock' }).click()
    await page.getByRole('status').getByText('Editing requires editor access.').waitFor()
    await context.addCookies([{ name: 'esmapp_demo', value: 'editor', url: host.origin }])
    await page.getByRole('button', { name: 'Save stock' }).click()
    await page.getByRole('status').getByText('Stock saved.').waitFor()
    await page.reload()
    await page.locator('[data-esmapp-ready=true]').waitFor()
    assert.equal(await page.getByLabel('Stock quantity').inputValue(), '125')
    await page.getByRole('link', { name: 'Overview' }).click()
    await page.getByRole('heading', { name: 'Overview' }).waitFor()
    assert.equal(await page.locator('#workspace').count(), 0)
    await page.getByRole('link', { name: 'Catalog' }).click()
    await page.locator('[data-esmapp-ready=true]').waitFor()

    assert.deepEqual(errors, [])
    await page.route(/\/_esmapp\/assets\/entry-/, route => route.abort())
    await page.reload()
    await page.getByRole('alert').getByText('Catalog could not start.').waitFor()
    await page.getByRole('link', { name: 'Overview' }).waitFor()
    await page.unrouteAll()
    await page.getByRole('link', { name: 'Retry workspace' }).click()
    await page.locator('[data-esmapp-ready=true]').waitFor()
    // The deliberate module abort is reported to the host after the ready-path assertions.
  } finally {
    await browser.close()
  }
}

const fixture = await packedCatalog()
const running = []
try {
  for (const mode of ['hydrate', 'replace']) {
    const cwd = resolve(fixture.dir, 'starter-' + mode)
    await exec(fixture.cli, ['init', cwd, '--render-mode', mode])
    await exec(fixture.cli, ['build'], { cwd })
    await exec(fixture.cli, ['check'], { cwd })
    await checkStarter(cwd, mode === 'hydrate' ? '' : '/team/workspace')
  }
  const built = resolve(fixture.dir, 'dist/app')
  const exported = pathToFileURL(resolve(built, 'server/index.mjs'))
  const privateKey = 'fixture-local-credentials'
  process.env.ESMAPP_DEMO_KEY = privateKey
  const a = await import(exported)
  const prefix = '/services/catalog'
  const calls = []
  let active = a
  let appHandler, selected
  const app = await launch((_, base) => counting({ fetch(request) {
    if (selected !== active) {
      appHandler = active.createHandler({ base })
      selected = active
    }
    return appHandler.fetch(request)
  } }, calls), prefix)
  running.push(app)
  const host = await launch(origin => createReferenceHost({ origin, appBase: app.base, key: privateKey }))
  running.push(host)
  assert.equal((await fetch(app.base + 'api/products')).status, 401)
  assert.equal((await fetch(app.base + '_esmapp/assets/../server/index.mjs')).status, 404)
  await exercise({ engine: chromium, host, app, calls, expectedVersion: '1.0.0' })
  console.log('Chromium · packed child and cross-origin Node host passed')

  // Simulate deployment selecting another complete service at the same base.
  const saved = resolve(fixture.dir, 'dist/first')
  await cp(built, saved, { recursive: true })
  const pkgPath = resolve(fixture.dir, 'package.json')
  const pkg = JSON.parse(await readFile(pkgPath, 'utf8'))
  await writeFile(pkgPath, JSON.stringify({ ...pkg, version: '1.1.0' }))
  const routes = resolve(fixture.dir, 'src/routes.jsx')
  await writeFile(routes, (await readFile(routes, 'utf8')).replace('Manage stock and open individual product records.', 'Updated catalog workspace.'))
  await exec(fixture.cli, ['build'], { cwd: fixture.dir })
  const second = resolve(fixture.dir, 'dist/second')
  await rename(built, second)
  const b = await import(pathToFileURL(resolve(second, 'server/index.mjs')))
  assert.notEqual(a.manifest.clientEntry, b.manifest.clientEntry)
  for (const [deployment, version] of [[b, '1.1.0'], [a, '1.0.0']]) {
    active = deployment
    // Use each release's server index at its own physical location.
    if (deployment === a) active = await import(pathToFileURL(resolve(saved, 'server/index.mjs')))
    const versionPage = await fetch(host.origin + '/catalog/products', { headers: { Cookie: 'esmapp_demo=editor' } })
    const body = await versionPage.text()
    assert.ok(body.includes('"appVersion":"' + version + '"'))
    const resource = await fetch(app.base + '_esmapp/assets/' + deployment.manifest.clientEntry)
    assert.equal(resource.status, 200)
  }
  await exercise({ engine: webkit, host, app, calls, expectedVersion: '1.0.0' })
  console.log('WebKit · packed child, SSR, routing, authorization, lazy assets and failure recovery passed')

  delete process.env.ESMAPP_DEMO_KEY
  const previewPath = resolve(fixture.dir, 'dist/preview')
  await cp(saved, previewPath, { recursive: true })
  const preview = await import(pathToFileURL(resolve(previewPath, 'server/index.mjs')))
  const standalone = await launch((_, base) => preview.createHandler({ base }), '/embedded')
  running.push(standalone)
  const document = await fetch(standalone.base + 'products/1')
  assert.equal(document.status, 200)
  assert.match(await document.text(), /Everyday travel bag/)
  // Mount the same handler into a host process at an app-owned public path.
  const inProcess = await launch(async origin => {
    const base = origin + '/service/'
    const mounted = active.createHandler({ base })
    const shell = await createReferenceHost({ origin, appBase: base, key: privateKey, transport: mounted.fetch })
    return { fetch: request => new URL(request.url).pathname.startsWith('/service/') ? mounted.fetch(request) : shell.fetch(request) }
  })
  running.push(inProcess)
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage()
    await page.goto(inProcess.origin + '/demo/sign-in/editor')
    await page.locator('[data-esmapp-ready=true]').waitFor()
    await page.getByRole('heading', { name: 'Product catalog' }).waitFor()
    await page.goto(standalone.base + 'products/1')
    await page.locator('[data-esmapp-ready=true]').waitFor()
    await page.getByRole('img').evaluate(node => node.decode())
  } finally {
    await browser.close()
  }
  console.log('Independent preview, packaged installation, in-process topology and A → B → A passed')
  if (process.argv.includes('--pack')) {
    const directory = resolve(repo, 'dist/packages')
    await mkdir(directory, { recursive: true })
    for (const archive of fixture.tarballs) {
      await cp(resolve(fixture.output, archive.filename), resolve(directory, archive.filename))
    }
    console.log('Verified tarballs: ' + directory)
  }
} finally {
  await Promise.all(running.map(service => service.close()))
  await fixture.cleanup()
}
