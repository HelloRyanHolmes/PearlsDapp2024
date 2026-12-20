import test from "node:test"
import { ethers } from "ethers"
import { polygonReads } from "../utils/polygonReads.js"
import assert from "node:assert/strict"
import { signerForAccount } from "../utils/activeSigner.js"

const owner = "0x0000000000000000000000000000000000000001"
const other = "0x0000000000000000000000000000000000000002"

function wallet(chain = "0x89", accounts = [owner]) {
  const calls = []
  const provider = {
    async request({ method }) {
      calls.push(method)
      if (method === "eth_accounts") return accounts
      if (method === "eth_chainId") return chain
      throw Error("Unexpected request")
    },
  }
  return { calls, address: owner, connector: { getProvider: async () => provider } }
}

test("the selected mobile connector supplies the signer without an injected global", async () => {
  const selected = wallet()
  const signer = await signerForAccount(owner, selected)
  assert.equal(await signer.getAddress(), owner)
  assert.deepEqual(selected.calls.sort(), ["eth_accounts", "eth_chainId"])
})

test("disconnected and stale addresses fail before using the connector", async () => {
  const selected = wallet()
  await assert.rejects(signerForAccount(owner, {}), /Reconnect/)
  await assert.rejects(signerForAccount(other, selected), /Reconnect/)
  assert.deepEqual(selected.calls, [])
})

test("another chain or changed wallet account cannot supply the signer", async () => {
  await assert.rejects(signerForAccount(owner, wallet("0x1")), /Polygon/)
  await assert.rejects(signerForAccount(owner, wallet("0x89", [other])), /Polygon/)
})

test("a transport outage retries a public read once and never retries other calls", async t => {
  const attempts = []
  const reader = polygonReads()
  t.mock.method(ethers.providers.StaticJsonRpcProvider.prototype, "send", async function (method) {
    attempts.push(method)
    if (this === reader) throw new Error("offline")
    return "0x01"
  })
  assert.equal(await reader.send("eth_call", []), "0x01")
  await assert.rejects(reader.send("eth_chainId", []), /offline/)
  assert.deepEqual(attempts, ["eth_call", "eth_call", "eth_chainId"])
})
