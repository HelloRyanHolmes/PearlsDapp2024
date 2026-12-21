import test from "node:test"
import assert from "node:assert/strict"
import { EventEmitter } from "node:events"
import { createConfig, getAccount, watchAccount } from "@wagmi/core"
import { readAccounts, reconcile, switchError, supportsPicker } from "../utils/walletAccounts.mjs"
import { activeSigner } from "../utils/activeSigner.js"

const main = "0x"+"11".repeat(20)
const owner = "0x"+"22".repeat(20)

test("MetaMask prompts only on request and re-reads authorized accounts",async()=>{
  const calls=[]
  const wallet={isMetaMask:true,request:async call=>{
    calls.push(call)
    if (call.method==="eth_accounts") return [main,owner,owner]
    assert.deepEqual(call,{method:"wallet_requestPermissions",params:[{eth_accounts:{}}]})
  }}
  assert.deepEqual(await readAccounts(wallet),[main,owner])
  assert.equal(calls.length,1)
  assert.deepEqual(await readAccounts(wallet,true),[main,owner])
  assert.deepEqual(calls.map(c=>c.method),["eth_accounts","wallet_requestPermissions","eth_accounts"])
  assert(!supportsPicker({...wallet,session:{}}))
  await assert.rejects(readAccounts({...wallet,isWalletConnect:true},true), /Reconnect/)
  assert.match(switchError({code:4001}),/cancelled/)
  assert.match(switchError({code:-32002}),/pending/)
})

test("wagmi, signer, owner session and mobile resume follow wallet selection", async()=>{
  const config=createConfig({publicClient:{chain:{id:137}}})
  const connector=new EventEmitter()
  let accounts=[main,owner]
  connector.id="test"
  connector.getProvider=async()=>({request:async({method})=>{
    if (method==="eth_accounts")return accounts
    if (method==="eth_chainId")return "0x89"
    throw Error("Unexpected wallet request: "+method)
  }})
  config.setState(s=>({...s,connector,status:"connected",data:{account:main,chain:{id:137}}}))
  const events=[]
  const stop=watchAccount(state=>events.push(state.address))
  const picked=reconcile(config,connector,main,accounts,null,owner)
  assert.equal(getAccount().address,owner)
  assert.equal(events.at(-1),owner)
  assert.equal(await (await activeSigner(owner)).getAddress(),owner)
  await assert.rejects(activeSigner(main),/Reconnect/)
  reconcile(config,connector,owner,accounts,picked)
  assert.equal(getAccount().address,owner)
  assert.equal(reconcile(config,{},owner,[main]),null)
  assert.equal(reconcile(config,connector,main,[main]),null)
  assert.throws(()=>reconcile(config,connector,owner,[main],picked,owner),/no longer shared/)
  accounts=[main]
  await assert.rejects(activeSigner(owner),/Polygon/)
  reconcile(config,connector,owner,accounts,picked)
  assert.equal(getAccount().address,main)
  accounts=[owner,main]
  reconcile(config,connector,main,accounts)
  assert.equal(getAccount().address,owner)
  connector.emit("change",{account:main})
  assert.equal(getAccount().address,main)
  reconcile(config,connector,main,[])
  assert(!getAccount().isConnected)
  stop()
})
