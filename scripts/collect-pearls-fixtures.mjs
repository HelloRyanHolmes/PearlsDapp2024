import {verifyAnnouncement,announcement,RAFFLE} from "../utils/discordAnnouncements.mjs"
import fs from "node:fs"
const cases=[
 ["claim-single","0x66cd64851deefc85626a45ad7ea039b3cf6a0fa6282d5053c79db9d60ca53574",96578474,true],
 ["claim-all","0x6c812f572f3b2b4ac208579db3f43662ddee7d818e74338a4d0e5dea06c1abf8",97755871,true],
 ["claim-large","0xa2ef076bc2ec0410a8482da8a030211ee9a579cafd7e6cafa293b63d3a897082",99497588,true],
 ["ticket-one","0xc9726b64a1288594164d8f6e331459ed5c2eb7a7b7820d25c4776d0bdd23adfc",99529205,false],
 ["ticket-two","0x60a35f6db38350fceaef999550f2067e8fe8c0104fd2a0223eafa057cc87ecf9",99529178,false],
 ["raffle-creation","0x77e046f189825b31e6df01279e4529d704adb1fcc439860d3074a91512192008",83744065,"raffle"],
 ["raffle-winner","0x321c15aa433316fec483625bd22afcb73f8b623e0cb50b170d3b9a6d6fb9f79d",70999368,"raffle"],
 ["claim-zero","0x24e31e9c438f15cb7ba473a1e88aec6fb99678ce18f550c549d3eab94e047c0d",96578487,true],
 ["stake-single","0xf00f397c60d57750088c0cda5192e63d9cd3ebb7beea609fae9f2eeeab5e26fd",99434993,"stake"],
 ["stake-all","0x3743f611c73a4bfa373d1125376fb61c15912369145543d302c8fd2ed9b84287",96280492,"stake"],
 ["stake-empty","0x193aef3bda5a1a4e334356851141a60e7eb459b12545b9eb9371652e8af41c28",96803055,"stake"]
]
for(const [kind,hash,block,claim] of cases){
 const data={}
 async function rpc(method,params){
  const key=JSON.stringify([method,params]);if(key in data)return data[key]
  const response=await fetch("https://polygon.drpc.org",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({jsonrpc:"2.0",id:1,method,params}),signal:AbortSignal.timeout(15000)})
  const r=await response.json()
  if(!response.ok||r.error||!("result"in r))throw Error(method+" unavailable "+JSON.stringify(r.error))
  if(method==="eth_getBlockByNumber"&&params[1]===true){
    const b=r.result;r.result={hash:b.hash,number:b.number,transactions:b.transactions.map(t=>({hash:t.hash,transactionIndex:t.transactionIndex,to:t.to,from:t.from,...(t.to?.toLowerCase()===RAFFLE.toLowerCase()?{input:t.input}:{})}))}
  }
  if(method==="debug_traceBlockByNumber"){
    // Retain every call frame and the canonical tx mapping, but omit unrelated
    // calldata/output bytes; only the pinned raffle's input is consumed.
    const project=f=>({type:f.type,from:f.from,to:f.to,
      ...(f.to?.toLowerCase()===RAFFLE.toLowerCase()?{input:f.input}:{}),
      ...(f.error?{error:f.error}:{}),...(f.calls?{calls:f.calls.map(project)}:{})})
    r.result=r.result.map(t=>({txHash:t.txHash,result:project(t.result)}))
  }
  data[key]=r.result;return r.result
 }
 const res=await verifyAnnouncement(hash,rpc,claim===true?block-1:0,claim===false?block-1:0,32,claim==="raffle"?block-1:0,claim==="stake"?block-1:0)
 const expected=["claim-zero","stake-empty"].includes(kind)?"ignored":"verified"
 if(res.status!==expected)throw Error("Historical verification failed: "+kind+" / "+res.status)
 console.log(kind,JSON.stringify(res.listing),res.status==="verified"?JSON.stringify(announcement(res.listing)):"ignored")
 fs.writeFileSync("tests/fixtures/pearls-"+kind+".json",JSON.stringify({hash,block,data,claim},null,2))
}
