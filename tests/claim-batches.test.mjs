import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { ethers } from 'ethers'
import { claimableTokenIds, runClaimBatches, claimErrorMessage, MAX_CLAIM_BATCH } from '../utils/claimBatches.mjs'

const ids = n => Array.from({length:n}, (_, i) => String(i+1))
function harness({ rejectAt, failReceiptAt, pendingAt, estimateReject, estimateGas } = {}) {
  const submits = [], confirms = [], progress = [], pending = [], settled = []
  let waiting = false
  let calls = 0
  const contract = {
    estimateGas: { claimAll: async batch => {
      assert.equal(waiting, false)
      if (estimateReject && batch.length > estimateReject) throw Object.assign(Error('cannot estimate gas'), {code:'UNPREDICTABLE_GAS_LIMIT'})
      return ethers.BigNumber.from(estimateGas?.(batch) ?? 100_000 + batch.length * 20_000)
    }},
    claimAll: async (batch, {gasLimit}) => {
      assert.equal(waiting, false)
      calls++
      if (calls === rejectAt) throw Object.assign(Error('User rejected'), {code:4001})
      assert.ok(batch.length <= MAX_CLAIM_BATCH)
      assert.ok(gasLimit.lte(6_000_000))
      const hash = '0x'+String(calls).padStart(64,'0')
      submits.push([...batch])
      waiting = true
      return { hash, nonce: calls, wait: async () => {
        waiting = false
        if (calls === pendingAt) throw Error('RPC timed out')
        return {status: calls === failReceiptAt ? 0 : 1, transactionHash: hash}
      }}
    },
  }
  return { submits, confirms, progress, pending, settled, opts: {
    getContract: async () => contract,
    onProgress: value => progress.push(value),
    onConfirmed: hash => confirms.push(hash),
    onSubmit: (hash,nonce) => pending.push({hash,nonce}),
    onSettled: hash => settled.push(hash),
  }}
}

test('only fresh, staked, positive-reward, unique NFT ids are eligible; tiny exact rewards are retained', () => {
  assert.deepEqual(claimableTokenIds([
    {tokenId:1,stakeType:0,reward:'99.0'},
    {tokenId:2,stakeType:1,reward:'0.0'},
    {tokenId:3,stakeType:1,reward:'0.000000000000000001'},
    {tokenId:3,stakeType:1,reward:'1.0'},
    {tokenId:4,stakeType:1,reward:'bad'},
    {tokenId:5,stakeType:1,reward:'123.45'},
  ]), ['3','5'])
})
for (const count of [0,13,106,333]) {
  test(`${count} eligible NFTs proceed in bounded, sequential confirmed batches`, async () => {
    const h = harness()
    const result = await runClaimBatches(ids(count), h.opts)
    assert.equal(result.status,'complete')
    assert.equal(result.completed,count)
    assert.deepEqual(h.submits.flat(),ids(count))
    assert.equal(h.confirms.length,Math.ceil(count/100))
    assert.deepEqual(h.pending.map(p=>p.hash),h.confirms)
    assert.deepEqual(h.settled,h.confirms)
    assert.equal(h.progress.filter(p=>p.phase==='approval').length,Math.ceil(count/100))
  })
}
test('wallet estimation failure splits batch before its first wallet prompt',async () => {
  const h = harness({estimateReject:30})
  const result = await runClaimBatches(ids(333),h.opts)
  assert.equal(result.completed,333)
  assert.ok(h.submits.every(b=>b.length <= 30))
  assert.deepEqual(h.submits.flat(),ids(333))
  assert.equal(h.confirms.length,h.submits.length)
})
test('oversized gas estimate reduces batch before signing',async () => {
  const h = harness({estimateGas:batch=>batch.length*100_000})
  const result = await runClaimBatches(ids(333),h.opts)
  assert.equal(result.completed,333)
  assert.ok(h.submits.every(b=>b.length<=50))
})
test('rejecting second wallet request stops immediately and retains confirmed first batch',async () => {
  const h = harness({rejectAt:2})
  const result = await runClaimBatches(ids(333),h.opts)
  assert.equal(result.status,'stopped'); assert.equal(result.completed,100)
  assert.equal(h.submits.length,1); assert.equal(h.confirms.length,1)
  assert.equal(result.pendingHash,undefined)
  assert.match(claimErrorMessage(result.error),/cancelled/)
  const fresh = harness()
  assert.equal((await runClaimBatches(ids(333).slice(100),fresh.opts)).completed,233)
  assert.deepEqual([...h.submits.flat(),...fresh.submits.flat()],ids(333))
})
test('reverted receipt stops subsequent requests and never announces a failed hash',async () => {
  const h = harness({failReceiptAt:2})
  const result = await runClaimBatches(ids(333),h.opts)
  assert.equal(result.status,'stopped'); assert.equal(result.completed,100)
  assert.equal(h.submits.length,2); assert.equal(h.confirms.length,1)
  assert.equal(h.settled.length,2); assert.equal(result.pendingHash,undefined)
})
test('unknown receipt retains pending hash, prevents next batch, never announces it',async () => {
  const h = harness({pendingAt:2})
  const result = await runClaimBatches(ids(333),h.opts)
  assert.equal(result.status,'stopped'); assert.equal(result.completed,100)
  assert.equal(h.submits.length,2); assert.equal(h.confirms.length,1)
  assert.equal(result.pendingHash,h.pending[1].hash); assert.equal(h.settled.length,1)
})
test('switching wallet between batches stops before another transaction', async () => {
  const h = harness()
  let count = 0
  const original = h.opts.getContract
  h.opts.getContract = async () => {
    if (++count > 2) throw Error('Reconnect the selected wallet')
    return original()
  }
  const result = await runClaimBatches(ids(333),h.opts)
  assert.equal(result.completed,100)
  assert.equal(h.submits.length,1)
})
test('stake page uses helper, fresh rewards, persistent pending check, display progress, and real announcement queue', () => {
  const source = fs.readFileSync(new URL('../components/Staking.jsx',import.meta.url),'utf8')
  const fn = source.slice(source.indexOf('async function claimAll'),source.indexOf('async function softStake('))
  assert.match(fn,/freshItems\(walletAddress\)/)
  assert.match(source,/fetchMyNfts\(\{ from: walletAddress \}\)/)
  assert.match(fn,/claimableTokenIds\(items\)/)
  assert.match(fn,/runClaimBatches\(tokenIds/)
  assert.match(source,/await activeSigner\(walletAddress\)/)
  assert.match(fn,/onConfirmed:\s*queueAnnouncement/)
  assert.match(fn,/reconcileStakingPending\(walletAddress,polygonReads\(\),queueAnnouncement\)/)
  const session=fs.readFileSync(new URL("../utils/stakingSession.mjs",import.meta.url),"utf8")
  assert.match(session,/getTransactionReceipt\(previous.hash\)/)
  assert.match(session,/getTransactionCount\(address,'latest'\)/)
  assert.match(source,/role="status" aria-live="polite"/)
  assert.match(source,/disabled=\{claimBusy \|\| loader\}/)
  assert.doesNotMatch(fn,/displayNFT\.map/)
})
