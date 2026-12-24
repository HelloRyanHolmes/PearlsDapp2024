import { ethers } from "ethers"
import { DELEGATION_MANAGER, DELEGATE_IMPLEMENTATION, DELEGATION_TRACE_OPTIONS, isDelegationEnvelope, delegatedClaimInput } from "./delegatedClaims.mjs"

export const ORIGIN="https://oysterbar.tacotribe.shop"
export const PEARLS="0x58243b7c159d91Ef674CAEA7B98a483AA323aA8F"
export const PEARL_NFT="0x76840d45545c525be93576864288a7e2800144c7"
export const STAKING="0xA113c5FD816d7F51560d2B51dF70a4e05132eC75"
export const RAFFLE="0x0059C6C24D363a063002754a4A8f2217D29B453F"
// Pinned deployed raffle runtime contains transferFrom(caller, this fixed treasury, cost).
// The administrative owner can change and is NOT the payment recipient.
export const TREASURY="0xf07f26f6500b72fefce1243ac75fc77e9c477a9d"
const RAFFLE_RUNTIME_HASH="0x3a40ccd4bdfa4ab991cac238e9360b7506b181e9526646d516ef6a8f8c5202ed"
export const isHash=v=>typeof v==="string"&&/^0x[a-f0-9]{64}$/i.test(v)
const same=(a,b)=>typeof a==="string"&&typeof b==="string"&&a.toLowerCase()===b.toLowerCase()
const number=v=>ethers.BigNumber.from(v).toNumber()
const str=v=>String(v)
const iface=new ethers.utils.Interface([
  "function fetchActiveRaffles() view returns (tuple(address,uint256,uint256,uint256,uint256,uint256,uint256,uint256,string,tuple(address,uint256)[])[])",
  "function owner() view returns (address)",
  "function name() view returns (string)",
  "function claim(uint256)",
  "function claimAll(uint256[])",
  "function enterPearlRaffle(uint256,uint256)",
  "function setRaffleItem(uint256,address,uint256,string,uint256,uint256,uint256)",
  "function declareWinner(uint256)",
  "function fetchEndedRaffles() view returns (tuple(address,uint256,address)[])",
  "function endRaffleIndex() view returns (uint256)",
  "function ownerOf(uint256) view returns (address)",
  "function softStake(uint256)",
  "function softStakeAll(uint256[])",
  "function stake(uint256)",
  "function stakeAll(uint256[])",
  "function fetchMyNfts() view returns (tuple(uint256,uint256,uint256)[])"
])
const labels={
  [PEARL_NFT.toLowerCase()]:"Pearls"
}
const done=status=>({status})
const tag=n=>ethers.utils.hexValue(n)
const finite=v=>Number.isSafeInteger(v)&&v>=0

