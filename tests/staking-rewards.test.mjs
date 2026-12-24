import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { ethers } from 'ethers'
import { openSea } from '../utils/listingActions.mjs'
import abi from '../utils/newAbis/stakingpearlabi.js'
import { stakingRows, stakingRewardLabel } from '../utils/stakingRewards.mjs'

const iface = new ethers.utils.Interface(abi)
function contractRows(rows) {
  // Round-trip the real contract tuple ABI. No wallet or signing is needed.
  const encoded = iface.encodeFunctionResult('fetchMyNfts', [rows])
  return iface.decodeFunctionResult('fetchMyNfts', encoded)[0]
}

test('staked zero shows actual claimable zero, positive displays exact earned PEARLS', () => {
  const [zero, positive, tiny] = stakingRows(contractRows([
    [101, 0, 1], [102, ethers.utils.parseEther('12.345678901234567890'), 1], [103, 1, 1],
  ]))
  assert.equal(zero.stakeType, 1)
  assert.equal(stakingRewardLabel(zero), 'Claimable: 0.0 PEARLS')
  assert.equal(stakingRewardLabel(positive), 'Claimable: 12.34567890123456789 PEARLS')
  assert.equal(stakingRewardLabel(tiny), 'Claimable: 0.000000000000000001 PEARLS')
})

test('unstaked card prompt depends on staking state, not a numeric balance', () => {
  const [zero, positive] = stakingRows(contractRows([[201, 0, 0], [202, ethers.utils.parseEther('5'), 0]]))
  assert.equal(stakingRewardLabel(zero), 'Stake to get rewards')
  assert.equal(stakingRewardLabel(positive), 'Stake to get rewards')
})

test('unavailable reward is never presented as a known zero or an unstaked prompt', () => {
  for (const reward of [undefined, null, '', 'NaN', 'unknown'])
    assert.equal(stakingRewardLabel({ stakeType: 1, reward }), 'Reward unavailable')
  assert.equal(stakingRewardLabel(null), 'Reward unavailable')
  assert.throws(() => stakingRows([[1, undefined, 1]]))
})

test('card uses the fetched wallet tuple and preserves explicit loading and retry states', () => {
  const source = fs.readFileSync(new URL('../components/Staking.jsx', import.meta.url),'utf8')
  assert.match(source, /contract\.fetchMyNfts\(\{ from: address \}\)\.then\(rows/)
  assert.match(source, /const items = stakingRows\(rows\)/)
  assert.match(source, /current = result\?\.address === address \? result : null/)
  assert.match(source, /displayNFT = current\?\.items \|\| \[\]/)
  assert.match(source, /!current && <p>Loading Pearls/)
  assert.match(source, /current\?\.error && <button[^\r\n]*>Could not load Pearls\. Try again/)
  assert.match(source, /\{stakingRewardLabel\(item\)\}/)
  assert.doesNotMatch(source, /Number\(item\.reward\)>0/)
})

test('staking NFT artwork points to the exact Polygon OpenSea item without a transaction', () => {
  const config = fs.readFileSync(new URL('../utils/contractAdds.jsx', import.meta.url), 'utf8')
  const collection = '0x76840d45545c525be93576864288A7e2800144c7'
  assert.match(config, new RegExp('pearlNFT\\s*:\\s*"' + collection + '"'))
  const [item] = stakingRows(contractRows([[2043, 0, 1]]))
  assert.equal(openSea(collection, item.tokenId), 'https://opensea.io/item/polygon/0x76840d45545c525be93576864288a7e2800144c7/2043')
  const source = fs.readFileSync(new URL('../components/Staking.jsx', import.meta.url), 'utf8')
  assert.match(source, /openSeaHref=\{openSea\(contractAdds\.pearlNFT, item\.tokenId\)\}/)
  assert.match(source, /pointer-events-none group-hover:hidden/)
  const art = fs.readFileSync(new URL('../components/NFTArt.jsx', import.meta.url), 'utf8')
  assert.match(art, /<a href=\{openSeaHref\} target="_blank" rel="noopener noreferrer"/)
  assert.match(art, /if \(!urls\[attempt\]\) return <button type="button"/)
  assert.match(art, /\{image\}<\/a> : image/)
})
