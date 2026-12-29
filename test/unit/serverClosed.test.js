import { beforeEach, describe, expect, it, vi } from 'vitest'

const get = vi.hoisted(() => vi.fn())
vi.mock('axios', () => ({ default: { get } }))

const { isServerClosed } = await import('../../src/main/serverClosed')

const logger = { warn: vi.fn() }
const ask = () => isServerClosed('test.arffornia.com:25566', { logger })

beforeEach(() => {
  get.mockReset()
})

describe('isServerClosed', () => {
  it('is true when the status service says the server is offline', async () => {
    get.mockResolvedValue({ data: { online: false } })

    expect(await ask()).toBe(true)
    expect(get.mock.calls[0][0]).toBe(
      'https://api.mcstatus.io/v2/status/java/test.arffornia.com:25566'
    )
  })

  it('is false when the server is online', async () => {
    get.mockResolvedValue({ data: { online: true } })

    expect(await ask()).toBe(false)
  })

  it('lets the player in when the status service cannot be reached', async () => {
    get.mockRejectedValue(new Error('timeout of 3000ms exceeded'))

    expect(await ask()).toBe(false)
  })
})
