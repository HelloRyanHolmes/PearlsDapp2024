import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import {ethers} from "ethers"
import {verifyAnnouncement,announcement,dispatchListing,sendDiscord,makeHintGuard,PEARLS,RAFFLE,TREASURY} from "../utils/discordAnnouncements.mjs"
const load=kind=>JSON.parse(fs.readFileSync(new URL("./fixtures/pearls-"+kind+".json",import.meta.url),"utf8"))
const topic=ethers.utils.id("Transfer(address,address,uint256)")
const pearlLog=log=>log.address.toLowerCase()===PEARLS.toLowerCase()&&log.topics[0]===topic
const iface=new ethers.utils.Interface([
 "function fetchActiveRaffles() view returns (tuple(address,uint256,uint256,uint256,uint256,uint256,uint256,uint256,string,tuple(address,uint256)[])[])",
 "function endRaffleIndex() view returns (uint256)","function ownerOf(uint256) view returns (address)"
])
const expected={
 "claim-single":{kind:"claim",amount:"45 PEARLS",count:"1",id:"1582",wallet:"0xa249...3ef6"},
 "claim-all":{kind:"claim",amount:"285 PEARLS",count:"3",id:"4032",wallet:"0xa249...3ef6"},
 "claim-large":{kind:"claim",amount:"8,740 PEARLS",count:"19",id:"3347",wallet:"0xf841...e44e"},
 "ticket-one":{kind:"tickets",amount:"8,000 PEARLS",count:"4",remaining:"478",id:"5242",wallet:"0x4332...ebc6"},
 "ticket-two":{kind:"tickets",amount:"10,000 PEARLS",count:"4",remaining:"447",id:"5174",wallet:"0x4332...ebc6"},
 "raffle-creation":{kind:"raffle",id:"5242"},
 "raffle-winner":{kind:"winner",id:"5183",wallet:"0xc909...d749"},
 "stake-single":{kind:"stake",count:"1",id:"3705",wallet:"0xa8fd...c6ad"},
 "stake-all":{kind:"stake",count:"12",id:"3737",wallet:"0x66f0...fff8"}
}
function fixture(kind,mutate=(m,p,v)=>v){
 const {hash,block,data,claim}=load(kind)
 return {hash,block,claim,rpc:async(method,params)=>{
   const key=JSON.stringify([method,params])
   if(!(key in data))throw Error("Unexpected fixture RPC: "+method)
   return mutate(method,params,structuredClone(data[key]))
 }}
}
function proof({hash,block,claim,rpc}){
 return verifyAnnouncement(hash,rpc,claim===true?block-1:0,claim===false?block-1:0,32,claim==="raffle"?block-1:0,claim==="stake"?block-1:0)
}
for(const [name,e] of Object.entries(expected)){
 test(name+" actual archived receipt/state and compact/full artwork proof, fresh cutoff prevents replay",async()=>{
   const f=fixture(name),l=(await proof(f)).listing
   assert.ok(l);assert.equal(l.kind,e.kind);assert.equal(l.id||l.representativeId,e.id)
   const p=announcement(l),embed=p.embeds[0],json=JSON.stringify(p)
   assert.deepEqual(p.allowed_mentions,{parse:[]})
   assert.ok(json.includes("https://oysterbar.tacotribe.shop/"))
   assert.ok(!json.includes("tacotribe.shop/api/nft-art/"))
   assert.ok(!json.includes("dapps.tacotribe.shop"))
   assert.ok(!json.includes(" GUAC"))
   assert.ok(json.includes(f.hash))
   if(e.kind==="claim"||e.kind==="tickets"||e.kind==="stake"){
     assert.ok(embed.thumbnail.url.endsWith("/"+e.id));assert.equal(embed.image,undefined)
     assert.ok(embed.description.includes(e.wallet));assert.ok(!json.includes(l.recipient))
     if(e.amount)assert.ok(embed.fields.some(f=>f.value===e.amount&&f.inline))
     assert.ok(embed.fields.some(f=>f.value===e.count&&f.inline))
     if(e.remaining)assert.equal(embed.fields.find(f=>f.name==="Tickets remaining").value,e.remaining)
   }else{
     assert.ok(embed.image.url.endsWith("/"+e.id));assert.equal(embed.thumbnail,undefined)
     if(e.wallet)assert.ok(embed.fields.some(f=>f.value===e.wallet))
     if(e.kind==="raffle")assert.deepEqual(embed.fields.slice(1,4).map(f=>f.value),["2000 PEARLS","500","25"])
   }
   assert.equal((await verifyAnnouncement(f.hash,f.rpc,99608918,99608918,32,99608918,99608918)).status,"ignored")
   assert.equal((await verifyAnnouncement(f.hash,f.rpc,0,0,32,0)).status,"ignored")
 })
 test(name+" rejects failed/unrelated/malformed transactions and waits on unconfirmed/missing/reorg",async()=>{
   for(const change of [
     (m,p,v)=>m==="eth_getTransactionReceipt"?{...v,status:"0x0"}:v,
     (m,p,v)=>m==="eth_getTransactionByHash"||m==="eth_getTransactionReceipt"?{...v,to:PEARLS}:v,
     (m,p,v)=>m==="eth_getTransactionByHash"?{...v,input:"0x12345678"}:v,
     (m,p,v)=>m==="eth_getTransactionByHash"?{...v,input:v.input+"00"}:v
   ])assert.equal((await proof(fixture(name,change))).status,"ignored")
   for(const change of [
     (m,p,v)=>m==="eth_blockNumber"?ethers.utils.hexValue(load(name).block+1):v,
     (m,p,v)=>m==="eth_getBlockByNumber"?{...v,hash:"0x"+"00".repeat(32)}:v,
     (m,p,v)=>m==="eth_getTransactionReceipt"?null:v
   ])assert.equal((await proof(fixture(name,change))).status,"pending")
 })
}
test("real zero reward and soft stake cannot announce as claim",async()=>{
 assert.equal((await proof(fixture("claim-zero"))).status,"ignored")
 const f=fixture("claim-single",(m,p,v)=>m==="eth_getTransactionByHash"?{...v,input:"0x54b6810f"+v.input.slice(10)}:v)
 assert.equal((await proof(f)).status,"ignored")
})
test("claims reject forged or duplicate mint, wrong recipient, wrong origin and removed logs",async()=>{
 const wrong="0x"+"22".repeat(32)
 for(const changes of [
  logs=>logs.filter(x=>!pearlLog(x)),
  logs=>[...logs,...logs.filter(pearlLog)],
  logs=>logs.map(x=>pearlLog(x)?{...x,topics:[x.topics[0],wrong,x.topics[2]]}:x),
  logs=>logs.map(x=>pearlLog(x)?{...x,topics:[x.topics[0],x.topics[1],wrong]}:x),
  logs=>logs.map(x=>pearlLog(x)?{...x,removed:true}:x),
  logs=>logs.map(x=>pearlLog(x)?{...x,data:"0x"+"00".repeat(32)}:x),
 ])assert.equal((await proof(fixture("claim-single",(m,p,v)=>m==="eth_getTransactionReceipt"?{...v,logs:changes(v.logs)}:v))).status,"ignored")
})
test("tickets require deployed runtime and exact payment to fixed treasury, never mutable owner",async()=>{
 const owner="0x"+"00".repeat(12)+"b2b650ba37c8eaa37a000f0de0079289ec11e82"
 for(const changes of [
  logs=>logs.filter(x=>!pearlLog(x)),
  logs=>[...logs,...logs.filter(pearlLog)],
  logs=>logs.map(x=>pearlLog(x)?{...x,topics:[x.topics[0],x.topics[1],owner]}:x),
  logs=>logs.map(x=>pearlLog(x)?{...x,removed:true}:x),
  logs=>logs.map(x=>pearlLog(x)?{...x,data:"0x"+"00".repeat(32)}:x),
 ])assert.equal((await proof(fixture("ticket-one",(m,p,v)=>m==="eth_getTransactionReceipt"?{...v,logs:changes(v.logs)}:v))).status,"ignored")
 const f=fixture("ticket-one",(m,p,v)=>m==="eth_getCode"&&p[0].toLowerCase()===RAFFLE.toLowerCase()?"0x1234":v)
 assert.equal((await proof(f)).status,"ignored")
 assert.notEqual(TREASURY.toLowerCase(),"0xb2b650ba37c8eaa37a000f0de0079289ec11e82")
})
test("incomplete trace/hidden second raffle call omit exact remaining but retain verified payment and prize",async()=>{
 for(const change of [
   traces=>traces.slice(1),
   traces=>{traces[0].txHash="0x"+"00".repeat(32);return traces},
   traces=>{traces[0].result.calls=[...(traces[0].result.calls||[]),{type:"CALL",from:traces[0].result.from,to:RAFFLE,input:"0x00c2943c"}];return traces}
 ]){
   const r=await proof(fixture("ticket-one",(m,p,v)=>m==="debug_traceBlockByNumber"?change(v):v))
   assert.equal(r.status,"verified");assert.equal(r.listing.remaining,undefined)
   assert.ok(!announcement(r.listing).embeds[0].fields.some(f=>f.name==="Tickets remaining"))
 }
 const r=await proof(fixture("ticket-one",(m,p,v)=>{if(m==="debug_traceBlockByNumber")throw Error("provider unsupported");return v}))
 assert.equal(r.status,"verified");assert.equal(r.listing.remaining,undefined)
})
test("winner requires actual ERC721 transfer and final ownership proof",async()=>{
 for(const change of [
  (m,p,v)=>m==="eth_getTransactionReceipt"?{...v,logs:[]}:v,
  (m,p,v)=>m==="eth_call"&&p[0].data.startsWith(iface.getSighash("ownerOf"))?"0x"+"00".repeat(32):v,
  (m,p,v)=>m==="eth_call"&&p[0].data===iface.getSighash("endRaffleIndex")?"0x"+"00".repeat(32):v,
 ])assert.equal((await proof(fixture("raffle-winner",change))).status,"ignored")
})
test("new raffle must exist only after listing with exact current terms",async()=>{
 const f=fixture("raffle-creation",(m,p,v)=>{
   if(m==="eth_call"&&p[0].data===iface.getSighash("fetchActiveRaffles")&&p[1]!==ethers.utils.hexValue(load("raffle-creation").block)&&p[1]!==ethers.utils.hexValue(load("raffle-creation").block-1))
     return iface.encodeFunctionResult("fetchActiveRaffles",[[]])
   return v
 })
 assert.equal((await proof(f)).status,"ignored")
})
test("durable per-Pearls-contract hash CAS prevents repeated or ambiguous outbound posts, mock only",async()=>{
 const records=new Map();let version=0,sends=0
 const store={read:async k=>records.has(k)?structuredClone(records.get(k)):null,
  write:async(k,value,expected)=>{
   assert.ok(k.startsWith("pearls-announcements/v1/137/"))
   if((records.get(k)?.version||null)!==expected)return false
   records.set(k,{value:structuredClone(value),version:String(++version)});return true
  }}
 for(const name of ["claim-single","ticket-one","raffle-creation","raffle-winner","stake-all"]){
  const {listing}=await proof(fixture(name))
  const send=async p=>{sends++;assert.deepEqual(p.allowed_mentions,{parse:[]});return {status:"sent",messageId:"123456789012345678"}}
  await Promise.all(Array.from({length:12},()=>dispatchListing(listing,store,send,100)))
  assert.equal((await dispatchListing(listing,store,send,200)).status,"sent")
 }
 assert.equal(sends,5)
 const {listing}=await proof(fixture("claim-all"))
 const bad=async()=>{sends++;throw Error("timeout")}
 assert.equal((await dispatchListing(listing,store,bad,100)).status,"quarantined")
 assert.equal((await dispatchListing(listing,store,bad,200)).status,"quarantined")
 assert.equal(sends,6)
})
test("Discord transport mock verifies server wait and no mentions; guard coalesces",async()=>{
 const {listing}=await proof(fixture("ticket-one"))
 const payload=announcement(listing)
 const mock=async(url,opt)=>{
   assert.equal(url.searchParams.get("wait"),"true");assert.equal(opt.redirect,"error")
   assert.deepEqual(JSON.parse(opt.body).allowed_mentions,{parse:[]})
   return {ok:true,status:200,json:async()=>({id:"123456789012345678"})}
 }
 assert.deepEqual(await sendDiscord("https://discord.com/api/webhooks/123456789012345678/mock",payload,mock),{status:"sent",messageId:"123456789012345678"})
 assert.deepEqual(await sendDiscord("https://evil.example/",payload,()=>assert.fail()),{status:"failed"})
 let n=0;const guard=makeHintGuard()
 await Promise.all([guard(listing.hash,async()=>{n++;return "sent"}),guard(listing.hash,async()=>{n++;return "sent"})]);assert.equal(n,1)
})
test("centered staking banner and earnings/owned/tabs source order preserve selector state",()=>{
 const s=fs.readFileSync(new URL("../components/Staking.jsx",import.meta.url),"utf8")
 assert.ok(s.includes('className="flex justify-center w-[90%] md:w-[60%] max-w-[1000px] mx-auto px-2"'))
 assert.ok(s.includes('className="block w-full h-auto rounded-lg mx-auto"'))
 assert.ok(s.indexOf("Stake your Pearls NFTs to get 10 $PEARLS daily!")<s.indexOf("You Own:"))
 assert.ok(s.indexOf("You Own:")<s.indexOf("Not Staked</button>"))
 assert.ok(s.includes("aria-pressed={unstakedList}"));assert.ok(s.includes("aria-pressed={!unstakedList}"))
 assert.match(s,/settleStakingTransaction\(walletAddress,transaction,queueAnnouncement\)/)
 assert.match(s,/singleStakingAction\('claim',tokenId\)/)
 assert.match(s,/singleStakingAction\('softStake',tokenId\)/)
 assert.match(s,/singleStakingAction\('softStakeAll'\)/)
 assert.match(s,/onConfirmed:\s*queueAnnouncement/)
})

