import { createServer } from 'node:http'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { appBaseURL } from '@norejs/esmapp-contract'

export function listen(handler, { origin, hostname = '127.0.0.1', port, onError = console.error }) {
  const server = createServer(async (incoming, outgoing) => {
    const controller = new AbortController()
    outgoing.once('close', () => {
      if (!outgoing.writableFinished) controller.abort()
    })
    try {
      if (!incoming.url?.startsWith('/') || incoming.url.startsWith('//') || incoming.url.includes('\\')) {
        outgoing.writeHead(400).end()
        return
      }
      const base = origin ?? `http://${hostname}:${server.address().port}`
      const method = incoming.method
      const body = !['GET', 'HEAD'].includes(method) ? Readable.toWeb(incoming) : undefined
      const request = new Request(base + incoming.url, {
        method, headers: new Headers(Object.entries(incoming.headersDistinct).flatMap(([name, values]) => values.map(value => [name, value]))), body, duplex: body ? 'half' : undefined, signal: controller.signal,
      })
      const response = await handler.fetch(request)
      const headers = Object.fromEntries(response.headers)
      const cookies = response.headers.getSetCookie()
      if (cookies.length) headers['set-cookie'] = cookies
      outgoing.writeHead(response.status, headers)
      if (response.body && method !== 'HEAD') await pipeline(Readable.fromWeb(response.body), outgoing)
      else {
        await response.body?.cancel()
        outgoing.end()
      }
    } catch (error) {
      if (controller.signal.aborted) return
      onError(error)
      if (outgoing.headersSent) outgoing.destroy(error)
      else outgoing.writeHead(500, { 'Cache-Control': 'no-store' }).end('Internal Server Error')
    }
  })
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, hostname, () => {
      server.off('error', reject)
      resolve(server)
    })
  })
}

export function appServerOptions(args = []) {
  const options = new Map()
  for (let index = 0; index < args.length; index += 2) {
    const key = args[index]
    if (!['--port', '--base'].includes(key) || options.has(key) || !args[index + 1]) {
      throw new TypeError('Expected --port <port> and/or --base <url>')
    }
    options.set(key, args[index + 1])
  }
  const port = Number(options.get('--port') ?? process.env.PORT ?? 4173)
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new TypeError('Invalid port')
  const hostname = process.env.ESMAPP_LISTEN_HOST ?? '127.0.0.1'
  const base = appBaseURL(options.get('--base') ?? process.env.ESMAPP_PUBLIC_BASE ?? `http://127.0.0.1:${port}/`)
  return { port, hostname, base }
}

export async function startApp(createHandler, args = []) {
  const { port, hostname, base } = appServerOptions(args)
  const server = await listen(createHandler({ base: base.href }), { origin: base.origin, hostname, port })
  console.log(`ESMApp listening at ${base.href}`)
  return server
}
