// Account-scoped, in-memory action locks survive React account-scope remounts.
// They never choose a wallet; the actual connector/address must still be verified.
const active = new Map()
const pending = new Map()
const key = address => String(address).toLowerCase()
const storageKey = address => 'pearls-claim-pending-v1:' + key(address)
const validHash = hash => /^0x[a-f0-9]{64}$/i.test(hash || '')
const browserStorage = () => {try {return typeof window !== 'undefined' ? window.localStorage : undefined} catch {return undefined}}

export function beginStakingAction(address) {
  if (!address || active.has(key(address))) return null
  const walletKey=key(address),lock=Symbol('staking')
  active.set(walletKey,lock)
  return () => {if(active.get(walletKey)===lock)active.delete(walletKey)}
}

export function rememberStakingPending(address,hash,nonce,storage=browserStorage()) {
  if(!validHash(hash))return
  const record={hash,nonce}
  pending.set(key(address),record)
  try {storage?.setItem(storageKey(address),JSON.stringify(record))} catch {}
}

export function getStakingPending(address,storage=browserStorage()) {
  let record=pending.get(key(address))
  try {
    const saved=JSON.parse(storage?.getItem(storageKey(address))||'null')
    if(validHash(saved?.hash))record=saved
  } catch {}
  return validHash(record?.hash)?record:null
}

export function forgetStakingPending(address,hash,storage=browserStorage()) {
  if(pending.get(key(address))?.hash===hash)pending.delete(key(address))
  try {
    const saved=JSON.parse(storage?.getItem(storageKey(address))||'null')
    if(saved?.hash===hash)storage?.removeItem(storageKey(address))
  } catch {}
}

export async function reconcileStakingPending(address,reads,onConfirmed,storage=browserStorage()) {
  const previous=getStakingPending(address,storage)
  if(!previous)return
  let receipt
  try {
    receipt=await reads.getTransactionReceipt(previous.hash)
    if(receipt) {
      if(![0,1].includes(receipt.status)||!receipt.from||key(receipt.from)!==key(address)||
        (receipt.transactionHash&&receipt.transactionHash.toLowerCase()!==previous.hash.toLowerCase()))throw Error('Pending receipt is not attributable to the selected wallet')
      if(receipt.status===1)onConfirmed(receipt.transactionHash||previous.hash)
      forgetStakingPending(address,previous.hash,storage)
      return
    }
    if(Number.isInteger(previous.nonce)&&(await reads.getTransactionCount(address,'latest'))>previous.nonce) {
      // A replacement consumed this nonce; fresh staking state is authoritative.
      forgetStakingPending(address,previous.hash,storage)
      return
    }
  } catch(error) {throw Object.assign(error,{pendingHash:previous.hash})}
  throw Object.assign(Error('Previous staking action still pending'),{code:'PENDING_CLAIM',pendingHash:previous.hash})
}

export async function settleStakingTransaction(address,transaction,onConfirmed,storage=browserStorage()) {
  const hash=transaction.hash
  rememberStakingPending(address,hash,transaction.nonce,storage)
  let receipt
  try {
    receipt=await transaction.wait()
  } catch(error) {
    if(error.code==='TRANSACTION_REPLACED'&&error.receipt&&error.reason==='repriced'&&!error.cancelled)receipt=error.receipt
    else {
      if(error.receipt&&(error.code==='TRANSACTION_REPLACED'||error.receipt.status===0))forgetStakingPending(address,hash,storage)
      throw Object.assign(error,{pendingHash:getStakingPending(address,storage)?.hash})
    }
  }
  if(receipt?.status!==1) {
    if(receipt?.status===0)forgetStakingPending(address,hash,storage)
    throw Object.assign(Error('Transaction not confirmed successfully'),{code:'CLAIM_FAILED',pendingHash:getStakingPending(address,storage)?.hash})
  }
  if(receipt.from&&key(receipt.from)!==key(address))
    throw Object.assign(Error('Unexpected transaction sender'),{pendingHash:hash})
  onConfirmed(receipt.transactionHash||hash)
  forgetStakingPending(address,hash,storage)
  return receipt
}
