import {ethers} from "ethers"

// A completed draw may move another prize into this index while a wallet is open.
export function validatePurchase(expected, current, amount) {
  if (!current || [0,1,4,6,7].some(i=>String(expected[i]).toLowerCase()!==String(current[i]).toLowerCase()) ||
      !Number.isSafeInteger(amount) || amount<1 ||
      ethers.BigNumber.from(current[3]).add(amount).gt(current[4]) ||
      ethers.BigNumber.from(current[5]).add(amount).gt(current[6])) {
    throw Object.assign(Error("Prize or ticket availability changed. Refresh before buying."),{code:"RAFFLE_CHANGED"})
  }
}
