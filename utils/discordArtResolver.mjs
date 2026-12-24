import { lookup } from 'node:dns/promises'
import { request } from 'node:https'
import { BlockList, isIP } from 'node:net'
import { utils } from 'ethers'

const providers = ['https://polygon-bor-rpc.publicnode.com', 'https://polygon.drpc.org']
const gateways = ['https://ipfs.filebase.io/ipfs/', 'https://ipfs.io/ipfs/', 'https://gateway.lighthouse.storage/ipfs/']
const blocked = new BlockList()
for (const prefix of ['0.0.0.0/8', '10.0.0.0/8', '100.64.0.0/10', '127.0.0.0/8',
  '169.254.0.0/16', '172.16.0.0/12', '192.0.0.0/24', '192.0.2.0/24',
  '192.88.99.0/24', '192.168.0.0/16', '198.18.0.0/15', '198.51.100.0/24',
  '203.0.113.0/24', '224.0.0.0/3']) {
  const [ip, bits] = prefix.split('/')
  blocked.addSubnet(ip, Number(bits))
}

export function validToken(address, id) {
  return /^0x[0-9a-f]{40}$/i.test(address) && /^(0|[1-9]\d{0,77})$/.test(id) && BigInt(id) < 2n ** 256n
}

export function publicURL(value) {
  const u = new URL(value)
  if (u.protocol !== 'https:' || u.port || u.username || u.password || isIP(u.hostname) ||
      !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(u.hostname) || /(^|\.)(localhost|local|internal|vercel\.app|dapps\.tacotribe\.shop|oysterbar\.tacotribe\.shop)$/.test(u.hostname.replace(/\.$/, ''))) {
    throw new Error('Not a public HTTPS URL')
  }
  return u
}

// Token URLs are untrusted. Pin the validated public IPv4 address per request,
// including redirects, without forwarding cookies or visitor credentials.
async function download(value, limit, signal, body, redirects = 0) {
  const u = publicURL(value)
  const { address } = await lookup(u.hostname, { family: 4 })
  if (blocked.check(address)) throw new Error('Non-public destination')
  const res = await new Promise((resolve, reject) => {
    const req = request(u, {
      signal, agent: false, family: 4, lookup: (_, opts, done) => done(null, address, 4),
      method: body ? 'POST' : 'GET',
      headers: body ? { 'Content-Type': 'application/json' } : { Accept: 'application/json, image/*, */*' },
    }, resolve)
    req.on('error', reject)
    req.end(body)
  })
  if (!body && redirects < 3 && [301,302,303,307,308].includes(res.statusCode) && res.headers.location) {
    res.destroy()
    return download(new URL(res.headers.location, u), limit, signal, null, redirects + 1)
  }
  if (res.statusCode !== 200 || Number(res.headers['content-length']) > limit) {
    res.destroy()
    throw new Error('Unavailable response')
  }
  const chunks = []
  let size = 0
  for await (const chunk of res) {
    size += chunk.length
    if (size > limit) throw new Error('Oversized response')
    chunks.push(chunk)
  }
  return { bytes: Buffer.concat(chunks), base: u.href }
}