// Every accepted hash is independently read and matched to the pinned Polygon contract.
export async function verifyAnnouncement(hash,rpc,claimActivation=0,ticketActivation=0,depth=32,raffleActivation=0,stakeActivation=0){
  const claimsEnabled=finite(claimActivation)&&claimActivation>0
  const ticketsEnabled=finite(ticketActivation)&&ticketActivation>0
  const raffleEnabled=finite(raffleActivation)&&raffleActivation>0
  const stakeEnabled=finite(stakeActivation)&&stakeActivation>0
  if(!isHash(hash)||(!claimsEnabled&&!ticketsEnabled&&!raffleEnabled&&!stakeEnabled)||!finite(depth)||depth<12)return done("ignored")
  const [chain,tx,receipt,headHex]=await Promise.all([
    rpc("eth_chainId",[]),rpc("eth_getTransactionByHash",[hash]),
    rpc("eth_getTransactionReceipt",[hash]),rpc("eth_blockNumber",[])
  ])
  if(number(chain)!==137)throw Error("Wrong chain")
  if(!tx||!receipt)return done("pending")
  if(!same(tx.hash,hash)||!same(receipt.transactionHash,hash)||!same(tx.to,receipt.to)||
     !same(tx.from,receipt.from)||!same(tx.blockHash,receipt.blockHash)||
     number(tx.blockNumber)!==number(receipt.blockNumber)||number(receipt.status)!==1||
     number(tx.transactionIndex)!==number(receipt.transactionIndex))return done("ignored")
  const block=number(receipt.blockNumber),head=number(headHex)
  if(same(tx.to,STAKING)){
    const data=tx.input||tx.data
    const stake=typeof data==="string"&&["softStake","softStakeAll","stake","stakeAll"].some(m=>data.toLowerCase().startsWith(iface.getSighash(m)))
    if(stake){
      if(!stakeEnabled||block<stakeActivation)return done("ignored")
      return verifyStake({hash,rpc,tx,receipt,block,head,depth})
    }
    if(!claimsEnabled||block<claimActivation)return done("ignored")
    return verifyClaim({hash,rpc,tx,receipt,block,head,depth})
  }
  // Prove supported MetaMask delegated claims from canonical EIP-7702 call
  // traces and mint logs, not arbitrary wrapper calldata or client hints.
  if(same(tx.to,DELEGATION_MANAGER)){
    if(!claimsEnabled||block<claimActivation||!isDelegationEnvelope(tx,receipt))return done("ignored")
    if(head-block+1<depth)return done("pending")
    const mintLogs=(receipt.logs||[]).filter(log=>same(log.address,PEARLS)&&same(log.topics?.[0],transferTopic))
    if(!mintLogs.length||mintLogs.length>2048)return done("ignored")
    const canonical=await rpc("eth_getBlockByNumber",[tag(block),false])
    if(!canonical||!same(canonical.hash,receipt.blockHash))return done("pending")
    const persisted=same(tx.type,"0x2")
    const [trace,managerCode,accountCode,implementationCode,priorCode]=await Promise.all([
      rpc("debug_traceTransaction",[hash,DELEGATION_TRACE_OPTIONS]),
      rpc("eth_getCode",[DELEGATION_MANAGER,tag(block)]),
      rpc("eth_getCode",[tx.from,tag(block)]),
      rpc("eth_getCode",[DELEGATE_IMPLEMENTATION,tag(block)]),
      persisted?rpc("eth_getCode",[tx.from,tag(block-1)]):null
    ])
    if(!trace||!Array.isArray(trace.logs)||managerCode==null||accountCode==null||implementationCode==null||(persisted&&priorCode==null))return done("pending")
    const verifiedClaimInput=delegatedClaimInput(tx,receipt,trace,managerCode,accountCode,implementationCode,priorCode)
    if(!verifiedClaimInput)return done("ignored")
    return verifyClaim({hash,rpc,tx,receipt,block,head,depth,verifiedClaimInput})
  }
  if(!same(tx.to,RAFFLE))return done("ignored")
  const data=tx.input||tx.data
  const method=typeof data==="string"&&["enterPearlRaffle","setRaffleItem","declareWinner"].find(m=>data.toLowerCase().startsWith(iface.getSighash(m)))
  if(!method||data.length>8192)return done("ignored")
  if(method==="enterPearlRaffle"){
    if(!ticketsEnabled||block<ticketActivation)return done("ignored")
  }else if(!raffleEnabled||block<raffleActivation)return done("ignored")
  let a
  try{
    a=iface.decodeFunctionData(method,data)
    if(iface.encodeFunctionData(method,a).toLowerCase()!==data.toLowerCase())return done("ignored")
  }catch{return done("ignored")}
  if(head-block+1<depth)return done("pending")
  const canonical=await rpc("eth_getBlockByNumber",[tag(block),false])
  if(!canonical||!same(canonical.hash,receipt.blockHash))return done("pending")
  if(method==="declareWinner")return verifyWinner({hash,rpc,tx,receipt,block,a})
  if(method==="setRaffleItem")return verifyRaffleListing({hash,rpc,tx,receipt,block,head,a})
  return verifyTickets({hash,rpc,tx,receipt,block,a})
}

