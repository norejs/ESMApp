import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { createElement as h } from 'react'
import { renderToString } from 'react-dom/server'
import { createStaticHandler, createStaticRouter, StaticRouterProvider } from 'react-router'
import { RouterProvider as TanStackProvider } from '@tanstack/react-router'
import { build } from 'vite'
import { chromium, webkit } from 'playwright'
import { routes } from './data-router.mjs'
import { setup } from './tanstack-router.mjs'
import { FragmentView } from './tanstack-fragment.mjs'
import { initialRight } from './view.mjs'

const engines = ['data-router', 'tanstack-router', 'tanstack-fragment']
const resolveHere = relative => fileURLToPath(new URL(relative, import.meta.url))
const entry = resolveHere('./browser.mjs')
const bundles = new Map()
for (const name of engines) {
  const result = await build({
    root: resolveHere('.'),
    logLevel: 'error',
    configFile: false,
    resolve: { alias: { 'comparison-engine': resolveHere('./' + name + '.mjs') } },
    build: { target: 'es2022', write: false, rollupOptions: { input: entry } },
  })
  assert.equal(result.output.length, 1)
  const [chunk] = result.output
  assert.equal(chunk.type, 'chunk')
  bundles.set(name, { code: chunk.code, bytes: Buffer.byteLength(chunk.code), gzip: gzipSync(chunk.code).length })
}

const alpha = '/items/alpha?tag=one&sort=price&tag=two#details'
const gamma = '/items/gamma?tag=a&sort=price&tag=b#stock'
const productNames = { alpha: 'Product Alpha', beta: 'Product Beta', gamma: 'Product Gamma' }
const counts = { dataRequests: [], ssr: [] }
const catalog = new Map()
let origin

function read(scope, id) {
  return { id, name: productNames[id], stock: catalog.get(scope + ':' + id) ?? (scope === 'left' ? 11 : 22) }
}

async function render(name, id, base, address, staleTime) {
  let product
  const services = {
    staleTime,
    host: { href: path => base + path },
    read(productId) {
      counts.ssr.push([name, id, productId])
      product = read(id, productId)
      return product
    },
  }
  let tree
  if (name === 'data-router') {
    const handler = createStaticHandler(routes(services))
    const context = await handler.query(new Request(origin + address))
    assert.ok(!(context instanceof Response))
    tree = h(StaticRouterProvider, {
      router: createStaticRouter(handler.dataRoutes, context),
      context,
      hydrate: false,
    })
  } else {
    const { router } = setup(address, services)
    await router.load()
    tree = name === 'tanstack-fragment'
      ? h(FragmentView, { router, host: services.host })
      : h(TanStackProvider, { router })
  }
  return { id, address, product, staleTime, html: renderToString(tree, { identifierPrefix: id }) }
}

async function handle(request, response) {
  const url = new URL(request.url, origin)
  const [, first, second, third] = url.pathname.split('/')
  response.setHeader('Cache-Control', 'no-store')
  if (first === 'asset' && bundles.has(second)) {
    response.setHeader('Content-Type', 'text/javascript')
    response.end(bundles.get(second).code)
    return
  }
  if (first === 'api' && ['left', 'right'].includes(second) && Object.hasOwn(productNames, third)) {
    counts.dataRequests.push([request.method, second, third])
    if (request.method === 'PUT') {
      let body = ''
      for await (const part of request) body += part
      catalog.set(second + ':' + third, JSON.parse(body).stock)
    }
    response.setHeader('Content-Type', 'application/json')
    response.end(JSON.stringify(read(second, third)))
    return
  }
  const fresh = first === 'tanstack-fragment-fresh'
  const engine = fresh ? 'tanstack-fragment' : first
  if (engines.includes(engine) && second === 'catalog') {
    const base = '/' + first + '/catalog'
    const staleTime = fresh ? 0 : undefined
    const address = url.pathname.slice(base.length) + url.search
    const instances = await Promise.all([
      render(engine, 'left', base, address, staleTime),
      render(engine, 'right', base, initialRight, staleTime),
    ])
    const workspaceHTML = instances.map(({ id, html }) => '<section id="' + id + '">' + html + '</section>').join('')
    const boot = JSON.stringify({ base, instances: instances.map(({ html, ...instance }) => instance) })
      .replaceAll('<', '\\u003c')
    response.setHeader('Content-Type', 'text/html; charset=utf-8')
    response.end('<!doctype html><main><nav>Admin shell</nav>' + workspaceHTML
      + '</main><script type="application/json" id="workspaces">' + boot + '</script>'
      + '<script type="module" src="/asset/' + engine + '"></script>')
    return
  }
  response.statusCode = 404
  response.end('Not found')
}

const server = createServer((request, response) => {
  handle(request, response).catch(error => {
    console.error(error)
    response.statusCode = 500
    response.end('Fixture error')
  })
})
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
origin = 'http://127.0.0.1:' + server.address().port

