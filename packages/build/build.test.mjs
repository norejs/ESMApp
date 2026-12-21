import assert from 'node:assert/strict'
import test from 'node:test'
import { appendFile, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { defineApp, defineESMApp } from './index.js'
import { buildApp, initApp } from './index.js'

test('defineESMApp preserves the full application build configuration', () => {
  const config = { appId: 'catalog', serverEntry: './server.jsx', clientEntry: './client.jsx' }
  assert.deepEqual(defineESMApp(config), config)
  assert.equal(defineApp(config), config)
})

test('initApp creates the general starter by default and keeps catalog as an explicit fixture', async () => {
  const root = await mkdtemp(resolve(tmpdir(), 'esmapp-build-test-'))
  try {
    const starter = resolve(root, 'starter')
    await initApp(starter)
    assert.match(await readFile(resolve(starter, 'src/routes.jsx'), 'utf8'), /Workspace application/)
    assert.doesNotMatch(await readFile(resolve(starter, 'src/routes.jsx'), 'utf8'), /Product catalog/)
    assert.doesNotMatch(await readFile(resolve(starter, 'package.json'), 'utf8'), /esmapp-sandbox/)

    const catalog = resolve(root, 'catalog')
    await initApp(catalog, { template: 'catalog', appId: 'catalog-service', renderMode: 'replace' })
    assert.match(await readFile(resolve(catalog, 'esmapp.config.ts'), 'utf8'), /catalog-service/)
    assert.match(await readFile(resolve(catalog, 'esmapp.config.ts'), 'utf8'), /renderMode: 'replace'/)
    assert.match(await readFile(resolve(catalog, 'src/routes.jsx'), 'utf8'), /Product catalog/)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('build rejects root-relative asset references before bundling', async () => {
  const root = await mkdtemp(resolve(process.cwd(), '.esmapp-build-test-'))
  try {
    await initApp(resolve(root, 'unsafe'))
    await appendFile(resolve(root, 'unsafe/src/routes.jsx'), '\nexport const unsafeLogo = <img src="/logo.svg" />\n')
    await assert.rejects(buildApp(resolve(root, 'unsafe')), /Root-relative resource reference/)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('build rejects root-relative runtime resource requests before bundling', async () => {
  const root = await mkdtemp(resolve(process.cwd(), '.esmapp-build-test-'))
  try {
    await initApp(resolve(root, 'unsafe'))
    await appendFile(resolve(root, 'unsafe/src/routes.jsx'), `\nexport const unsafeRequest = () => fetch('/api/records')\n`)
    await assert.rejects(buildApp(resolve(root, 'unsafe')), /Root-relative resource reference/)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('build rejects unbundled relative media references before bundling', async () => {
  const root = await mkdtemp(resolve(process.cwd(), '.esmapp-build-test-'))
  try {
    await initApp(resolve(root, 'unsafe'))
    await appendFile(resolve(root, 'unsafe/src/routes.jsx'), `\nexport const unsafeLogo = <img src="logo.svg" />\n`)
    await assert.rejects(buildApp(resolve(root, 'unsafe')), /Root-relative resource reference/)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('build enables the sandbox only when clientPlugins explicitly includes it', async () => {
  const root = await mkdtemp(resolve(process.cwd(), '.esmapp-build-test-'))
  try {
    const app = resolve(root, 'sandboxed')
    await initApp(app)
    const sandboxEntry = new URL('../sandbox/index.js', import.meta.url).href
    await writeFile(resolve(app, 'esmapp.config.ts'), `import { defineESMApp } from '@norejs/esmapp-build'\nimport { esmappSandboxPlugin } from '${sandboxEntry}'\nexport default defineESMApp({ appId: 'sandboxed', renderMode: 'replace', serverEntry: './src/entry.server.jsx', clientEntry: './src/entry.client.jsx', clientPlugins: [esmappSandboxPlugin({ include: ['/src/'] })] })\n`)
    await appendFile(resolve(app, 'src/entry.client.jsx'), '\nexport const sandboxProbe = window.location.href\n')
    const manifest = await buildApp(app)
    const output = resolve(app, 'dist/app/browser')
    const chunks = await readdir(output, { recursive: true })
    const code = (await Promise.all(chunks.filter(file => /\.m?js$/.test(file)).map(file => readFile(resolve(output, file), 'utf8')))).join('\n')
    assert.match(code, /getWindow\(/)
    assert.equal(manifest.renderMode, 'replace')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
