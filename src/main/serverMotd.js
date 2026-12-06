import net from 'net'
import { promises as dns } from 'dns'

/**
 * The title splash of the Arffornia mod, read the same way: a server-list ping, line 2 of the MOTD.
 * Arffornia_Proxy answers a modern client with `{"translate":"arffornia.motd.pick","with":[en, fr]}`
 * and draws a new entry on every ping. mcstatus.io pings with a legacy protocol and only gets English.
 */
export const PICK_KEY = 'arffornia.motd.pick'
export const MOTD_LANGUAGES = ['en', 'fr']
const PROTOCOL_1_21_1 = 767
const TIMEOUT_MS = 5000
const MAX_RESPONSE_BYTES = 256 * 1024

/** Plain text of a chat component (string, array or object with text/extra/translate). */
export function componentText(component) {
  if (component == null) return ''
  if (typeof component === 'string') return component
  if (Array.isArray(component)) return component.map(componentText).join('')
  if (typeof component !== 'object') return String(component)
  let own = typeof component.text === 'string' ? component.text : ''
  if (typeof component.translate === 'string') {
    const args = Array.isArray(component.with) ? component.with.map(componentText) : []
    const template =
      typeof component.fallback === 'string' ? component.fallback : component.translate
    own = template.replace(/%(?:(\d+)\$)?s/g, (_, n) => args[n ? Number(n) - 1 : 0] ?? '')
  }
  return own + (Array.isArray(component.extra) ? component.extra.map(componentText).join('') : '')
}

/** Line 2 of a MOTD (line 1 when alone), formatting codes stripped; null when empty. */
export function splashLine(motd) {
  const lines = String(motd)
    .split(/\r?\n/)
    .map((l) => l.replace(/§[0-9a-fk-or]/gi, '').trim())
    .filter(Boolean)
  if (lines.length === 0) return null
  return lines.length > 1 ? lines[1] : lines[0]
}

/** `{ en, fr }` splash lines from a status `description`; null when there is none. */
export function splashesFromDescription(description) {
  const out = {}
  if (
    description &&
    typeof description === 'object' &&
    description.translate === PICK_KEY &&
    Array.isArray(description.with) &&
    description.with.length === MOTD_LANGUAGES.length
  ) {
    description.with.forEach((arg, i) => {
      const line = splashLine(componentText(arg))
      if (line) out[MOTD_LANGUAGES[i]] = line
    })
  } else {
    const line = splashLine(componentText(description))
    if (line) MOTD_LANGUAGES.forEach((language) => (out[language] = line))
  }
  return Object.keys(out).length ? out : null
}

function varInt(value) {
  const bytes = []
  let v = value >>> 0
  do {
    let byte = v & 0x7f
    v >>>= 7
    if (v) byte |= 0x80
    bytes.push(byte)
  } while (v)
  return Buffer.from(bytes)
}

function packet(id, body) {
  const payload = Buffer.concat([varInt(id), body])
  return Buffer.concat([varInt(payload.length), payload])
}

function readVarInt(buf, offset) {
  let value = 0
  for (let i = 0; i < 5; i++) {
    if (offset + i >= buf.length) return null
    const byte = buf[offset + i]
    value |= (byte & 0x7f) << (7 * i)
    if (!(byte & 0x80)) return { value, size: i + 1 }
  }
  throw new Error('VarInt too long')
}

/** The status JSON of a complete response packet, or null while more bytes are needed. */
export function parseStatusResponse(buf) {
  const length = readVarInt(buf, 0)
  if (!length) return null
  if (length.value > MAX_RESPONSE_BYTES) throw new Error('Status response too large')
  if (buf.length < length.size + length.value) return null
  let offset = length.size
  const id = readVarInt(buf, offset)
  if (id.value !== 0) throw new Error(`Unexpected packet ${id.value}`)
  offset += id.size
  const strLen = readVarInt(buf, offset)
  offset += strLen.size
  return JSON.parse(buf.subarray(offset, offset + strLen.value).toString('utf8'))
}

async function resolveAddress(address) {
  const [host, portText] = address.split(':')
  const port = Number(portText) || 25565
  if (net.isIP(host)) return { host, port }
  try {
    const [srv] = await dns.resolveSrv(`_minecraft._tcp.${host}`)
    if (srv) return { host: srv.name, port: srv.port }
  } catch {
    // No SRV record: connect to the address as written, like the game does.
  }
  return { host, port }
}

/** Pings `address` (`host:port`) and returns its status JSON. */
export async function pingServer(address) {
  const { host, port } = await resolveAddress(address)
  return new Promise((resolve, reject) => {
    const socket = net.connect({ host, port })
    let buf = Buffer.alloc(0)
    const fail = (err) => {
      socket.destroy()
      reject(err)
    }
    socket.setTimeout(TIMEOUT_MS, () => fail(new Error('Server ping timed out')))
    socket.on('error', fail)
    socket.on('connect', () => {
      const hostBytes = Buffer.from(host, 'utf8')
      const portBytes = Buffer.alloc(2)
      portBytes.writeUInt16BE(port)
      const handshake = Buffer.concat([
        varInt(PROTOCOL_1_21_1),
        varInt(hostBytes.length),
        hostBytes,
        portBytes,
        varInt(1)
      ])
      socket.write(packet(0, handshake))
      socket.write(packet(0, Buffer.alloc(0)))
    })
    socket.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk])
      try {
        const status = parseStatusResponse(buf)
        if (status) {
          socket.destroy()
          resolve(status)
        }
      } catch (err) {
        fail(err)
      }
    })
  })
}

/** Today's splash of the server at `address` as `{ en, fr }`, or null. */
export async function fetchServerSplash(address) {
  const status = await pingServer(address)
  return splashesFromDescription(status?.description)
}