export function locations(uri, base) {
  const value = uri.trim()
  if (/^data:/i.test(value)) return [value]
  if (/^ar:\/\//i.test(value)) return ['https://arweave.net/' + value.slice(5)]
  let path
  let original
  if (/^ipfs:\/\//i.test(value)) {
    path = value.replace(/^ipfs:\/\/(ipfs\/)?/i, '')
  } else {
    const u = new URL(value, base)
    if (u.protocol === 'http:') u.protocol = 'https:'
    original = publicURL(u).href
    const subdomain = u.hostname.match(/^([a-z0-9]+)\.ipfs\./)
    if (subdomain) path = subdomain[1] + u.pathname + u.search
    else if (u.pathname.startsWith('/ipfs/')) path = u.pathname.slice(6).replace(/^(?:%20|\s)+/i, '') + u.search
  }
  if (!path) return [original]
  if (!/^[a-z0-9]{32,120}(?:[/?]|$)/i.test(path)) throw new Error('Invalid IPFS path')
  return [...new Set([...gateways.map(g => g + path), original].filter(Boolean))]
}

export function imageType(bytes) {
  const head = bytes.subarray(0, 1024).toString()
  if (bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return 'image/png'
  if (bytes.subarray(0, 3).toString('hex') === 'ffd8ff') return 'image/jpeg'
  if (/^GIF8[79]a/.test(head)) return 'image/gif'
  if (head.startsWith('RIFF') && head.slice(8,12) === 'WEBP') return 'image/webp'
  if (head.slice(4,12) === 'ftypavif') return 'image/avif'
  if (/^\s*(?:<\?xml[^>]+>\s*)?<svg[\s>]/i.test(head)) return 'image/svg+xml'
  return null
}

function inline(value, limit) {
  const comma = value.indexOf(',')
  if (comma < 0) throw new Error('Invalid data URI')
  const content = value.slice(comma + 1)
  const bytes = /;base64$/i.test(value.slice(0, comma))
    ? Buffer.from(content, 'base64') : Buffer.from(decodeURIComponent(content))
  if (bytes.length > limit) throw new Error('Oversized data URI')
  return { bytes }
}

async function first(items, action) {
  for (const item of items) {
    try { return await action(item) } catch { /* try the next independent source */ }
  }
  throw new Error('No artwork available')
}

const metadataLimit = 2 * 1024 * 1024
const imageLimit = 16 * 1024 * 1024

async function resolveChainArt(address, id, get) {
  if (!validToken(address, id)) throw new Error('Invalid token')
  const hex = BigInt(id).toString(16).padStart(64, '0')
  const expand = str => str.replace(/\{id\}|%7Bid%7D/gi, hex)
  const until = Date.now() + 15000
  const timer = ms => {
    const left = until - Date.now()
    if (left <= 0) throw new Error('Timed out')
    return AbortSignal.timeout(Math.min(left, ms))
  }
  // Read tokenURI(uint256) or uri(uint256) without a signer.
  const uri = await first(['0xc87b56dd', '0x0e89341c'], selector => first(providers, async provider => {
    const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call',
      params: [{ to: address, data: selector + hex }, 'latest'] })
    const { bytes } = await get(provider, 2 * metadataLimit, timer(3200), body)
    const [result] = utils.defaultAbiCoder.decode(['string'], JSON.parse(bytes.toString()).result)
    if (!result) throw new Error('No token URI')
    return expand(result)
  }))
  const read = (url, size) => /^data:/i.test(url)
    ? inline(url, size) : get(url, size, timer(size === imageLimit ? 8500 : 5400))
  const token = await first(locations(uri), async url => {
    const { bytes, base } = await read(url, metadataLimit)
    const type = imageType(bytes)
    if (type) return { bytes, type }
    const json = JSON.parse(bytes.toString().replace(/^\uFEFF/, ''))
    let image = json.image || json.image_url || json.image_data
    if (typeof image === 'object') image = image?.url
    if (typeof image !== 'string' || !image.trim()) throw new Error('No image')
    if (image.trim().startsWith('<svg')) return { bytes: Buffer.from(image), type: 'image/svg+xml' }
    return { urls: locations(expand(image), base) }
  })
  if (token.type) return token
  return first(token.urls, async url => {
    const { bytes } = await read(url, imageLimit)
    const type = imageType(bytes)
    if (!type) throw new Error('Not an image')
    return { bytes, type }
  })
}

/** Public marketplace cache fallback. Verify exact item identity and image host before downloading. */
async function resolveMarketplaceArt(address, id, get) {
  const item = 'https://opensea.io/item/polygon/' + address.toLowerCase() + '/' + id
  const { bytes } = await get(item, 2 * metadataLimit, AbortSignal.timeout(4500))
  const html = bytes.toString()
  for (const tag of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    let product
    try { product = JSON.parse(tag[1]) } catch { continue }
    if (product?.['@type'] !== 'Product' || String(product.sku) !== id ||
        String(product.url).toLowerCase().replace(/\/$/, '') !== item) continue
    const url = typeof product.image === 'string' ? publicURL(product.image) : null
    if (!url || !/(^|\.)seadn\.io$/i.test(url.hostname) ||
        !url.pathname.toLowerCase().startsWith('/polygon/' + address.toLowerCase() + '/')) continue
    const { bytes: image } = await get(url.href, imageLimit, AbortSignal.timeout(7000))
    const type = imageType(image)
    if (type) return { bytes: image, type }
  }
  throw new Error('No verified marketplace artwork available')
}
export async function resolveArt(address, id, get = download) {
  if (!validToken(address,id)) throw new Error('Invalid token')
  try { return await resolveChainArt(address,id,get) }
  catch { return resolveMarketplaceArt(address,id,get) }
}