// Contract labels are public on-chain claims, not arbitrary browser metadata.
// Keep Discord text inert, bounded, and fall back if a third-party contract reverts.
async function collectionLabel(collection,block,rpc) {
  if (labels[collection]) return labels[collection]
  try {
    const raw=await rpc("eth_call",[{to:collection,data:iface.encodeFunctionData("name",[])},tag(block)])
    if(typeof raw!=="string"||raw.length>2048)return "NFT"
    const name=iface.decodeFunctionResult("name",raw)[0].trim()
    return /^[A-Za-z0-9][A-Za-z0-9 .,'&+()_-]{0,59}$/.test(name)?name:"NFT"
  }catch{return "NFT"}
}
const transferTopic=ethers.utils.id("Transfer(address,address,uint256)")
const addressTopic=a=>ethers.utils.hexZeroPad(a,32).toLowerCase()
function validLog(log,receipt){
  return log && log.removed!==true && same(log.transactionHash,receipt.transactionHash) &&
    same(log.blockHash,receipt.blockHash) && number(log.blockNumber)===number(receipt.blockNumber)
}

// Only explicit claim methods at the pinned staking contract may announce.
// Each NFT claim produces a genuine PEARLS ERC20 mint from zero to the tx sender.
// Sum distinct receipt logs with integer arithmetic; never trust the UI estimate.
async function verifyClaim({hash,rpc,tx,receipt,block,head,depth,verifiedClaimInput}){
  const data=verifiedClaimInput||(tx.input||tx.data)
  const method=typeof data==="string"&&["claim","claimAll"].find(m=>data.toLowerCase().startsWith(iface.getSighash(m)))
  if(!method||data.length>131200||!ethers.utils.isAddress(tx.from)||same(tx.from,ethers.constants.AddressZero))return done("ignored")
  let ids
  try{
    const args=iface.decodeFunctionData(method,data)
    if(iface.encodeFunctionData(method,args).toLowerCase()!==data.toLowerCase())return done("ignored")
    ids=(method==="claimAll"?args[0]:[args[0]]).map(str)
  }catch{return done("ignored")}
  const collection=PEARL_NFT.toLowerCase()
  if(!collection||!ids.length||ids.length>2048||new Set(ids).size!==ids.length)return done("ignored")
  if(head-block+1<depth)return done("pending")
  const canonical=await rpc("eth_getBlockByNumber",[tag(block),false])
  if(!canonical||!same(canonical.hash,receipt.blockHash))return done("pending")
  const recipient=tx.from.toLowerCase()
  const logs=(receipt.logs||[]).filter(log=>same(log.address,PEARLS)&&Array.isArray(log.topics)&&same(log.topics[0],transferTopic))
  if(logs.length!==ids.length)return done("ignored")
  let sum=ethers.constants.Zero
  const indices=new Set()
  try{
    for(const log of logs){
      if(log.topics.length!==3||!same(log.topics[1],addressTopic(ethers.constants.AddressZero))||
         !same(log.topics[2],addressTopic(recipient))||!/^0x[0-9a-f]{64}$/i.test(log.data)||
         !validLog(log,receipt)||number(log.transactionIndex)!==number(receipt.transactionIndex)||!/^0x[0-9a-f]+$/i.test(log.logIndex))return done("ignored")
      const index=number(log.logIndex)
      if(indices.has(index))return done("ignored")
      indices.add(index)
      sum=sum.add(ethers.BigNumber.from(log.data))
    }
  }catch{return done("ignored")}
  if(sum.isZero()||sum.gt(ethers.constants.MaxUint256))return done("ignored")
  const check=await rpc("eth_getBlockByNumber",[tag(block),false])
  if(!check||!same(check.hash,receipt.blockHash))return done("pending")
  return {status:"verified",listing:{kind:"claim",hash:hash.toLowerCase(),
    contract:STAKING.toLowerCase(),block,blockHash:receipt.blockHash.toLowerCase(),
    collection,recipient,amount:sum.toString(),count:ids.length,
    ...(ids.length===1?{id:ids[0]}:{representativeId:ids[0],artIds:ids.slice(0,3)}),name:labels[collection]||"NFT"}}
}

// Report a verified stake transaction, NOT first-ever historical participation.
// Aggregate caller-owned NFT records from the pinned contract before/after,
// requiring a real unstaked -> staked transition for every submitted unique ID.
async function verifyStake({hash,rpc,tx,receipt,block,head,depth}){
  const data=tx.input||tx.data
  const method=typeof data==="string"&&["softStake","softStakeAll","stake","stakeAll"].find(m=>data.toLowerCase().startsWith(iface.getSighash(m)))
  if(!method||data.length>131200||!ethers.utils.isAddress(tx.from)||same(tx.from,ethers.constants.AddressZero))return done("ignored")
  let ids
  try{
    const args=iface.decodeFunctionData(method,data)
    if(iface.encodeFunctionData(method,args).toLowerCase()!==data.toLowerCase())return done("ignored")
    ids=(method.endsWith("All")?args[0]:[args[0]]).map(str)
  }catch{return done("ignored")}
  if(!ids.length||ids.length>2048||new Set(ids).size!==ids.length)return done("ignored")
  if(head-block+1<depth)return done("pending")
  const canonical=await rpc("eth_getBlockByNumber",[tag(block),false])
  if(!canonical||!same(canonical.hash,receipt.blockHash))return done("pending")
  const recipient=tx.from.toLowerCase(),hard=method==="stake"||method==="stakeAll"
  const read=async at=>iface.decodeFunctionResult("fetchMyNfts",await rpc("eth_call",[
    {to:STAKING,from:tx.from,data:iface.encodeFunctionData("fetchMyNfts",[])},tag(at)]))[0]
  const [before,after]=await Promise.all([read(block-1),read(block)])
  const status=(rows,id)=>{
    const matches=rows.filter(row=>str(row[0])===id)
    return matches.length===1?str(matches[0][2]):null
  }
  const stakedIds=[]
  for(const id of ids){
    const prior=status(before,id),next=status(after,id)
    if(!["0","1","2"].includes(prior)||!["0","1","2"].includes(next))return done("ignored")
    if(prior==="0"&&next===(hard?"2":"1"))stakedIds.push(id)
    else if(prior!==next)return done("ignored")
  }
  // The inherited Stake All sends every owned NFT, some of which may already
  // be staked. Only advertise real new state transitions, not unchanged IDs.
  if(!stakedIds.length)return done("ignored")
  // Hard custody transactions also need each actual ERC721 transfer to staking.
  if(hard){
    const logIds=[]
    for(const log of receipt.logs||[]){
      if(!same(log.address,PEARL_NFT)||!same(log.topics?.[0],transferTopic))continue
      if(log.topics.length!==4||!same(log.topics[1],addressTopic(recipient))||
         !same(log.topics[2],addressTopic(STAKING))||log.data!=="0x"||
         !validLog(log,receipt)||number(log.transactionIndex)!==number(receipt.transactionIndex))return done("ignored")
      logIds.push(ethers.BigNumber.from(log.topics[3]).toString())
    }
    if(logIds.length!==stakedIds.length||new Set(logIds).size!==stakedIds.length||!stakedIds.every(id=>logIds.includes(id)))return done("ignored")
  }
  const check=await rpc("eth_getBlockByNumber",[tag(block),false])
  if(!check||!same(check.hash,receipt.blockHash))return done("pending")
  return {status:"verified",listing:{kind:"stake",hash:hash.toLowerCase(),contract:STAKING.toLowerCase(),
    block,blockHash:receipt.blockHash.toLowerCase(),collection:PEARL_NFT.toLowerCase(),
    name:"Pearls",recipient,count:stakedIds.length,...(stakedIds.length===1?{id:stakedIds[0]}:{representativeId:stakedIds[0],artIds:stakedIds.slice(0,3)})}}
}
function stakeEmbed(l){
  const one=l.count===1,wallet=l.recipient.slice(0,6)+"..."+l.recipient.slice(-4)
  return {allowed_mentions:{parse:[]},embeds:[{
    title:"Pearls NFTs staked!",url:ORIGIN+"/stake",color:0xffd6dd,
    description:l.name+(one?" #"+l.id:"")+" | Wallet "+wallet+"\n"+
      "[Stake your Pearls and claim your PEARLS]("+ORIGIN+"/stake) | [PolygonScan](https://polygonscan.com/tx/"+l.hash+")",
    fields:[{name:"NFTs staked",value:String(l.count),inline:true}],
    thumbnail:{url:ORIGIN+"/api/discord-art/"+l.collection+"/"+(one?l.id:l.representativeId)},
    footer:{text:"Pearls Oyster Bar - confirmed on Polygon"}
  }]}
}

function claimEmbed(l){
  const wallet=l.recipient.slice(0,6)+"..."+l.recipient.slice(-4)
  const one=l.count===1
  const [whole,fraction]=ethers.utils.formatEther(l.amount).split(".")
  const amount=whole.replace(/\B(?=(\d{3})+(?!\d))/g,",")+(fraction==="0"?"":"."+fraction)
  const description=l.name+(one?" #"+l.id:"")+" | Wallet "+wallet+"\n"+
    "[Stake your Pearls and claim your PEARLS]("+ORIGIN+"/stake) | [PolygonScan](https://polygonscan.com/tx/"+l.hash+")"
  return {allowed_mentions:{parse:[]},embeds:[{
    title:"PEARLS claimed!",url:ORIGIN+"/stake",color:0xffd6dd,description,
    fields:[
      {name:"PEARLS received",value:amount+" PEARLS",inline:true},
      {name:"NFTs included",value:String(l.count),inline:true}
    ],
    thumbnail:{url:ORIGIN+"/api/discord-art/"+l.collection+"/"+(one?l.id:l.representativeId)},
    footer:{text:"Pearls Oyster Bar - confirmed on Polygon"}
  }]}
}


// For an EIP-7702/delegated contract owner, direct transaction inventory alone
// cannot exclude hidden internal lifecycle calls. Require complete canonical
// call traces, or omit the remaining field. A second call at any depth fails closed.
function onlyRaffleCall(traces,full,tx,hash){
  if(!Array.isArray(traces)||traces.length!==full.transactions.length)return false
  let visited=0,hits=0
  for(let i=0;i<traces.length;i++){
    const item=traces[i],canonical=full.transactions[i]
    const root=item?.result
    if(!root||!same(item.txHash,canonical.hash)||!same(root.from,canonical.from)||
      (canonical.to&&!same(root.to,canonical.to)))return false
    const stack=[{frame:root,depth:0}]
    while(stack.length){
      if(++visited>50000)return false
      const {frame,depth}=stack.pop()
      if(!frame||typeof frame.type!=="string"||depth>128||typeof frame.from!=="string"||
        (frame.calls!==undefined&&!Array.isArray(frame.calls)))return false
      if(same(frame.to,RAFFLE)){
        hits++
        if(depth!==0||!same(item.txHash,hash)||!same(frame.from,tx.from)||
          !same(frame.input,tx.input||tx.data)||frame.error)return false
      }
      for(const child of frame.calls||[])stack.push({frame:child,depth:depth+1})
    }
  }
  return hits===1
}

// The raffle currently emits no ticket event; require the canonical transaction,
// exact PEARLS payment, and matching pre/post prize and buyer ticket state.
async function verifyTickets({hash,rpc,tx,receipt,block,a}){
  if(a[0].gte(10)||a[1].isZero()||!ethers.utils.isAddress(tx.from))return done("ignored")
  const slot=number(a[0]),count=a[1],buyer=tx.from.toLowerCase()
  const read=async(name,at)=>{
    const raw=await rpc("eth_call",[{to:RAFFLE,from:tx.from,data:iface.encodeFunctionData(name,[])},tag(at)])
    return iface.decodeFunctionResult(name,raw)[0]
  }
  const [before,after,oldOwner,owner,full,runtime]=await Promise.all([
    read("fetchActiveRaffles",block-1),read("fetchActiveRaffles",block),
    read("owner",block-1),read("owner",block),
    rpc("eth_getBlockByNumber",[tag(block),true]),rpc("eth_getCode",[RAFFLE,tag(block)])
  ])
  if(typeof runtime!=="string"||!/^0x[0-9a-f]+$/i.test(runtime)||!same(ethers.utils.keccak256(runtime),RAFFLE_RUNTIME_HASH))return done("ignored")
  if(!full||!same(full.hash,receipt.blockHash)||!Array.isArray(full.transactions))return done("pending")
  // Pin this exact transaction at its canonical block position. Other state-changing
  // raffle calls in the same block make prize identity ambiguous: fail closed.
  const index=number(tx.transactionIndex)
  const canonicalTx=full.transactions[index]
  if(number(receipt.transactionIndex)!==index||!canonicalTx||
      !same(canonicalTx.hash,hash)||!same(canonicalTx.to,RAFFLE)||
      !same(canonicalTx.from,buyer)||!same(canonicalTx.input||canonicalTx.data,tx.input||tx.data)||
      number(canonicalTx.transactionIndex)!==index)return done("pending")
  const others=full.transactions.filter(t=>same(t.to,RAFFLE)&&!same(t.hash,hash))
  if(others.some(t=>{
    const data=t.input||t.data
    try{
      const args=iface.decodeFunctionData("enterPearlRaffle",data)
      return iface.encodeFunctionData("enterPearlRaffle",args).toLowerCase()!==data.toLowerCase()
    }catch{return true}
  }))return done("ignored")
  const row=before[slot],next=after[slot]
  if(!row||!next||same(row[0],ethers.constants.AddressZero)||
      !same(oldOwner,owner)||same(owner,ethers.constants.AddressZero)||same(TREASURY,buyer))return done("ignored")
  const collection=str(row[0]).toLowerCase(),id=str(row[1])
  const identity=r=>r&&same(r[0],collection)&&str(r[1])===id
  if(!identity(next)||before.filter(identity).length!==1||after.filter(identity).length!==1||
      [4,6,7].some(i=>str(row[i])!==str(next[i])))return done("ignored")
  const sold=row[3],soldAfter=next[3],total=row[4],held=row[5],heldAfter=next[5],limit=row[6],unit=row[7]
  if(unit.isZero()||total.isZero()||limit.isZero()||limit.gt(total)||
      sold.add(count).gt(total)||held.add(count).gt(limit)||
      soldAfter.lt(sold.add(count))||heldAfter.lt(held.add(count))||
      soldAfter.gt(total)||heldAfter.gt(limit)||held.gt(sold)||heldAfter.gt(soldAfter)||
      heldAfter.sub(held).gt(soldAfter.sub(sold)))return done("ignored")
  const cost=count.mul(unit)
  if(cost.gt(ethers.constants.MaxUint256))return done("ignored")
  const payments=(receipt.logs||[]).filter(log=>same(log.address,PEARLS)&&Array.isArray(log.topics)&&same(log.topics[0],transferTopic))
  if(payments.length!==1)return done("ignored")
  const p=payments[0]
  try{
    if(p.topics.length!==3||!same(p.topics[1],addressTopic(buyer))||
        !same(p.topics[2],addressTopic(TREASURY))||!/^0x[0-9a-f]{64}$/i.test(p.data)||
        !ethers.BigNumber.from(p.data).eq(cost)||!validLog(p,receipt)||number(p.transactionIndex)!==index)return done("ignored")
  }catch{return done("ignored")}
  // Remaining means immediately after THIS purchase, never a later block value.
  // With multiple direct entries, owner activity or unexplained state changes,
  // the exact ordering may be unprovable. Omit that field rather than guess.
  let remaining
  const ownerActivity=full.transactions.some(t=>same(t.from,owner)&&!same(t.hash,hash))
  if(!others.length&&!ownerActivity&&soldAfter.eq(sold.add(count))&&heldAfter.eq(held.add(count))){
    try{
      const [priorCode,postCode]=await Promise.all([
        rpc("eth_getCode",[owner,tag(block-1)]),rpc("eth_getCode",[owner,tag(block)])
      ])
      if(priorCode==="0x"&&postCode==="0x")remaining=total.sub(soldAfter).toString()
      else {
        const traces=await rpc("debug_traceBlockByNumber",[tag(block),{tracer:"callTracer",timeout:"5s"}])
        if(onlyRaffleCall(traces,full,tx,hash))remaining=total.sub(soldAfter).toString()
      }
    }catch{/* remaining omitted without corroboration */}
  }
  const check=await rpc("eth_getBlockByNumber",[tag(block),false])
  if(!check||!same(check.hash,receipt.blockHash))return done("pending")
  return {status:"verified",listing:{kind:"tickets",hash:hash.toLowerCase(),contract:RAFFLE.toLowerCase(),
    block,blockHash:receipt.blockHash.toLowerCase(),market:false,collection,id,
    cost:cost.toString(),count:count.toString(),recipient:buyer,remaining,name:await collectionLabel(collection,block,rpc)}}
}
function ticketEmbed(l){
  const wallet=l.recipient.slice(0,6)+"..."+l.recipient.slice(-4)
  const [whole,fraction]=ethers.utils.formatEther(l.cost).split(".")
  const amount=whole.replace(/\B(?=(\d{3})+(?!\d))/g,",")+(fraction==="0"?"":"."+fraction)
  const fields=[
    {name:"Tickets",value:l.count,inline:true},
    {name:"Spent",value:amount+" PEARLS",inline:true}
  ]
  if(l.remaining!==undefined)fields.push({name:"Tickets remaining",value:l.remaining,inline:true})
  const description=l.name+" #"+l.id+" | Buyer "+wallet+"\n"+
    "[Enter the raffle]("+ORIGIN+"/raffle) | [PolygonScan](https://polygonscan.com/tx/"+l.hash+")"
  return {allowed_mentions:{parse:[]},embeds:[{title:"Pearls raffle tickets purchased!",url:ORIGIN+"/raffle",color:0xfe292a,description,fields,
    thumbnail:{url:ORIGIN+"/api/discord-art/"+l.collection+"/"+l.id},footer:{text:"Pearls Oyster Bar - confirmed on Polygon"}}]}
}


async function verifyRaffleListing({hash,rpc,tx,receipt,block,head,a}){
  if(a[0].gte(10)||a[2].isZero()||a[2].gt(a[5])||a[6].isZero()||same(a[1],ethers.constants.AddressZero))return done("ignored")
  const slot=number(a[0]),collection=str(a[1]).toLowerCase(),id=str(a[4]),cost=str(a[6]),total=str(a[5]),limit=str(a[2])
  const read=async(name,at)=>{
    const raw=await rpc("eth_call",[{to:RAFFLE,from:tx.from,data:iface.encodeFunctionData(name,[])},tag(at)])
    return iface.decodeFunctionResult(name,raw)[0]
  }
  const [owner,before,after,current]=await Promise.all([
    read("owner",block),read("fetchActiveRaffles",block-1),read("fetchActiveRaffles",block),read("fetchActiveRaffles",head)
  ])
  const identity=r=>r&&same(r[0],collection)&&str(r[1])===id
  const terms=r=>identity(r)&&str(r[4])===total&&str(r[6])===limit&&str(r[7])===cost
  if(!same(owner,tx.from)||before.some(identity)||after.filter(terms).length!==1||!terms(after[slot])||
     current.filter(terms).length!==1)return done("ignored")
  const check=await rpc("eth_getBlockByNumber",[tag(block),false])
  if(!check||!same(check.hash,receipt.blockHash))return done("pending")
  return {status:"verified",listing:{kind:"raffle",hash:hash.toLowerCase(),contract:RAFFLE.toLowerCase(),
    block,blockHash:receipt.blockHash.toLowerCase(),collection,id,cost,total,limit,name:await collectionLabel(collection,block,rpc)}}
}
async function verifyWinner({hash,rpc,tx,receipt,block,a}){
  if(a[0].gte(10))return done("ignored")
  const slot=number(a[0])
  const read=async(name,at,to=RAFFLE,args=[])=>{
    const raw=await rpc("eth_call",[{to,from:tx.from,data:iface.encodeFunctionData(name,args)},tag(at)])
    return iface.decodeFunctionResult(name,raw)[0]
  }
  const [owner,before,after,oldRows,oldIndex,newRows,newIndex]=await Promise.all([
    read("owner",block),read("fetchActiveRaffles",block-1),read("fetchActiveRaffles",block),
    read("fetchEndedRaffles",block-1),read("endRaffleIndex",block-1),
    read("fetchEndedRaffles",block),read("endRaffleIndex",block)
  ])
  const row=before[slot]
  if(!row||same(row[0],ethers.constants.AddressZero)||!same(owner,tx.from)||row[3].isZero())return done("ignored")
  const collection=str(row[0]).toLowerCase(),id=str(row[1]),seller=tx.from.toLowerCase()
  const identity=r=>r&&same(r[0],collection)&&str(r[1])===id
  if(before.filter(identity).length!==1||after.some(identity))return done("ignored")
  const next=number(oldIndex)
  if(!newRows.length||oldRows.length!==newRows.length||next>=newRows.length||number(newIndex)!==(next+1)%newRows.length)return done("ignored")
  const ended=newRows[next]
  if(!identity(ended)||same(ended[2],ethers.constants.AddressZero))return done("ignored")
  const recipient=str(ended[2]).toLowerCase()
  if(!row[9].some(holder=>same(holder[0],recipient)&&!holder[1].isZero()))return done("ignored")
  const tokenTopic=ethers.utils.hexZeroPad(ethers.BigNumber.from(id).toHexString(),32).toLowerCase()
  const matches=(receipt.logs||[]).filter(log=>same(log.address,collection)&&Array.isArray(log.topics)&&log.topics.length===4&&
    same(log.topics[0],transferTopic)&&same(log.topics[1],addressTopic(seller))&&same(log.topics[2],addressTopic(recipient))&&
    same(log.topics[3],tokenTopic)&&log.data==="0x"&&validLog(log,receipt))
  if(matches.length!==1)return done("ignored")
  const [formerly,now]=await Promise.all([read("ownerOf",block-1,collection,[id]),read("ownerOf",block,collection,[id])])
  if(!same(formerly,seller)||!same(now,recipient))return done("ignored")
  const check=await rpc("eth_getBlockByNumber",[tag(block),false])
  if(!check||!same(check.hash,receipt.blockHash))return done("pending")
  return {status:"verified",listing:{kind:"winner",hash:hash.toLowerCase(),contract:RAFFLE.toLowerCase(),
    block,blockHash:receipt.blockHash.toLowerCase(),collection,id,recipient,name:await collectionLabel(collection,block,rpc)}}
}
function raffleEmbed(l){
  const winner=l.kind==="winner"
  const title=winner?"Pearls raffle winner!":"New Pearls raffle!"
  const fields=[{name:"Prize",value:l.name+" #"+l.id,inline:false}]
  if(winner)fields.push({name:"Winner",value:l.recipient.slice(0,6)+"..."+l.recipient.slice(-4),inline:false})
  else{
    fields.push({name:"Ticket price",value:ethers.utils.formatEther(l.cost).replace(/\.0$/,"")+" PEARLS",inline:true},
      {name:"Total tickets",value:l.total,inline:true},{name:"Per wallet",value:l.limit,inline:true})
  }
  fields.push({name:"Links",value:"[View raffle]("+ORIGIN+"/raffle) | [OpenSea](https://opensea.io/item/polygon/"+l.collection+"/"+l.id+") | [PolygonScan](https://polygonscan.com/tx/"+l.hash+")"})
  return {allowed_mentions:{parse:[]},embeds:[{title,url:ORIGIN+"/raffle",color:0xfe292a,fields,
    image:{url:ORIGIN+"/api/discord-art/"+l.collection+"/"+l.id},footer:{text:"Pearls Oyster Bar - confirmed on Polygon"}}]}
}

export function announcement(listing){
  if(listing.kind==="claim")return claimEmbed(listing)
  if(listing.kind==="stake")return stakeEmbed(listing)
  if(listing.kind==="tickets")return ticketEmbed(listing)
  if(listing.kind==="raffle"||listing.kind==="winner")return raffleEmbed(listing)
  throw Error("Unknown Pearl announcement kind")
}

// CAS is required both when creating and when claiming a pending record.
// Never automatically reclaim a sending state: its request may already have succeeded.
export async function dispatchListing(listing,store,send,now=Date.now()) {
  const path="pearls-announcements/v1/137/"+listing.contract+"/"+listing.hash+".json"
  let record=await store.read(path)
  if (!record) {
    if (!await store.write(path,{status:"queued",listing,attempts:0},null)) return done("pending")
    record=await store.read(path)
    if (!record) return done("pending")
  }
  if (record.value.status==="sent") return done("sent")
  if (record.value.status==="sending"||record.value.status==="quarantined") return done("quarantined")
  if (record.value.status==="failed") return done("failed")
  if (record.value.status!=="queued") return done("quarantined")
  if (record.value.listing.blockHash!==listing.blockHash) return done("quarantined")
  if (record.value.nextAt>now) return done("pending")
  const claimed={...record.value,status:"sending",attempts:record.value.attempts+1,claimedAt:now}
  if (!await store.write(path,claimed,record.version)) return done("pending")
  const lock=await store.read(path)
  if (!lock || lock.value.status!=="sending" || lock.value.claimedAt!==now || lock.value.attempts!==claimed.attempts) return done("quarantined")
  let outcome
  try{outcome=await send(announcement(listing))}catch{outcome={status:"quarantined"}}
  let next={...claimed,status:"quarantined"}
  if (outcome.status==="sent" && /^\d{10,25}$/.test(outcome.messageId)) next={...claimed,status:"sent",messageId:outcome.messageId}
  if (outcome.status==="retry") next=claimed.attempts>=5?{...claimed,status:"failed"}:
    {...claimed,status:"queued",nextAt:now+Math.max(1000,Math.min(300000,outcome.retryMs||5000))}
  if (outcome.status==="failed") next={...claimed,status:"failed"}
  // If save fails, durable "sending" record prevents duplicate posts.
  if (!await store.write(path,next,lock.version)) return done("quarantined")
  return done(next.status==="queued"?"pending":next.status)
}

export async function sendDiscord(url,payload,fetcher=fetch,attachment) {
  let endpoint
  try{
    endpoint=new URL(url)
    if (endpoint.origin!=="https://discord.com" || !/^\/api\/webhooks\/\d+\/[A-Za-z0-9._-]+$/.test(endpoint.pathname) ||
       endpoint.search || endpoint.hash || endpoint.username || endpoint.password) return {status:"failed"}
    endpoint.searchParams.set("wait","true")
  }catch{return {status:"failed"}}
  let options={method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload),
    redirect:"error",signal:AbortSignal.timeout(6000)}
  if(attachment) {
    const body=new FormData()
    body.append("payload_json",JSON.stringify(payload))
    body.append("files[0]",new Blob([new Uint8Array(attachment.bytes)],{type:"image/png"}),attachment.filename)
    options={method:"POST",body,redirect:"error",signal:AbortSignal.timeout(6000)}
  }
  const response=await fetcher(endpoint,options)
  if (response.status===429) {
    let seconds=Number(response.headers?.get("retry-after"))
    try{seconds=Number((await response.json()).retry_after)||seconds}catch{}
    return {status:"retry",retryMs:Number.isFinite(seconds)?seconds*1000:5000}
  }
  if ([400,401,403,404].includes(response.status)) return {status:"failed"}
  if (!response.ok) return {status:"quarantined"}
  const result=await response.json()
  return {status:"sent",messageId:result.id}
}

// Best-effort, bounded per-instance protection. Blob CAS remains the ONLY durable dedupe.
// Same hash coalesces across concurrent requests; cache avoids repeated reads for terminal
// results. Arbitrary random hashes still require a deployment-level WAF/rate-limit policy.
export function makeHintGuard({clock=Date.now,maxInflight=4,burst=8,windowMs=5000,maxCache=256}={}){
  const inflight=new Map(),cached=new Map()
  let starts=[]
  return async (hash,work)=>{
    const key=hash.toLowerCase(),now=clock()
    const hit=cached.get(key)
    if(hit&&hit.until>now)return hit.status
    if(hit)cached.delete(key)
    if(inflight.has(key))return inflight.get(key)
    starts=starts.filter(t=>now-t<windowMs)
    if(inflight.size>=maxInflight||starts.length>=burst)return "pending"
    starts.push(now)
    const task=Promise.resolve().then(work).then(status=>{
      if(cached.size>=maxCache)cached.delete(cached.keys().next().value)
      cached.set(key,{status,until:clock()+(status==="pending"?4000:60000)})
      return status
    }).finally(()=>inflight.delete(key))
    inflight.set(key,task)
    return task
  }
}
