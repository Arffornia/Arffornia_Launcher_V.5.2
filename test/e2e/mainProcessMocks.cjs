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
      name: 'E2EPlayer',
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
