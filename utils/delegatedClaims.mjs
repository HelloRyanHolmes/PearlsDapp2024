import { ethers } from 'ethers'

// Observed MetaMask EIP-7702 delegation-manager deployment on Polygon.
// Unknown wrappers/implementations and ambiguous call trees are not announced.
export const DELEGATION_MANAGER='0xdb9b1e94b5b69df7e401ddbede43491141047db3'
export const DELEGATION_MANAGER_CODE_HASH='0x9e840526200d6736573e6f71bf8b80f618f0825075b7e3587924f81f50b534dd'
export const DELEGATE_IMPLEMENTATION='0x63c0c19a282a1b52b07dd5a65b58948a07dae32b'
export const DELEGATE_IMPLEMENTATION_CODE_HASH='0x0a0b90e8b2bb4701283c0b44939f18a5292af9ab58e0f1f4a3413fdbdbebcc35'
export const DELEGATE_DESIGNATION='0xef0100'+DELEGATE_IMPLEMENTATION.slice(2)
export const DELEGATION_TRACE_OPTIONS={tracer:'callTracer',timeout:'15s',tracerConfig:{withLog:true}}

const STAKING='0xa113c5fd816d7f51560d2b51df70a4e05132ec75'
const PEARLS='0x58243b7c159d91ef674caea7b98a483aa323aa8f'
const REDEEM='0xcef6d209', EXECUTE='0xd691c964'
const transfer=ethers.utils.id('Transfer(address,address,uint256)')
const iface=new ethers.utils.Interface(['function claim(uint256)','function claimAll(uint256[])','function mint(address,uint256)'])
const same=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.toLowerCase()===b.toLowerCase()
const address=v=>typeof v==='string'&&/^0x[0-9a-f]{40}$/i.test(v)
const quantity=v=>typeof v==='string'&&/^0x(?:0|[1-9a-f][0-9a-f]*)$/i.test(v)
const zero=v=>quantity(v)&&ethers.BigNumber.from(v).isZero()
const hex=v=>typeof v==='string'&&/^0x(?:[0-9a-f]{2})*$/i.test(v)
const selector=(v,s)=>typeof v==='string'&&v.length<=262144&&hex(v)&&v.toLowerCase().startsWith(s)
const topic=a=>ethers.utils.hexZeroPad(a,32).toLowerCase()
const decode=(method,data)=>{
  const args=iface.decodeFunctionData(method,data)
  if(!same(iface.encodeFunctionData(method,args),data))throw Error('Non-canonical calldata')
  return args
}

export function isDelegationEnvelope(tx,receipt) {
  // Type 4 installs/refreshes delegation; type 2 can use a designation already
  // active at this block. Both still require the identical pinned runtime,
  // block-specific account code, sender path and full trace/mint proof below.
  const type4=same(tx?.type,'0x4')&&Array.isArray(tx.authorizationList)&&
    tx.authorizationList.length===1&&same(tx.authorizationList[0]?.chainId,'0x89')&&
    same(tx.authorizationList[0]?.address,DELEGATE_IMPLEMENTATION)
  const type2=same(tx?.type,'0x2')&&(tx.authorizationList==null||
    (Array.isArray(tx.authorizationList)&&tx.authorizationList.length===0))
  return (type4||type2)&&same(tx.type,receipt?.type)&&same(tx.to,DELEGATION_MANAGER)&&
    same(tx.chainId,'0x89')&&zero(tx.value)&&address(tx.from)&&!same(tx.from,ethers.constants.AddressZero)&&
    selector(tx.input,REDEEM)&&tx.input.length<=262144
}
function fingerprint(log){
  if(!log||!address(log.address)||!Array.isArray(log.topics)||log.topics.length>4||
     log.topics.some(t=>typeof t!=='string'||!/^0x[0-9a-f]{64}$/i.test(t))||typeof log.data!=='string'||log.data.length>262144||!hex(log.data))return null
  return JSON.stringify([log.address.toLowerCase(),log.topics.map(t=>t.toLowerCase()),log.data.toLowerCase()])
}
function equalLogs(a,b) {
  if(a.length!==b.length||a.length>4096)return false
  const aa=a.map(fingerprint),bb=b.map(fingerprint)
  if(aa.includes(null)||bb.includes(null))return false
  aa.sort();bb.sort()
  return aa.every((value,i)=>value===bb[i])
}

