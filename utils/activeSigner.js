import { getAccount } from "@wagmi/core"
import { ethers } from "ethers"

// Use the connector chosen in RainbowKit, including WalletConnect on mobile.
export async function activeSigner(expectedAddress) {
  return signerForAccount(expectedAddress, getAccount())
}

export async function signerForAccount(expectedAddress, { connector, address }) {
  if (!connector || !address || address.toLowerCase() !== expectedAddress?.toLowerCase()) {
    throw new Error("Reconnect the selected wallet")
  }
  const wallet = await connector.getProvider()
  const provider = new ethers.providers.Web3Provider(wallet, 137)
  const [chainId, accounts] = await Promise.all([
    provider.send("eth_chainId", []),
    provider.listAccounts(),
  ])
  if (Number(chainId) !== 137 || !accounts.some(a => a.toLowerCase() === address.toLowerCase())) {
    throw new Error("Select the connected account on Polygon")
  }
  return provider.getSigner(address)
}
