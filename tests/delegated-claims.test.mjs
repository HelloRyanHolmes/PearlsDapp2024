import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { ethers } from 'ethers'
import { verifyAnnouncement, announcement, dispatchListing, STAKING, PEARLS } from '../utils/discordAnnouncements.mjs'
import { delegatedClaimInput, DELEGATION_MANAGER, DELEGATE_DESIGNATION, DELEGATE_IMPLEMENTATION } from '../utils/delegatedClaims.mjs'

const fixture=JSON.parse(fs.readFileSync(new URL('./fixtures/pearls-claim-delegated.json',import.meta.url),'utf8'))
const {hash,block,data}=fixture
const lookup=(method)=>Object.entries(data).find(([key])=>JSON.parse(key)[0]===method)?.[1]
const tx=lookup('eth_getTransactionByHash'),receipt=lookup('eth_getTransactionReceipt')
const trace=lookup('debug_traceTransaction')
const auth=Object.entries(data).find(([key])=>JSON.parse(key)[0]==='eth_getCode'&&JSON.parse(key)[1][0]===DELEGATION_MANAGER)[1]
const implementationCode=Object.entries(data).find(([key])=>JSON.parse(key)[0]==='eth_getCode'&&JSON.parse(key)[1][0]===DELEGATE_IMPLEMENTATION)[1]
const claim=trace=>trace.calls.flatMap(parent=>parent.calls||[]).find(frame=>frame.to.toLowerCase()===STAKING.toLowerCase())
const claimParent=trace=>trace.calls.find(parent=>(parent.calls||[]).some(frame=>frame.to.toLowerCase()===STAKING.toLowerCase()))
const iface=new ethers.utils.Interface(['function claimAll(uint256[])','function mint(address,uint256)'])
const mutate=(method,update)=>((m,p,v)=>m===method?update(v,p):v)

