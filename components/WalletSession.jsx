"use client"
import { createContext, useContext, useEffect, useRef, useState } from "react"
import { useAccount, useDisconnect } from "wagmi"
import { getConfig } from "@wagmi/core"
import { useAccountModal, useConnectModal } from "@rainbow-me/rainbowkit"
import { readAccounts, reconcile, supportsPicker, switchError } from "../utils/walletAccounts.mjs"
import styles from "./WalletSession.module.css"

const WalletMenu = createContext(null)
export const useWalletMenu = () => useContext(WalletMenu)

export default function WalletSession({children}) {
  const {address,connector,isConnected,status} = useAccount()
  const {disconnectAsync} = useDisconnect()
  const {openConnectModal} = useConnectModal()
  const {openAccountModal} = useAccountModal()
  const [reconnect,setReconnect] = useState(false)
  const [accounts,setAccounts] = useState([])
  const [picker,setPicker] = useState(false)
  const [busy,setBusy] = useState(false)
  const [message,setMessage] = useState("")
  const dialog = useRef(null)
  const choice = useRef(null)
  const seq = useRef(0)
  const waiting = useRef(false)

  async function refresh({request=false,select,manual=false}={}) {
    if (!connector || !address || waiting.current) return
    const id = ++seq.current
    const interactive = request || Boolean(select)
    if (interactive) waiting.current = true
    if (manual || interactive) {
      setMessage("")
      setBusy(true)
    }
    try {
      const provider = await connector.getProvider()
      if (id !== seq.current) return
      setPicker(supportsPicker(provider))
      const list = await readAccounts(provider,request)
      if (id !== seq.current) return
      const active = reconcile(getConfig(),connector,address,list,request ? null : choice.current,select,provider)
      if (!active) return
      choice.current = active
      setAccounts(list)
      setMessage(request && active.address.toLowerCase() === address.toLowerCase()
        ? "Choose an address below. If your account is missing, reconnect and select it in your wallet." : "")
      if (select) dialog.current?.close()
    } catch (err) {
      if (id === seq.current && dialog.current?.open) setMessage(switchError(err))
    } finally {
      if (id === seq.current) {
        waiting.current = false
        setBusy(false)
      }
    }
  }

  useEffect(()=>{
    seq.current++
    waiting.current = false
    setBusy(false)
    setMessage("")
    setAccounts([])
    setPicker(false)
    if (!isConnected || !connector || !address) {
      choice.current = null
      dialog.current?.close()
      return
    }
    // wagmi handles accountsChanged. Re-read after returning from a mobile
    // wallet as browsers can suspend the tab while that event is delivered.
    const sync = () => { if (!document.hidden) refresh() }
    sync()
    document.addEventListener("visibilitychange",sync)
    window.addEventListener("focus",sync)
    window.addEventListener("pageshow",sync)
    return ()=>{
      seq.current++
      document.removeEventListener("visibilitychange",sync)
      window.removeEventListener("focus",sync)
      window.removeEventListener("pageshow",sync)
    }
  },[address,connector,isConnected])

  useEffect(()=>{
    if (reconnect && status === "disconnected" && openConnectModal) {
      setReconnect(false)
      openConnectModal()
    }
  },[reconnect,status,openConnectModal])

  async function leave(again) {
    if (waiting.current) return
    waiting.current = true
    seq.current++
    setBusy(true)
    try {
      await disconnectAsync()
      dialog.current?.close()
      setReconnect(again)
    } catch {
      setMessage("Disconnect failed. Check your wallet and try again.")
    } finally {
      setBusy(false)
      waiting.current = false
    }
  }

  function open() {
    dialog.current.showModal()
    refresh({manual:true})
  }

  return <WalletMenu.Provider value={open}>
    {children}
    <dialog ref={dialog} className={styles.panel} aria-labelledby="wallet-heading"
      onClick={e=>{if(e.target===dialog.current) dialog.current.close()}}>
      <div>
        <header><h2 id="wallet-heading">Switch wallet</h2>
          <button type="button" aria-label="Close wallet menu" onClick={()=>dialog.current.close()}>×</button>
        </header>
        <p>Connected via {connector?.name}</p>
        <strong>{address}</strong>
        {accounts.length>1 && <section>
          <h3>Shared accounts</h3>
          {accounts.map(a=><button type="button" key={a} disabled={busy || a.toLowerCase()===address?.toLowerCase()}
            onClick={()=>refresh({select:a})}>{a.toLowerCase()===address?.toLowerCase() ? "Current · " : ""}{a}</button>)}
        </section>}
        {picker && <button type="button" className={styles.primary} disabled={busy} onClick={()=>refresh({request:true})}>Choose accounts in MetaMask</button>}
        <button type="button" disabled={busy} onClick={()=>refresh({manual:true})}>Refresh accounts</button>
        <p role="status">{busy ? "Checking wallet…" : message}</p>
        <p>Missing an account? Reconnect and select it in your wallet. You can also choose another wallet app.</p>
        <button type="button" className={picker ? "" : styles.primary} disabled={busy} onClick={()=>leave(true)}>Reconnect or change wallet</button>
        <footer>
          <button type="button" disabled={busy || !openAccountModal} onClick={()=>{dialog.current.close();openAccountModal()}}>Account details</button>
          <button type="button" disabled={busy} onClick={()=>leave(false)}>Disconnect</button>
        </footer>
      </div>
    </dialog>
  </WalletMenu.Provider>
}