test("actual empty and non-transitioning stake ignored; one 90-NFT mock uses 2 aggregate reads",async()=>{
 assert.equal((await proof(fixture("stake-empty"))).status,"ignored")
 // Mock actual source records solely for size/aggregation.
 const staking=new ethers.utils.Interface(["function softStakeAll(uint256[])","function fetchMyNfts() view returns (tuple(uint256,uint256,uint256)[])"])
 const ids=Array.from({length:90},(_,i)=>i+100)
 const block=load("stake-single").block
 let calls=0
 const r=await proof(fixture("stake-single",(m,p,v)=>{
   if(m==="eth_getTransactionByHash")return {...v,input:staking.encodeFunctionData("softStakeAll",[ids])}
   if(m==="eth_call"){calls++;return staking.encodeFunctionResult("fetchMyNfts",[ids.map(id=>[id,0,p[1]===ethers.utils.hexValue(block)?1:0])])}
   return v
 }))
 assert.equal(r.status,"verified");assert.equal(r.listing.count,90);assert.equal(r.listing.representativeId,"100");assert.equal(calls,2)
 const mixed=await proof(fixture("stake-single",(m,p,v)=>{
   if(m==="eth_getTransactionByHash")return {...v,input:staking.encodeFunctionData("softStakeAll",[ids])}
   if(m==="eth_call")return staking.encodeFunctionResult("fetchMyNfts",[ids.map(id=>[id,0,id<102?1:p[1]===ethers.utils.hexValue(block)?1:0])])
   return v
 }))
 assert.equal(mixed.status,"verified");assert.equal(mixed.listing.count,88);assert.equal(mixed.listing.representativeId,"102")
 const unchanged=await proof(fixture("stake-single",(m,p,v)=>m==="eth_call"?staking.encodeFunctionResult("fetchMyNfts",[[[3705,0,1]]]):v))
 assert.equal(unchanged.status,"ignored")
})