async function proof(change=(m,p,v)=>v,cutoff=block-1){
 return verifyAnnouncement(hash,async(method,params)=>{
   const key=JSON.stringify([method,params])
   assert.ok(key in data,'Unexpected fixture RPC: '+key)
   return change(method,params,structuredClone(data[key]))
 },cutoff,0,32,0,0)
}
test('actual public Dec24 MetaMask delegation claim verifies 42 NFTs, 175140 PEARLS, exact outer hash',async()=>{
 const result=await proof()
 assert.equal(result.status,'verified')
 assert.equal(result.listing.kind,'claim')
 assert.equal(result.listing.amount,ethers.utils.parseEther('175140').toString())
 assert.equal(result.listing.count,42)
 assert.equal(result.listing.hash,hash)
 assert.equal(result.listing.recipient,tx.from)
 assert.equal(result.listing.representativeId,'27')
 assert.deepEqual(result.listing.artIds,['27','20','146'])
 const p=announcement(result.listing)
 assert.ok(p.embeds[0].description.includes(hash))
 assert.equal(p.embeds[0].fields[0].value,'175,140 PEARLS')
 assert.equal(p.embeds[0].fields[1].value,'42')
 assert.ok(p.embeds[0].thumbnail.url.endsWith('/27'))
 assert.deepEqual(p.allowed_mentions,{parse:[]})
})
test('ethers v5 recognizes actual type4 receipt and response hash; app queues returned wrapper hash',()=>{
 const providerFormatter=new ethers.providers.Formatter()
 const t=providerFormatter.transactionResponse(tx),r=providerFormatter.receipt(receipt)
 assert.equal(t.type,4);assert.equal(t.hash,hash);assert.equal(r.transactionHash,hash);assert.equal(r.status,1)
 const source=fs.readFileSync(new URL('../components/Staking.jsx',import.meta.url),'utf8')
 const helper=fs.readFileSync(new URL('../utils/claimBatches.mjs',import.meta.url),'utf8')
 assert.match(source,/settleStakingTransaction\(walletAddress,transaction,queueAnnouncement\)/)
 const session=fs.readFileSync(new URL("../utils/stakingSession.mjs",import.meta.url),"utf8")
 assert.match(session,/onConfirmed\(receipt\.transactionHash\|\|hash\)/)
 assert.match(source,/onConfirmed:\s*queueAnnouncement/)
 assert.match(helper,/onConfirmed\(receipt\.transactionHash \|\| pendingHash\)/)
})
test('unsupported envelopes fail closed before any trace',async()=>{
 for(const change of [
  x=>{x.type='0x2';return x},
  x=>{x.chainId='0x1';return x},
  x=>{x.value='0x1';return x},
  x=>{x.input='0x12345678'+x.input.slice(10);return x},
  x=>{x.authorizationList=[];return x},
  x=>{x.authorizationList[0].address=ethers.constants.AddressZero;return x},
  x=>{x.authorizationList[0].chainId='0x1';return x},
 ])assert.equal((await proof(mutate('eth_getTransactionByHash',change))).status,'ignored')
 assert.equal((await proof(mutate('eth_getTransactionReceipt',r=>({...r,type:'0x2'})))).status,'ignored')
 assert.equal((await proof((m,p,v)=>['eth_getTransactionReceipt','eth_getTransactionByHash'].includes(m)?{...v,to:'0x'+'11'.repeat(20)}:v)).status,'ignored')
})
test('wrong manager runtime, sender designation, root identity, calldata, or claim path fail closed',async()=>{
 assert.equal((await proof((m,p,v)=>m==='eth_getCode'&&p[0]===DELEGATION_MANAGER?'0x1234':v)).status,'ignored')
 assert.equal((await proof((m,p,v)=>m==='eth_getCode'&&p[0]===tx.from?'0xef0100'+'11'.repeat(20):v)).status,'ignored')
 assert.equal((await proof((m,p,v)=>m==='eth_getCode'&&p[0]===DELEGATE_IMPLEMENTATION?'0x1234':v)).status,'ignored')
 for(const change of [
  t=>{t.from='0x'+'11'.repeat(20);return t},
  t=>{t.to='0x'+'11'.repeat(20);return t},
  t=>{t.input=t.input+'00';return t},
  t=>{t.type='STATICCALL';return t},
  t=>{t.error='execution reverted';return t},
  t=>{claimParent(t).error='execution reverted';return t},
  t=>{claimParent(t).from='0x'+'11'.repeat(20);return t},
  t=>{claimParent(t).to='0x'+'11'.repeat(20);return t},
  t=>{claimParent(t).input='0x12345678';return t},
  t=>{claimParent(t).value='0x1';return t},
  t=>{claim(t).type='DELEGATECALL';return t},
  t=>{claim(t).from='0x'+'11'.repeat(20);return t},
  t=>{claim(t).value='0x1';return t},
  t=>{claim(t).error='execution reverted';return t},
  t=>{claim(t).input+='00';return t},
  t=>{const f=claim(t);const ids=Array.from(iface.decodeFunctionData('claimAll',f.input)[0]);ids[1]=ids[0];f.input=iface.encodeFunctionData('claimAll',[ids]);return t},
  t=>{claimParent(t).calls.push(structuredClone(claim(t)));return t},
  t=>{const c=claim(t);claimParent(t).calls.splice(0,1);t.calls.push(c);return t},
 ])assert.equal((await proof(mutate('debug_traceTransaction',change))).status,'ignored')
})
test('all traced mint calls and logs must agree with each other and canonical receipt',async()=>{
 for(const change of [
  t=>{claim(t).calls.pop();return t},
  t=>{claim(t).calls[0].error='reverted';return t},
  t=>{claim(t).calls[0].from=tx.from;return t},
  t=>{claim(t).calls[0].value='0x1';return t},
  t=>{claim(t).calls[0].input=iface.encodeFunctionData('mint',[tx.from,1]);return t},
  t=>{const f=claim(t).calls[0],a=iface.decodeFunctionData('mint',f.input);f.input=iface.encodeFunctionData('mint',[ethers.constants.AddressZero,a[1]]);return t},
  t=>{claim(t).calls[0].logs.pop();return t},
  t=>{claim(t).calls[0].logs[0].data=ethers.utils.hexZeroPad('0x01',32);return t},
  t=>{claim(t).calls[0].logs[0].topics[2]=ethers.utils.hexZeroPad(ethers.constants.AddressZero,32);return t},
  t=>{t.logs.pop();return t},
  t=>{t.calls.push({type:'CALL',from:tx.from,to:PEARLS,input:'0x12345678',value:'0x0'});return t},
  t=>{const x=structuredClone(claim(t).calls[0]);t.calls.push(x);return t},
 ])assert.equal((await proof(mutate('debug_traceTransaction',change))).status,'ignored')
 for(const change of [
  r=>({...r,logs:r.logs.slice(1)}),
  r=>({...r,logs:[...r.logs,r.logs[0]]}),
  r=>{r.logs[0].data=ethers.utils.hexZeroPad('0x01',32);return r},
  r=>{r.logs[0].removed=true;return r},
  r=>{r.logs[1].logIndex=r.logs[0].logIndex;return r},
  r=>({...r,status:'0x0'}),
 ])assert.equal((await proof(mutate('eth_getTransactionReceipt',change))).status,'ignored')
})
test('canonical depth, activation and unavailable trace fail closed without announcement',async()=>{
 assert.equal((await proof((m,p,v)=>v,block+1)).status,'ignored')
 assert.equal((await proof(mutate('eth_blockNumber',()=>ethers.utils.hexValue(block+10)))).status,'pending')
 assert.equal((await proof(mutate('eth_getBlockByNumber',v=>({...v,hash:'0x'+'22'.repeat(32)})))).status,'pending')
 assert.equal((await proof(mutate('debug_traceTransaction',()=>null))).status,'pending')
 await assert.rejects(()=>proof((m,p,v)=>{if(m==='debug_traceTransaction')throw Error('unsupported tracer');return v}))
 let calls=0
 assert.equal((await proof((m,p,v)=>m==='eth_getBlockByNumber'&&++calls>=3?{...v,hash:'0x'+'22'.repeat(32)}:v)).status,'pending')
})
test('delegated hash deduplicates against repeat verified hints, no live transport',async()=>{
 const result=await proof(),records=new Map()
 const store={async read(path){return records.get(path)||null},async write(path,value,version){const old=records.get(path);if((old?.version||null)!==version)return false;records.set(path,{value:structuredClone(value),version:String(Number(old?.version||0)+1)});return true}}
 let posts=0
 const send=async payload=>{posts++;assert.ok(payload.embeds[0].description.includes(hash));return {status:'sent',messageId:'123456789012345678'}}
 assert.equal((await dispatchListing(result.listing,store,send)).status,'sent')
 assert.equal((await dispatchListing(result.listing,store,send)).status,'sent')
 assert.equal(posts,1)
})
test('pure trace helper accepts actual canonical data without external I/O',()=>{
 assert.equal(delegatedClaimInput(tx,receipt,trace,auth,DELEGATE_DESIGNATION,implementationCode),claim(trace).input)
})

