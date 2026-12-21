import { ethers } from "ethers"

// Read only. Keep transaction signers on the connected wallet.
class PolygonReader extends ethers.providers.StaticJsonRpcProvider {
  backup = null

  async send(method, params) {
    try {
      return await super.send(method, params)
    } catch (error) {
      // Only retry public contract reads, never wallet or transaction calls.
      if (!["eth_call", "eth_blockNumber"].includes(method) || /revert/i.test(error.error?.message || error.reason || "")) throw error
      this.backup ??= new ethers.providers.StaticJsonRpcProvider({
        url: "https://polygon-bor-rpc.publicnode.com", timeout: 8000, throttleLimit: 1,
      }, 137)
      return this.backup.send(method, params)
    }
  }
}

let provider
export function polygonReads() {
  if (!provider) {
    provider = new PolygonReader({
      url: "https://polygon.drpc.org",
      timeout: 6000,
      throttleLimit: 1,
    }, 137)
  }
  return provider
}
