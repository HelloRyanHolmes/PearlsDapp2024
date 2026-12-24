"use client"
import {queueAnnouncement} from "../utils/announcementClient"
import { useEffect, useRef, useState } from "react"
import { ethers } from "ethers"
import { activeSigner } from "../utils/activeSigner"
import { polygonReads } from "../utils/polygonReads"
import { contractAdds } from "../utils/contractAdds"
import raffleABI from "../utils/newAbis/raffleabi"

import { maxRaffles, inventory, nftABI, openSea, openSeaFields, parseListing, planAction, same } from "../utils/listingActions.mjs"
import Art from "./NFTArt"
import { nftKey } from "../utils/gallery.mjs"
import WalletGallery from "./WalletGallery"
import styles from "./ListingManager.module.css"

const labels = {
  approve:"Approve this NFT", setMinimartItem:"List NFT", setRaffleItem:"Create raffle",
  unListItem:"Unlist NFT", declareWinner:"Declare winner", deleteRaffle:"Delete raffle"
}

function contracts(market, provider) {
  const raffle = new ethers.Contract(contractAdds.raffle, raffleABI, provider)
  return {app:raffle}
}

export default function ListingManager({account, market}) {
  const title = "Pearls Raffle"
  const currency = "PEARLS"
  const [rows,setRows] = useState(null)
  const [review,setReview] = useState(null)
  const [message,setMessage] = useState("")
  const [hash,setHash] = useState("")
  const [busy,setBusy] = useState(false)
  const [pending,setPending] = useState(false)
  const [showGallery,setShowGallery] = useState(false)
  const [picked,setPicked] = useState(null)
  const [manual,setManual] = useState(false)
  const [url,setUrl] = useState("")
  const linked = url.trim() ? openSeaFields(url) : null
  const invalidLink = !!url.trim() && !linked
  const lock = useRef(false)
  const live = useRef(true)
  useEffect(() => {
    live.current = true
    return () => { live.current = false }
  }, [])

  async function run(work) {
    if (lock.current || pending) return
    lock.current = true
    setBusy(true)
    setMessage("")
    try { await work() }
    catch (err) {
      const rejected = err.code === 4001 || err.code === "ACTION_REJECTED"
      setMessage(rejected ? "Request cancelled." : err.code ? "Could not complete the request. Check Polygon, the NFT and the transaction status before retrying." : err.message)
    } finally {
      setBusy(false)
      lock.current = false
    }
  }
  const reload = () => run(async () => {
    setReview(null)
    setRows(await inventory(contracts(market,polygonReads()).app,market,account))
  })

  async function prepare(action,item,provider) {
    const {app,other} = contracts(market,provider)
    const nft = new ethers.Contract(item.collection,nftABI,provider)
    const plan = await planAction({app,other,nft,market,account,action,item})
    return {plan, target:plan.method === "approve" ? nft : app}
  }

  async function inspect(action,item) {
    setHash("")
    setReview(null)
    const {plan} = await prepare(action,item,polygonReads())
    setReview({item,action,plan})
  }

  function submit(event) {
    event.preventDefault()
    const form = Object.fromEntries(new FormData(event.currentTarget))
    if(!manual && !picked && !url.trim()) {setMessage("Choose a wallet NFT first.");return}
    if(picked)form.url=openSea(picked.collection,picked.id)
    run(() => inspect("create",parseListing(form,market)))
  }

  async function confirm() {
    const {item,action,plan:expected} = review
    const signer = await activeSigner(account)
    const {plan,target} = await prepare(action,item,signer.provider)
    if (JSON.stringify(plan) !== JSON.stringify(expected)) {
      setReview(null)
      throw Error("Contract state changed. Review the action again.")
    }
    const {method,args} = plan
    const contract = target.connect(signer)
    await contract.callStatic[method](...args)
    if (!live.current || !same(await signer.getAddress(),account)) return
    await activeSigner(account)
    if (!live.current) return
    setMessage("Confirm in your wallet on Polygon.")
    const tx = await contract[method](...args)
    setPending(true)
    setHash(tx.hash)
    setMessage("Waiting for confirmation on Polygon…")
    let receipt
    try { receipt = await tx.wait() }
    catch {
      throw Error("Confirmation unavailable. Check the transaction on PolygonScan and refresh before retrying.")
    }
    if (receipt.status===1&&!market&&(method==="setRaffleItem"||method==="declareWinner"))queueAnnouncement(receipt.transactionHash||tx.hash)
    if (!live.current) return
    if (!receipt.status) throw Error("Transaction failed. Check the receipt.")
    setPending(false)
    setReview(null)
    if (method === "approve") {
      const next = await prepare(action,item,signer.provider)
      if (next.plan.method === "approve") throw Error("Approval not yet visible. Review the NFT again.")
      setReview({item,action,plan:next.plan})
      setMessage("Approval confirmed. Review the separate listing transaction.")
    } else {
      setMessage("Confirmed. Refreshing listings…")
      window.location.reload()
    }
  }

  function summary(item) {
    const {collection,id,price,total,sold,limit} = item
    return <div className={styles.summary}>
      <Art key={collection+id} address={collection} id={id} tokenId={id} alt={"NFT #"+id} name={"NFT #"+id} className={styles.art} />
      <div><a target="_blank" rel="noopener noreferrer" href={openSea(collection,id)}>NFT #{id} ↗</a>
        <p>{collection}</p>
        <strong>{price} {currency}{!market && " per ticket"}</strong>
        {!market && <p>{sold !== undefined ? sold+" of " : ""}{total} tickets{sold !== undefined && " sold"} · {limit} per wallet</p>}
      </div>
    </div>
  }

  const destination = market ? contractAdds.minimart : contractAdds.raffle
  return <details className={styles.panel} onToggle={e=>{
    if (e.currentTarget.open) {setShowGallery(true); if(rows === null) reload()}
  }}>
    <summary>Manage {title}</summary>
    <div className={styles.content}>
      <p>Polygon · Owner wallet {account.slice(0,6)}…{account.slice(-4)}</p>
      <form onSubmit={submit} hidden={!!review}>
        {!market && rows && <p role="status">{rows.length} of {maxRaffles} raffles active{rows.length>=maxRaffles ? ". Finish one before adding another." : ""}</p>}
        <fieldset disabled={busy || pending || (!market && rows?.length>=maxRaffles)}>
          <legend>{market ? "New listing" : "New raffle"}</legend>
          {picked ? <>
            <div className={styles.summary}>
              <Art key={nftKey(picked)} address={picked.collection} id={picked.id} tokenId={picked.id} alt={picked.name} name={picked.name} className={styles.art}/>
              <div>{picked.name} #{picked.id}<p>{picked.collection}</p></div>
            </div>
            <button type="button" onClick={()=>setPicked(null)}>Change NFT</button>
          </> : <>
            <label>OpenSea Polygon link
              <input name="url" value={url} onChange={e=>{setUrl(e.target.value);setMessage("");setManual(false)}}
                placeholder="Paste an OpenSea Polygon item link" aria-invalid={invalidLink} />
            </label>
            {invalidLink && <p role="alert">Use a Polygon item link with a contract address and token ID.</p>}
            {(manual || linked) && <div key={manual?"manual":"linked"} className={styles.grid}>
              <label>NFT contract<input name="collection" required readOnly={!!linked} value={linked?.collection} placeholder="0x…" /></label>
              <label>Token ID<input name="id" inputMode="numeric" required readOnly={!!linked} value={linked?.id} placeholder="0" /></label>
            </div>}
            <button type="button" onClick={()=>{setManual(!manual && !url.trim());setUrl("");setMessage("")}}>
              {manual || url.trim()?"Choose from wallet":"Enter contract manually"}
            </button>
            {!manual && !url.trim() && showGallery && <WalletGallery account={account} market={market} listed={rows||[]}
              onPick={item=>{setPicked(item);setMessage("")}}/>}
          </>}
          <div className={styles.grid}>
            {!market && <>
              <label>Total tickets<input name="total" inputMode="numeric" required /></label>
              <label>Limit per wallet<input name="limit" inputMode="numeric" required /></label>
            </>}
            <label>{market ? "Price" : "Price per ticket"} ({currency})<input name="price" required inputMode="decimal" /></label>
          </div>
          <button disabled={invalidLink}>Review {market ? "listing" : "raffle"}</button>
        </fieldset>
      </form>
      {review && <section>
        <h3>{labels[review.plan.method]}</h3>
        {summary(review.item)}
        <p>{title} contract</p><p>{destination}</p>
        {review.plan.method === "approve" && <p>Allow this contract to transfer only the NFT above. Listing requires a second confirmation. Approval remains if you stop here.</p>}
        {review.action === "winner" && <p>This will finalize the raffle and award the NFT. This cannot be undone.</p>}
        {review.action === "delete" && <p>This permanently removes the empty raffle.</p>}
        <button disabled={busy || pending} onClick={()=>run(confirm)}>{labels[review.plan.method]} in wallet</button>
        <button disabled={busy || pending} onClick={()=>{setReview(null);setMessage("")}}>Cancel</button>
      </section>}
      <div role="status">{message || (busy && "Checking Polygon…")}</div>
      {hash && <a target="_blank" rel="noopener noreferrer" href={"https://polygonscan.com/tx/"+hash}>View transaction ↗</a>}
      {!review && <section>
        <h3>{market ? "Current listings" : "Active raffles"}</h3>
        <button disabled={busy || pending} onClick={reload}>Refresh</button>
        {rows?.length === 0 && <p>No active listings.</p>}
        {rows?.map(item=><article key={item.index}>
          {!market && <h4>Raffle {item.index+1}</h4>}
          {summary(item)}
          {market ? <button disabled={busy} onClick={()=>run(()=>inspect("unlist",item))}>Review unlisting</button> :
            item.sold === "0" ? <button disabled={busy} onClick={()=>run(()=>inspect("delete",item))}>Review deletion</button> :
            <button disabled={busy} onClick={()=>run(()=>inspect("winner",item))}>Review winner draw</button>}
        </article>)}
      </section>}
    </div>
  </details>
}
