import { ethers } from 'ethers'

// Keep each wallet request bounded. Wallets may impose lower limits than Polygon;
// estimate every batch before prompting, and shrink without signing when needed.
export const MAX_CLAIM_BATCH = 100
export const MAX_CLAIM_GAS = ethers.BigNumber.from(6_000_000)

export function claimableTokenIds(items) {
  return [...new Set(items.filter(item => item.stakeType === 1 &&
    typeof item.reward === 'string' && /^\d+(?:\.\d+)?$/.test(item.reward) &&
    /[1-9]/.test(item.reward)).map(item => String(item.tokenId)))]
}

export function claimErrorMessage(error) {
  if (error?.code === 4001 || error?.code === 'ACTION_REJECTED' ||
      error?.error?.code === 4001) return 'The wallet request was cancelled.'
  if (error?.code === 'TRANSACTION_REPLACED' && error.cancelled) return 'The transaction was cancelled or replaced.'
  if (error?.code === 'PENDING_CLAIM') return 'A previous claim is still pending. Wait for it to confirm in your wallet before retrying.'
  if (error?.code === 'CLAIM_FAILED') return 'The claim transaction was not successful.'
  return 'The wallet or network could not complete this batch.'
}

const canShrink = error => {
  const code = error?.code
  const message = [error?.message, error?.reason, error?.error?.message].join(' ')
  return code === 'UNPREDICTABLE_GAS_LIMIT' || code === 'CALL_EXCEPTION' ||
    /gas limit|exceed(?:s|ed).*gas|too (?:many|large)|transaction size|execution reverted/i.test(message)
}

export async function runClaimBatches(ids, {
  getContract, onProgress = () => {}, onSubmit = () => {},
  onSettled = () => {}, onConfirmed = () => {},
}) {
  const tokenIds = [...new Set(ids.map(String))]
  const total = tokenIds.length
  let completed = 0, transactions = 0, pendingHash, batchSize = MAX_CLAIM_BATCH
  try {
    while (completed < total) {
      const contract = await getContract()
      let batch, gasLimit
      // Only preflight calls can shrink the batch. Never resubmit a wallet request.
      for (;;) {
        batch = tokenIds.slice(completed, completed + batchSize)
        onProgress({ total, completed, transactions, batch: batch.length, phase: 'estimating' })
        try {
          const estimate = ethers.BigNumber.from(await contract.estimateGas.claimAll(batch))
          gasLimit = estimate.mul(120).add(99).div(100)
          if (gasLimit.gt(MAX_CLAIM_GAS)) {
            const error = new Error('Estimated gas exceeds the safe batch gas limit')
            if (batch.length === 1) throw error
            batchSize = Math.max(1, Math.floor(batch.length / 2))
            continue
          }
          break
        } catch (error) {
          if (batch.length === 1 || !canShrink(error)) throw error
          batchSize = Math.max(1, Math.floor(batch.length / 2))
        }
      }
      // Revalidate the selected Polygon wallet after estimation.
      const signingContract = await getContract()
      onProgress({ total, completed, transactions, batch: batch.length, phase: 'approval' })
      const transaction = await signingContract.claimAll(batch, { gasLimit })
      pendingHash = transaction.hash
      onSubmit(pendingHash, transaction.nonce)
      onProgress({ total, completed, transactions, batch: batch.length, phase: 'confirming', hash: pendingHash })
      let receipt
      try {
        receipt = await transaction.wait()
      } catch (error) {
        if (error.code === 'TRANSACTION_REPLACED' && error.receipt) {
          // Only a repricing is safe to treat as this same claim.
          if (error.reason === 'repriced' && !error.cancelled) receipt = error.receipt
          else {
            onSettled(pendingHash)
            pendingHash = undefined
            throw error
          }
        } else if (error.receipt && error.receipt.status === 0) {
          onSettled(pendingHash)
          pendingHash = undefined
          throw error
        } else throw error
      }
      if (receipt?.status !== 1) {
        if (receipt?.status === 0) {
          onSettled(pendingHash)
          pendingHash = undefined
        }
        throw Object.assign(new Error('Claim receipt not successful'), { code: 'CLAIM_FAILED' })
      }
      onConfirmed(receipt.transactionHash || pendingHash)
      onSettled(pendingHash)
      pendingHash = undefined
      completed += batch.length
      transactions += 1
      onProgress({ total, completed, transactions, batch: 0, phase: 'confirmed' })
    }
    return { total, completed, transactions, status: 'complete' }
  } catch (error) {
    return { total, completed, transactions, pendingHash, status: 'stopped', error }
  }
}