// Only an exact successful CALL to the pinned staking contract from the
// effective EIP-7702 account is eligible. Receipt logs alone cannot tell
// whether a mint was caused by the claim or an unrelated call in the wrapper.
export function delegatedClaimInput(tx,receipt,trace,managerCode,accountCode,implementationCode,priorCode) {
  try {
    if(!isDelegationEnvelope(tx,receipt)||!hex(managerCode)||
       !same(ethers.utils.keccak256(managerCode),DELEGATION_MANAGER_CODE_HASH)||
       !same(accountCode,DELEGATE_DESIGNATION)||(same(tx.type,"0x2")&&!same(priorCode,DELEGATE_DESIGNATION))||!hex(implementationCode)||
       !same(ethers.utils.keccak256(implementationCode),DELEGATE_IMPLEMENTATION_CODE_HASH))return null
    if(!trace||trace.type!=='CALL'||!same(trace.from,tx.from)||!same(trace.to,tx.to)||
       !same(trace.input,tx.input)||!zero(trace.value)||!Array.isArray(trace.calls))return null
    const found=[],allFrames=[],allLogs=[]
    const pending=[{frame:trace,parent:null,depth:0}]
    while(pending.length) {
      const node=pending.pop(),{frame,depth}=node
      if(!frame||!['CALL','STATICCALL'].includes(frame.type)||!address(frame.from)||!address(frame.to)||
         frame.error||frame.revertReason||depth>16||allFrames.length>=4096||
         (frame.calls!==undefined&&(!Array.isArray(frame.calls)||frame.calls.length+pending.length>4096))||(frame.logs!==undefined&&(!Array.isArray(frame.logs)||frame.logs.length>4096)))return null
      if(frame.type==='STATICCALL'&&frame.logs?.length)return null
      allFrames.push(node)
      for(const log of frame.logs||[]) {
        if(!fingerprint(log)||allLogs.length>=4096)return null
        allLogs.push(log)
      }
      if(same(frame.to,STAKING))found.push(node)
      for(const child of frame.calls||[])pending.push({frame:child,parent:node,depth:depth+1})
    }
    if(found.length!==1)return null
    const {frame:claim,parent,depth}=found[0]
    if(depth!==2||parent?.parent?.frame!==trace||parent.frame.type!=='CALL'||
       !same(parent.frame.from,DELEGATION_MANAGER)||!same(parent.frame.to,tx.from)||
       !selector(parent.frame.input,EXECUTE)||!zero(parent.frame.value)||
       claim.type!=='CALL'||!same(claim.from,tx.from)||!zero(claim.value)||
       !hex(claim.input)||claim.input.length>131200)return null
    const method=['claim','claimAll'].find(m=>selector(claim.input,iface.getSighash(m)))
    if(!method)return null
    const args=decode(method,claim.input)
    const ids=(method==='claimAll'?args[0]:[args[0]]).map(String)
    if(!ids.length||ids.length>2048||new Set(ids).size!==ids.length||claim.logs?.length||
       !Array.isArray(claim.calls)||claim.calls.length!==ids.length)return null
    const mintFrames=new Set(claim.calls),mintLogs=[]
    for(const child of claim.calls) {
      if(child.type!=='CALL'||!same(child.from,STAKING)||!same(child.to,PEARLS)||!zero(child.value)||
         !selector(child.input,iface.getSighash('mint'))||child.calls?.length||
         !Array.isArray(child.logs)||child.logs.length!==1)return null
      const [recipient,amount]=decode('mint',child.input)
      const log=child.logs[0]
      if(!same(recipient,tx.from)||!same(log.address,PEARLS)||log.topics.length!==3||
         !same(log.topics[0],transfer)||!same(log.topics[1],topic(ethers.constants.AddressZero))||
         !same(log.topics[2],topic(tx.from))||!/^0x[0-9a-f]{64}$/i.test(log.data)||
         !ethers.BigNumber.from(log.data).eq(amount))return null
      mintLogs.push(log)
    }
    // Reject unrelated token writes, extra mint logs and competing calls at any depth.
    for(const {frame} of allFrames)
      if(same(frame.to,PEARLS)&&frame.type!=='STATICCALL'&&!mintFrames.has(frame))return null
    const receiptLogs=receipt.logs
    if(!Array.isArray(receiptLogs)||!equalLogs(allLogs,receiptLogs))return null
    const pearlTransfers=receiptLogs.filter(log=>same(log.address,PEARLS)&&same(log.topics?.[0],transfer))
    if(!equalLogs(mintLogs,pearlTransfers))return null
    return claim.input
  } catch {return null}
}