async function verify(browser, name, browserName) {
  catalog.clear()
  counts.dataRequests = []
  counts.ssr = []
  const base = '/' + name + '/catalog'
  const noJS = await browser.newPage({ javaScriptEnabled: false })
  await noJS.goto(origin + base + alpha)
  assert.equal(await noJS.locator('#left h2').innerText(), 'Product Alpha')
  assert.equal(await noJS.locator('#right h2').innerText(), 'Product Beta')
  assert.deepEqual(counts.dataRequests, [])
  assert.deepEqual(counts.ssr.map(entry => entry[2]).sort(), ['alpha', 'beta'])
  await noJS.close()

  counts.ssr = []
  const page = await browser.newPage()
  page.setDefaultTimeout(7000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  try {
    await page.goto(origin + base + alpha)
    await page.waitForFunction(() => Object.keys(window.probe.roots).length === 2, null, { timeout: 5000 })
    await page.locator('#left[data-ready=true]').waitFor()
    await page.locator('#right[data-ready=true]').waitFor()
    const reused = (await page.locator('#left').getAttribute('data-reused')) === 'true'
    assert.equal(await page.locator('#right').getAttribute('data-reused'), String(reused))
    assert.equal(reused, name !== 'tanstack-router')
    const hydrationErrors = await page.evaluate(() => window.probe.errors)
    assert.equal(hydrationErrors.length, reused ? 0 : 2)
    assert.deepEqual(counts.dataRequests, [])
    assert.deepEqual(counts.ssr.map(entry => entry[2]).sort(), ['alpha', 'beta'])
    const seedReads = await page.evaluate(() => window.probe.seedReads)
    assert.deepEqual(seedReads, name === 'data-router' ? [] : ['left', 'right'])
    const ids = await page.locator('input[name=stock]').evaluateAll(elements => elements.map(element => element.id))
    assert.equal(new Set(ids).size, 2)

    const link = page.locator('#left').getByRole('link', { name: 'Open Gamma' })
    assert.equal(await link.getAttribute('href'), base + gamma)
    await link.click()
    await page.getByRole('heading', { name: 'Product Gamma' }).waitFor()
    assert.equal(new URL(page.url()).pathname + new URL(page.url()).search + new URL(page.url()).hash, base + gamma)
    assert.equal(await page.locator('#right h2').innerText(), 'Product Beta')
    assert.deepEqual(counts.dataRequests, [['GET', 'left', 'gamma']])
    assert.equal(counts.ssr.length, 2)

    const fresh = name === 'data-router' || name === 'tanstack-fragment-fresh'
    const backRead = fresh && page.waitForResponse(origin + '/api/left/alpha')
    await page.goBack()
    await page.getByRole('heading', { name: 'Product Alpha' }).waitFor()
    assert.ok(page.url().endsWith(base + alpha))
    if (backRead) await backRead
    const forwardRead = fresh && page.waitForResponse(origin + '/api/left/gamma')
    await page.goForward()
    await page.getByRole('heading', { name: 'Product Gamma' }).waitFor()
    assert.ok(page.url().endsWith(base + gamma))
    if (forwardRead) await forwardRead
    assert.equal(counts.ssr.length, 2)
    const navigationReads = counts.dataRequests.map(entry => entry[2])
    assert.deepEqual(navigationReads, fresh ? ['gamma', 'alpha', 'gamma'] : ['gamma'])
    counts.dataRequests = []

    await page.locator('#left').getByLabel('Stock').fill('37')
    await page.locator('#left').getByRole('button', { name: 'Save' }).click()
    await page.locator('#left [data-stock]').getByText('37', { exact: true }).waitFor()
    assert.equal(catalog.get('left:gamma'), 37)
    assert.equal(await page.locator('#right [data-stock]').innerText(), '22')
    assert.deepEqual(counts.dataRequests, [['PUT', 'left', 'gamma'], ['GET', 'left', 'gamma']])

    counts.ssr = []
    counts.dataRequests = []
    await page.reload()
    await page.waitForFunction(() => Object.keys(window.probe.roots).length === 2)
    await page.locator('#left [data-stock]').getByText('37', { exact: true }).waitFor()
    assert.equal(await page.locator('#right [data-stock]').innerText(), '22')
    assert.deepEqual(counts.dataRequests, [])
    assert.deepEqual(counts.ssr.map(entry => entry[2]).sort(), ['beta', 'gamma'])

    await page.evaluate(() => window.probe.roots.left.dispose())
    assert.equal(await page.locator('#left h2').count(), 0)
    assert.equal(await page.locator('#right h2').innerText(), 'Product Beta')
    assert.equal(await page.evaluate(() => window.probe.errors.length), reused ? 0 : 2)
    assert.deepEqual(errors, [])
    return { browser: browserName, name, seedReads, navigationReads, reused, hydrationErrors: hydrationErrors.length }
  } catch (error) {
    console.log(await page.evaluate(() => ({
      ready: [...document.querySelectorAll('section')].map(node => [node.id, node.dataset.reused, node.innerHTML]),
      serverHTML: window.probe?.serverHTML,
      requests: window.probe?.requests,
      hydration: window.probe?.errors,
    })).catch(() => null))
    throw error
  } finally {
    await page.close()
  }
}

try {
  const results = []
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch()
    try {
      for (const name of [...engines, 'tanstack-fragment-fresh']) {
        const result = await verify(browser, name, engine.name())
        results.push(result)
        console.log(JSON.stringify(result))
      }
    } finally {
      await browser.close()
    }
  }
  console.log(JSON.stringify({
    bundles: Object.fromEntries([...bundles].map(([name, { bytes, gzip }]) => [name, { bytes, gzip }])),
    results,
  }, null, 2))
} finally {
  await new Promise(resolve => server.close(resolve))
}