test('real Ethers Contract flow with isolated mocked provider returns only the actual delegated outer hash',async()=>{
 const ids=iface.decodeFunctionData('claimAll',claim(trace).input)[0].map(String)
 const {runClaimBatches}=await import('../utils/claimBatches.mjs')
 const requests=[],queued=[]
 const mock={
  async request({method,params=[]}) {
   requests.push(method)
   if(method==='eth_accounts')return [tx.from]
   if(method==='eth_chainId')return '0x89'
   if(method==='eth_blockNumber')return lookup('eth_blockNumber')
   if(method==='eth_estimateGas')return receipt.gasUsed
   if(method==='eth_sendTransaction'){
     assert.equal(params[0].to.toLowerCase(),STAKING.toLowerCase())
     assert.equal(params[0].data.toLowerCase(),claim(trace).input.toLowerCase())
     return hash
   }
   if(method==='eth_getTransactionByHash')return tx
   if(method==='eth_getTransactionReceipt')return receipt
   if(method==='eth_getBlockByNumber')return lookup('eth_getBlockByNumber')
   throw Error('Unexpected mock wallet RPC '+method)
  }
 }
 const provider=new ethers.providers.Web3Provider(mock,137)
 const contract=new ethers.Contract(STAKING,iface,provider.getSigner(tx.from))
 const result=await runClaimBatches(ids,{getContract:async()=>contract,onConfirmed:h=>queued.push(h)})
 assert.equal(result.status,'complete',result.error?.message)
 assert.equal(result.completed,42)
 assert.deepEqual(queued,[hash])
 assert.equal(requests.filter(m=>m==='eth_sendTransaction').length,1)
})

test('synthetic later type2 through exactly the same manager needs active block-specific EIP-7702 designation and identical trace evidence',async()=>{
 const type2=(m,p,v)=>{
  if(m==='eth_getTransactionByHash'){v.type='0x2';delete v.authorizationList}
  if(m==='eth_getTransactionReceipt')v.type='0x2'
  if(m==='eth_getCode'&&p[0]===tx.from&&p[1]===ethers.utils.hexValue(block-1))return DELEGATE_DESIGNATION
  return v
 }
 const r=await proof(type2)
 assert.equal(r.status,'verified')
 assert.equal(r.listing.count,42);assert.equal(r.listing.amount,ethers.utils.parseEther('175140').toString())
 assert.equal((await proof((m,p,v)=>m==='eth_getCode'&&p[0]===tx.from?'0x':type2(m,p,v))).status,'ignored')
 assert.equal((await proof((m,p,v)=>m==='debug_traceTransaction'?null:type2(m,p,v))).status,'pending')
 assert.equal((await proof((m,p,v)=>m==='eth_getCode'&&p[0]===tx.from&&p[1]===ethers.utils.hexValue(block-1)?'0x':type2(m,p,v))).status,'ignored')
 assert.equal((await proof((m,p,v)=>m==='eth_getCode'&&p[0]===tx.from&&p[1]===ethers.utils.hexValue(block-1)?null:type2(m,p,v))).status,'pending')
 assert.equal((await proof((m,p,v)=>{v=type2(m,p,v);if(m==='debug_traceTransaction')claimParent(v).error='reverted';return v})).status,'ignored')
 assert.equal((await proof((m,p,v)=>{v=type2(m,p,v);if(m==='eth_getTransactionByHash')v.authorizationList=tx.authorizationList;return v})).status,'ignored')
})
