// Preloaded into the Electron main process (NODE_OPTIONS=--require) by the E2E tests that need
// Microsoft login mocked or the network cut. Playwright routes only cover the renderer; the
// main process talks to Microsoft, Azul and the mod hosts through Node, which is faked here.
const dns = require('dns')
const Module = require('module')

const fakeXboxManager = {
  save: () => 'e2e-refresh-token',
  getMinecraft: async () => ({
    mclc: () => ({
      access_token: 'e2e-access-token',
      client_token: 'e2e-client-token',
      uuid: '00000000000000000000000000000000',
      name: process.env.E2E_PLAYER_NAME || 'E2EPlayer',
      user_properties: '{}',
      meta: { type: 'msa' }
    })
  })
}

const realLoad = Module._load
Module._load = function (request, ...rest) {
  const loaded = realLoad.call(this, request, ...rest)
  if (request !== 'msmc') return loaded
  class FakeAuth {
    async launch() {
      return fakeXboxManager
    }
    async refresh() {
      return fakeXboxManager
    }
  }
  return { ...loaded, Auth: FakeAuth }
}

if (process.env.E2E_NETWORK_DOWN === '1') {
  const realLookup = dns.lookup
  dns.lookup = function (hostname, options, callback) {
    const done = typeof options === 'function' ? options : callback
    if (/^(localhost|127\.|::1)/.test(hostname)) return realLookup.apply(this, arguments)
    return process.nextTick(
      done,
      Object.assign(new Error(`getaddrinfo ENOTFOUND ${hostname}`), {
        code: 'ENOTFOUND',
        errno: -3008,
        syscall: 'getaddrinfo',
        hostname
      })
    )
  }
}

// The Paliers page's webview has its own session, out of reach of the page-level routes. Serve a
// stand-in viewer page there: E2E_SITE=down answers 503. For screenshots only, never in CI:
// E2E_SITE=real lets the real website through, E2E_SITE=http://127.0.0.1:<port> serves a local
// website (e.g. an unreleased branch) under the website's address.
if (process.env.E2E_SITE !== 'real') {
  const { app, net, session } = require('electron')
  app.whenReady().then(() => {
    session.fromPartition('arffornia-site').protocol.handle('https', (request) => {
      const url = new URL(request.url)
      if (/^http:\/\/127\.0\.0\.1:\d+$/.test(process.env.E2E_SITE ?? '')) {
        return net.fetch(`${process.env.E2E_SITE}${url.pathname}${url.search}`)
      }
      if (process.env.E2E_SITE === 'down') {
        return new Response('Service Unavailable', { status: 503 })
      }
      const body = `<!doctype html><title>viewer</title><main id="progression-root">Viewer ${url.pathname}${url.search}</main><a id="out" href="https://arffornia.com/shop">shop</a>`
      return new Response(body, { status: 200, headers: { 'content-type': 'text/html' } })
    })
  })
}

// Links and folders the app opens are recorded instead: a test run never opens a browser or a
// file manager on the desktop.
{
  const { shell } = require('electron')
  globalThis.e2eOpenedExternal = []
  globalThis.e2eOpenedPaths = []
  shell.openExternal = async (url) => {
    globalThis.e2eOpenedExternal.push(url)
  }
  shell.openPath = async (target) => {
    globalThis.e2eOpenedPaths.push(target)
    return ''
  }
}
