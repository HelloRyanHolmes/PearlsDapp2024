import { ethers } from 'ethers'

// fetchMyNfts() returns (tokenId, rewards, stakeType) for the connected wallet.
// The reward is in token base units, not a browser-calculated estimate.
export function stakingRows(rows) {
  return rows.map(([id, reward, status]) => ({
    tokenId: String(id), reward: ethers.utils.formatEther(reward),
    stakeType: Number(status), name: 'Pearls #' + id,
  }))
}

export function stakingRewardLabel(item) {
  if (item?.stakeType === 0) return 'Stake to get rewards'
  if (item?.stakeType === 1 && typeof item.reward === 'string' && /^\d+(?:\.\d+)?$/.test(item.reward))
    return `Claimable: ${item.reward} PEARLS`
  return 'Reward unavailable'
}
