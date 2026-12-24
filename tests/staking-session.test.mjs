import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { beginStakingAction, rememberStakingPending, getStakingPending, forgetStakingPending, reconcileStakingPending, settleStakingTransaction } from '../utils/stakingSession.mjs'
import { reconcile } from '../utils/walletAccounts.mjs'

const main='0x'+'11'.repeat(20),secondary='0x'+'22'.repeat(20),other='0x'+'33'.repeat(20)
const h1='0x'+'a1'.repeat(32),h2='0x'+'a2'.repeat(32)
function storage(){const values=new Map();return {getItem:key=>values.get(key)||null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)}}

test('wallet action lock survives component remount, isolates secondary from main, and releases exactly once',()=>{
 const endSecondary=beginStakingAction(secondary)
 assert.equal(typeof endSecondary,'function')
 assert.equal(beginStakingAction(secondary),null)
 const endMain=beginStakingAction(main);assert.equal(typeof endMain,'function')
 endSecondary()
 const another=beginStakingAction(secondary);assert.equal(typeof another,'function')
 endSecondary();assert.equal(beginStakingAction(secondary),null)
 another();endMain()
})
test('confirmed single action queues real receipt hash even after original component disappears; other wallet unaffected',async()=>{
 const store=storage(),queued=[]
 let finish
 const promise=settleStakingTransaction(secondary,{hash:h1,nonce:3,wait:()=>new Promise(resolve=>{finish=resolve})},hash=>queued.push(hash),store)
 assert.equal(getStakingPending(secondary,store).hash,h1)
 assert.equal(getStakingPending(main,store),null)
 finish({status:1,from:secondary,transactionHash:h1})
 await promise
 assert.deepEqual(queued,[h1]);assert.equal(getStakingPending(secondary,store),null)
 // Same receipt status cannot replay via the persistent pending record after completion.
 await reconcileStakingPending(secondary,{getTransactionReceipt:()=>assert.fail()},hash=>queued.push(hash),store)
 assert.deepEqual(queued,[h1])
})
test('unknown receipt stays pending, blocks a fresh request until proof, then clears only original hash',async()=>{
 const store=storage(),queued=[]
 await assert.rejects(settleStakingTransaction(secondary,{hash:h1,nonce:3,wait:async()=>{throw Error('RPC offline')}},hash=>queued.push(hash),store),/offline/)
 assert.equal(getStakingPending(secondary,store).hash,h1)
 const reader={getTransactionReceipt:async()=>null,getTransactionCount:async()=>3}
 await assert.rejects(reconcileStakingPending(secondary,reader,hash=>queued.push(hash),store),e=>e.code==='PENDING_CLAIM'&&e.pendingHash===h1)
 assert.deepEqual(queued,[])
 await reconcileStakingPending(secondary,{getTransactionReceipt:async()=>({status:1,from:secondary,transactionHash:h1})},hash=>queued.push(hash),store)
 assert.deepEqual(queued,[h1]);assert.equal(getStakingPending(secondary,store),null)
 rememberStakingPending(secondary,h2,4,store);forgetStakingPending(secondary,h1,store)
 assert.equal(getStakingPending(secondary,store).hash,h2)
 forgetStakingPending(secondary,h2,store)
})
test('a failed or wrong-wallet receipt cannot queue a success and unknown outcomes are not silently cleared',async()=>{
 const store=storage(),queued=[]
 await assert.rejects(settleStakingTransaction(secondary,{hash:h1,nonce:3,wait:async()=>({status:0,from:secondary,transactionHash:h1})},hash=>queued.push(hash),store))
 assert.deepEqual(queued,[]);assert.equal(getStakingPending(secondary,store),null)
 rememberStakingPending(secondary,h2,4,store)
 await assert.rejects(reconcileStakingPending(secondary,{getTransactionReceipt:async()=>({status:1,from:main,transactionHash:h2})},hash=>queued.push(hash),store))
 assert.equal(getStakingPending(secondary,store).hash,h2)
 assert.deepEqual(queued,[])
 forgetStakingPending(secondary,h2,store)
})
function config(connector,address){return {connector,status:'connected',data:{account:address},setState(fn){Object.assign(this,fn(this))},clearState(){this.status='disconnected'}}}
test('unchanged authorized primary/secondary event restores only explicit same-provider selection',()=>{
 const connector={},provider={}
 const c=config(connector,main)
 const choice=reconcile(c,connector,main,[main,secondary],null,secondary,provider)
 assert.equal(c.data.account,secondary)
 // Wagmi's repeated accountsChanged event temporarily resets to the old primary.
 c.data.account=main
 const restored=reconcile(c,connector,main,[main,secondary],choice,undefined,provider)
 assert.equal(restored.address,secondary);assert.equal(c.data.account,secondary)
 // A genuine new primary/reorder releases the old explicit choice.
 c.data.account=other
 const changed=reconcile(c,connector,other,[other,secondary,main],restored,undefined,provider)
 assert.equal(changed.address,other)
 // Removal and provider/connector changes do not carry the previous choice.
 c.data.account=main
 assert.equal(reconcile(c,connector,main,[main],choice,undefined,provider).address,main)
 assert.equal(reconcile(c,connector,main,[main,secondary],choice,undefined,{}).address,main)
 const newConnector={};c.connector=newConnector
 assert.equal(reconcile(c,newConnector,main,[main,secondary],choice,undefined,provider).address,main)
})
test('staking page success handlers refresh in place, no account reset/reload/navigation, and scope async reads',()=>{
 const source=fs.readFileSync(new URL('../components/Staking.jsx',import.meta.url),'utf8')
 assert.doesNotMatch(source,/location\.reload|router\.(?:push|refresh|replace)|wallet_requestPermissions|setState\(/)
 assert.match(source,/selected\.address\?\.toLowerCase\(\)===walletAddress\.toLowerCase\(\)/)
 assert.match(source,/selected\.connector===connector/)
 assert.match(source,/revision===requestRevision\.current/)
 assert.match(source,/pearls-staking-refresh/)
 assert.match(source,/event\.detail\?\.address\?\.toLowerCase\(\)===address\?\.toLowerCase\(\)/)
 assert.match(source,/settleStakingTransaction\(walletAddress,transaction,queueAnnouncement\)/)
 assert.match(source,/singleStakingAction\('claim',tokenId\)/)
 assert.match(source,/singleStakingAction\('softStake',tokenId\)/)
 assert.match(source,/singleStakingAction\('softStakeAll'\)/)
 assert.match(source,/onConfirmed:queueAnnouncement/)
 assert.match(source,/getContract:\(\)=>stakingSetup\(walletAddress\)/)
})

