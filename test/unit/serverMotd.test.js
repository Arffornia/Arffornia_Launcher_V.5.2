import net from 'net'
import { afterEach, describe, expect, it } from 'vitest'
import {
  componentText,
  parseStatusResponse,
  pingServer,
  splashesFromDescription,
  splashLine
} from '../../src/main/serverMotd'

const header = (text) => [{ bold: true, text: 'Arffornia' }, ' ', { color: 'gray', text }, '\n']
const PROXY_DESCRIPTION = {
  translate: 'arffornia.motd.pick',
  fallback: '%1$s',
  with: [
    {
      text: '',
      extra: [...header('modded survival 1.21.1'), { color: 'aqua', text: 'Your factory.' }]
    },
    { text: '', extra: [...header('survie moddée 1.21.1'), { color: 'aqua', text: 'Ton usine.' }] }
  ]
}

function statusPacket(json) {
  const body = Buffer.from(JSON.stringify(json), 'utf8')
  const varInt = (n) => {
    const out = []
    do {
      let b = n & 0x7f
      n >>>= 7
      if (n) b |= 0x80
      out.push(b)
    } while (n)
    return Buffer.from(out)
  }
  const payload = Buffer.concat([varInt(0), varInt(body.length), body])
  return Buffer.concat([varInt(payload.length), payload])
}

describe('server splash', () => {
  it('reads one splash per language from the proxy pick component', () => {
    const splashes = splashesFromDescription(PROXY_DESCRIPTION)

    expect(splashes).toEqual({ en: 'Your factory.', fr: 'Ton usine.' })
  })

  it('gives the same line to every language for a plain MOTD with colour codes', () => {
    const splashes = splashesFromDescription('§3§lArffornia §8» §7survival\n§7Coffee loaded.')

    expect(splashes).toEqual({ en: 'Coffee loaded.', fr: 'Coffee loaded.' })
  })

  it('returns null for an empty MOTD', () => {
    expect(splashesFromDescription({ text: '  ' })).toBeNull()
  })

  it('uses the only line when the MOTD has one', () => {
    expect(splashLine('Just one line')).toBe('Just one line')
  })

  it('resolves translate arguments through the fallback template', () => {
    expect(componentText({ translate: 'x', fallback: '%2$s-%1$s', with: ['a', 'b'] })).toBe('b-a')
  })

  it('waits for the whole status packet before parsing it', () => {
    const full = statusPacket({ description: 'hi' })

    expect(parseStatusResponse(full.subarray(0, full.length - 3))).toBeNull()
    expect(parseStatusResponse(full)).toEqual({ description: 'hi' })
  })
})

describe('pingServer', () => {
  let server
  afterEach(() => server?.close())

  it('performs a status handshake and returns the server JSON', async () => {
    server = net.createServer((socket) => {
      socket.once('data', () => socket.write(statusPacket({ description: PROXY_DESCRIPTION })))
    })
    await new Promise((r) => server.listen(0, '127.0.0.1', r))

    const status = await pingServer(`127.0.0.1:${server.address().port}`)

    expect(splashesFromDescription(status.description).fr).toBe('Ton usine.')
  })
})
