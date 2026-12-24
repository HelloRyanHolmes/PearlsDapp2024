import { ethers } from "ethers"

const equal = (a,b) => Boolean(a && b && a.toLowerCase() === b.toLowerCase())

export function supportsPicker(provider) {
  return Boolean(provider?.isMetaMask && !provider.isWalletConnect && !provider.session)
}

export async function readAccounts(provider, requestAccess = false) {
  if (requestAccess) {
    if (!supportsPicker(provider)) throw Error("Use Reconnect to choose another account.")
    await provider.request({ method:"wallet_requestPermissions", params:[{eth_accounts:{}}] })
  }
  const accounts = await provider.request({method:"eth_accounts"})
  if (!Array.isArray(accounts)) throw Error("Wallet did not return an account list.")
  return [...new Set(accounts.map(a=>ethers.utils.getAddress(a)))]
}

// Preserve an explicit choice among authorized accounts while the wallet's
// primary address is unchanged. Never take an address from a URL or storage.
export function reconcile(config, connector, before, accounts, choice, requested, provider) {
  if (config.connector !== connector || config.status !== "connected" ||
      !equal(config.data?.account,before)) return null
  const primary = accounts[0]
  if (requested && !accounts.some(a=>equal(a,requested))) throw Error("This account is no longer shared. Refresh accounts.")
  if (!primary) {
    config.clearState()
    return null
  }
  // A repeated accountsChanged can make wagmi briefly report the unchanged primary.
  const preserve = choice?.connector === connector && choice.provider===provider && equal(primary,choice.primary) &&
    (equal(before,choice.address)||equal(before,primary)) && accounts.some(a=>equal(a,choice.address))
  const address = accounts.find(a=>equal(a,requested)) || (preserve ? accounts.find(a=>equal(a,choice.address)) : primary)
  if (!equal(address,before)) {
    config.setState(state=>({...state,data:{...state.data,account:address}}))
  }
  return {address,primary,connector,provider}
}

export function switchError(error) {
  if (error?.code === 4001 || error?.code === "ACTION_REJECTED") return "Account selection cancelled."
  if (error?.code === -32002) return "Open MetaMask to finish the pending request."
  return "Could not refresh accounts. Unlock your wallet or reconnect to choose an account."
}
