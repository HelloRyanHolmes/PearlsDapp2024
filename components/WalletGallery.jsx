import {useEffect,useState} from "react"
import {available, directInventory, nftKey} from "../utils/gallery.mjs"
import {polygonReads} from "../utils/polygonReads"
import Art from "./NFTArt"
import styles from "./ListingManager.module.css"

export default function WalletGallery({account,market,contributor,listed,onPick}){
  const [items,setItems]=useState([])
  const [status,setStatus]=useState("Loading wallet NFTs…")
  const [filter,setFilter]=useState("")
  const [page,setPage]=useState(0)
  const [revision,setRevision]=useState(0)
  const [loading,setLoading]=useState(false)
  useEffect(()=>{
    let cancelled=false
    const controller=new AbortController()
    async function load(){
      setLoading(true)
      setStatus("Loading wallet NFTs…")
      const scope="pearls"
      const indexed=fetch("https://dapps.tacotribe.shop/api/listing-gallery/"+scope,{signal:controller.signal})
        .then(r=>r.ok?r.json():null).catch(()=>null)
      const direct=await directInventory(polygonReads(),account)
      if(cancelled)return
      setItems(direct.items)
      setStatus("Checking other collections…")
      const results=await indexed
      if(cancelled)return
      if(results?.account===account.toLowerCase() && Array.isArray(results.items)){
        setItems([...direct.items,...results.items])
        setStatus(results.partial?"Some collections may be missing. You can enter an NFT manually.":"")
      }else setStatus("Showing supported collections. You can enter other NFTs manually.")
      setLoading(false)
    }
    load().catch(()=>{if(!cancelled){setStatus("Could not load the gallery. Retry or enter an NFT manually.");setLoading(false)}})
    return ()=>{cancelled=true;controller.abort()}
  },[account,market,contributor,revision])
  const visible=available(items,listed).filter(nft=>
    (nft.name+" #"+nft.id+" "+nft.collection).toLowerCase().includes(filter.trim().toLowerCase()))
  const index=Math.min(page,Math.max(0,Math.ceil(visible.length/12)-1))
  return <div>
    <label>Choose a wallet NFT<input type="search" placeholder="Search by collection or token ID" value={filter}
      onChange={e=>{setFilter(e.target.value);setPage(0)}}/></label>
    <p role="status">{status}</p>
    <div className={styles.tiles}>
      {visible.slice(index*12,index*12+12).map(item=><div key={nftKey(item)}>
        <Art address={item.collection} id={item.id} tokenId={item.id} alt={item.name} name={item.name} className={styles.thumb}/>
        <button type="button" title={item.collection} onClick={()=>onPick(item)}>{item.name} #{item.id}</button>
      </div>)}
    </div>
    <p>{visible.length ? (index*12+1)+"–"+Math.min(index*12+12,visible.length)+" of "+visible.length : loading?"":"No matching NFTs."}</p>
    {visible.length>12 && <>
      <button type="button" disabled={index===0} onClick={()=>setPage(index-1)}>Previous</button>
      <button type="button" disabled={(index+1)*12>=visible.length} onClick={()=>setPage(index+1)}>Next</button>
    </>}
    <button type="button" disabled={loading} onClick={()=>setRevision(n=>n+1)}>Reload NFTs</button>
  </div>
}
