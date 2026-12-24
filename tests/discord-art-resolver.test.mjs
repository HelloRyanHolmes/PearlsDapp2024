import test from 'node:test'
import assert from 'node:assert/strict'
import { utils } from 'ethers'
import { resolveArt, validToken, locations, publicURL } from '../utils/discordArtResolver.mjs'

const address = '0x' + '1'.repeat(40)
const cid = 'bafybeihzyj2llmktqysywwqakunwcdhfqkocr23dbh4y2m6wcid57j4bs4'
const png = Buffer.from('89504e470d0a1a0a', 'hex')
const abi = uri => ({ bytes: Buffer.from(JSON.stringify({
  result: utils.defaultAbiCoder.encode(['string'], [uri]),
})) })

test('preserves uint256 IDs and rejects invalid parameters', () => {
  assert.ok(validToken(address, String(2n ** 256n - 1n)))
  for (const id of ['-1', '1.2', '00', '1?a', String(2n ** 256n)]) assert.ok(!validToken(address,id))
  assert.ok(!validToken('0xabc', '1'))
})

test('handles path and subdomain IPFS, Arweave and relative HTTPS', () => {
  const expected = 'https://ipfs.filebase.io/ipfs/' + cid + '/1.png'
  for (const uri of ['ipfs://' + cid + '/1.png', 'ipfs://ipfs/' + cid + '/1.png',
    'https://' + cid + '.ipfs.nftstorage.link/1.png', 'https://gateway.lighthouse.storage/ipfs/' + cid + '/1.png']) {
    assert.equal(locations(uri)[0], expected)
  }
  assert.equal(locations('ar://abc')[0], 'https://arweave.net/abc')
  assert.equal(locations('./image.jpg','https://example.org/dir/token.json')[0], 'https://example.org/dir/image.jpg')
})

test('rejects non-public or non-HTTPS destinations', () => {
  for (const uri of ['http://example.org', 'file:///x', 'https://localhost', 'https://127.0.0.1',
    'https://[::1]', 'https://user@example.org', 'https://example.org:8000']) {
    assert.throws(() => publicURL(uri))
  }
})

test('ERC721 retries providers and gateways, ignores HTML posing as artwork', async () => {
  let calls = 0
  const result = await resolveArt(address, '5054', async (url, limit, signal, body) => {
    if (body) {
      if (!calls++) throw Error('provider offline')
      assert.equal(JSON.parse(body).method, 'eth_call')
      return abi('ipfs://' + cid + '/5054.json')
    }
    if (url.includes('filebase')) return {bytes:Buffer.from('<html>blocked</html>')}
    if (url.endsWith('.json')) return {bytes:Buffer.from(JSON.stringify({image:'ipfs://' + cid + '/5054.png'}))}
    return {bytes:png}
  })
  assert.equal(result.type, 'image/png')
})

test('ERC1155 uses 64-digit hexadecimal template IDs for metadata and artwork', async () => {
  const id = 2n ** 80n + 123n
  const padded = id.toString(16).padStart(64, '0')
  const result = await resolveArt(address, String(id), async (url, limit, signal, body) => {
    if (body) {
      if (JSON.parse(body).params[0].data !== '0x0e89341c' + padded) throw Error()
      return abi('https://example.org/{id}.json')
    }
    if (url === 'https://example.org/' + padded + '.json') return {bytes:Buffer.from('{"image_url":"https://example.org/{id}.png"}')}
    assert.equal(url, 'https://example.org/' + padded + '.png')
    return {bytes:png}
  })
  assert.equal(result.type, 'image/png')
})

test('inline JSON and SVG and unavailable metadata', async () => {
  const json = JSON.stringify({image_data:'<svg xmlns="http://www.w3.org/2000/svg"></svg>'})
  const result = await resolveArt(address,'0',async()=>abi('data:application/json;base64,' + Buffer.from(json).toString('base64')))
  assert.equal(result.type, 'image/svg+xml')
  await assert.rejects(resolveArt(address,'1',async()=>abi('data:application/json,%7B%7D')))
})

test('recovers an unavailable public NFT image from an exact matching marketplace item', async () => {
  const item = 'https://opensea.io/item/polygon/' + address + '/2043'
  const image = 'https://i2c.seadn.io/polygon/' + address + '/asset.png'
  const product = {"@type":"Product",sku:"2043",url:item,image}
  const result = await resolveArt(address,'2043', async (url, limit, signal, body) => {
    if (body) return abi('ipfs://' + cid + '/2043.json')
    if (url === item) return {bytes:Buffer.from('<script type="application/ld+json">'+JSON.stringify(product)+'</script>')}
    if (url === image) return {bytes:png}
    throw Error('Original unavailable')
  })
  assert.equal(result.type,'image/png')
})
test('marketplace fallback rejects another token and a non-marketplace image', async () => {
  const item = 'https://opensea.io/item/polygon/' + address + '/2043'
  for (const product of [
    {"@type":"Product",sku:"2044",url:item,image:'https://i2c.seadn.io/polygon/'+address+'/asset.png'},
    {"@type":"Product",sku:"2043",url:item,image:'https://example.org/asset.png'},
  ]) {
    const requests=[]
    await assert.rejects(resolveArt(address,'2043', async (url, limit, signal, body)=>{
      requests.push(url)
      if(body) return abi('ipfs://' + cid + '/2043.json')
      if(url===item) return {bytes:Buffer.from('<script type="application/ld+json">'+JSON.stringify(product)+'</script>')}
      throw Error('Original unavailable')
    }))
    assert.ok(!requests.includes(product.image))
  }
})
