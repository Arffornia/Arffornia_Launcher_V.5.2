// Preloaded into the Electron main process (NODE_OPTIONS=--require) by the E2E tests that need
// Microsoft login mocked or the network cut. Playwright routes only cover the renderer; the
// main process talks to Microsoft, Azul and the mod hosts through Node, which is faked here.
const dns = require('dns')
const Module = require('module')

globalThis.e2eRefreshTokens = []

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
    createLink() {
      return 'https://login.live.com/oauth20_authorize.srf'
    }
    async launch() {
      return fakeXboxManager
    }
    async refresh(refreshToken) {
      globalThis.e2eRefreshTokens.push(refreshToken)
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
