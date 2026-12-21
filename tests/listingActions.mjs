import assert from "node:assert/strict"
import {ethers} from "ethers"
import {openSeaFields,parseListing, planAction, inventory, openSea} from "../utils/listingActions.mjs"
import fs from "node:fs"

const account="0x"+"11".repeat(20), collection="0x"+"22".repeat(20), address="0x"+"33".repeat(20)
const id="900719925474099312345", price="12.000000000000000001"
const form={url:openSea(collection,id)+"?ref=1",price,total:"100",limit:"5"}
const item=parseListing(form,false)
assert.equal(item.id,id)
assert.equal(item.price,price)
assert.deepEqual(parseListing({...form,url:"",collection,id},false),item)
for (const change of [{url:"https://evil.example/item/polygon/"+collection+"/1"},{limit:"101"},{price:"0"},{price:"1e9"},{total:"1.5"},{price:"1.0000000000000000001"}]) assert.throws(()=>parseListing({...form,...change},false))
const zero=ethers.constants.AddressZero
const cost=ethers.utils.parseEther(price)
const rows=[[zero,0,zero,0,0,0,0,0],[collection,id,account,cost]]
const raffle=[[collection,id,2,40,100,0,5,cost]]
const app={address,owner:async()=>account,fetchData:async()=>[],fetchActiveRaffles:async()=>[],activeRaffles:async()=>4}
const nft={ownerOf:async()=>account,getApproved:async()=>zero,isApprovedForAll:async()=>false}
const base={app,nft,account,market:false,action:"create",item}
const plan=changes=>planAction({...base,...changes})
assert.deepEqual(await plan(),{method:"approve",args:[address,id]})
await assert.rejects(plan({account:address}),/owner/)
await assert.rejects(plan({nft:{...nft,ownerOf:async()=>address}}),/does not hold/)
await assert.rejects(plan({other:{fetchData:async()=>rows}}),/already listed/)
await assert.rejects(plan({nft:{...nft,getApproved:async()=>collection}}),/different approved/)
nft.getApproved=async()=>address
const listing=await plan({market:true})
assert.deepEqual(listing,{method:"setMinimartItem",args:[collection,id,cost.toString()]})
const drawing=await plan()
assert.deepEqual(drawing,{method:"setRaffleItem",args:["4",collection,"5",openSea(collection,id),id,"100",cost.toString()]})
app.fetchData=async()=>rows
app.fetchActiveRaffles=async()=>raffle
const [lot]=await inventory(app,true,account)
const [prize]=await inventory(app,false,account)
assert.deepEqual(await plan({market:true,item:lot,action:"unlist"}),{method:"unListItem",args:[1]})
assert.deepEqual(await plan({item:prize,action:"winner"}),{method:"declareWinner",args:[0]})
await assert.rejects(plan({item:prize,action:"delete"}))
raffle[0][3]=0
await assert.rejects(plan({item:prize,action:"winner"}),/changed/)
const [empty]=await inventory(app,false,account)
assert.deepEqual(await plan({item:empty,action:"delete"}),{method:"deleteRaffle",args:[0]})
await assert.rejects(plan({item:empty,action:"winner"}))
for(const [name,op] of [["raffle",drawing],["minimart",listing]]){
  const s=fs.readFileSync("utils/newAbis/"+name+"abi.js","utf8")
  const abi=JSON.parse(s.slice(s.indexOf("["),s.lastIndexOf("]")+1).replace(/,\s*([}\]])/g,"$1"))
  const iface=new ethers.utils.Interface(abi)
  assert(iface.encodeFunctionData(op.method,op.args).startsWith("0x"))
}
console.log("Owner, permissions, approved token, exact units, inventory, raffle safeguards and ABI checks passed")

for(const path of ["item/polygon","assets/matic","assets/polygon"]) {
  for(const id of ["0","12345678901234567890123456789"]) {
    assert.deepEqual(openSeaFields("https://opensea.io/"+path+"/"+collection+"/"+id+"/?ref=share#nft"),{collection,id})
  }
}
for(const bad of ["",openSea(collection,1).replace("polygon","ethereum"),openSea(collection,1).replace(".io/",".io.example/"),openSea(collection,"x")]) assert.equal(openSeaFields(bad),null)

import {validatePurchase} from "../utils/raffleTickets.mjs"
const testRows = Array.from({length:10},(_,i)=>[collection,String(i),2,4,100,2,5,cost])
for(let i=0;i<10;i++){
  const slotApp={...app,activeRaffles:async()=>i,fetchActiveRaffles:async()=>testRows.slice(0,i)}
  const next=await plan({app:slotApp})
  assert.equal(next.args[0],String(i))
  validatePurchase(testRows[i],testRows[i],3)
  assert.throws(()=>validatePurchase(testRows[i],testRows[i],4))
  assert.throws(()=>validatePurchase(testRows[i],testRows[(i+1)%10],1))
}
const full={...app,activeRaffles:async()=>10,fetchActiveRaffles:async()=>testRows}
await assert.rejects(plan({app:full,nft:{...nft,getApproved:async()=>zero}}),/All 10/)
assert.throws(()=>validatePurchase(testRows[0],undefined,1))
assert.throws(()=>validatePurchase(testRows[0],{...testRows[0],3:100},1))
assert.throws(()=>validatePurchase(testRows[0],{...testRows[0],7:1},1))
console.log("All ten slots, capacity and ticket checks passed")
