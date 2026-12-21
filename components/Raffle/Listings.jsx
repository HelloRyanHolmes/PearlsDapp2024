import Art from "../NFTArt"
import {useEffect, useState} from "react"
import Image from "next/image"
import {ethers} from "ethers"
import {readWinners} from "../../utils/winners.mjs"
import {polygonReads} from "../../utils/polygonReads"
import {contractAdds} from "../../utils/contractAdds"
import abi from "../../utils/newAbis/raffleabi"
import OwnerTools from "../../components/OwnerTools"
import styles from "../../components/RaffleBoard.module.css"
import RaffleFetcher, { TicketStats } from "./raffleFetcher"
import PastWinners from "./pastwinners"
import banner from "@/assets/images/raffle_banner.png"

export default function Listings({address}) {
  const [active,setActive] = useState(null)
  const [winners,setWinners] = useState(null)
  const [selected,select] = useState(0)
  const [refresh,retry] = useState(0)
  useEffect(()=>{
    let live = true
    setActive(null)
    setWinners(null)
    const contract = new ethers.Contract(contractAdds.raffle,abi,polygonReads())
    contract.fetchActiveRaffles({from:address}).then(rows=>{
      if(live) setActive(rows.map((row,index)=>({row,index})).filter(({row})=>row[0]!==ethers.constants.AddressZero))
    }).catch(()=>{if(live)setActive(undefined)})
    readWinners(contract,address).then(rows=>{if(live)setWinners(rows)})
      .catch(()=>{if(live)setWinners(undefined)})
    return ()=>{live=false}
  },[address,refresh])
  const current = active?.[selected]
  const count = active?.length || 0
  // Balance the rows while keeping every active prize visible.
  const columns = count<=5 ? count : Math.ceil(count/2)
  const phoneColumns = count<=4 ? 2 : count<=9 ? 3 : 4
  const reload = <button className={styles.retry} onClick={()=>{select(0);retry(n=>n+1)}}>Retry</button>
  return <section aria-label="Pearls Raffle" className={styles.board}>
    <div className={styles.top}>
      {/* Keep the original artwork. Mask its flat pink canvas only in this header. */}
      <svg width="0" height="0" aria-hidden="true" style={{position:"absolute"}}>
        <defs>
          <filter id="pearl-raffle-key" colorInterpolationFilters="sRGB" x="0" y="0" width="100%" height="100%">
            <feFlood floodColor="#ffd7dd" result="pink"/>
            <feBlend in="SourceGraphic" in2="pink" mode="difference"/>
            <feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  13 13 13 0 -0.16" result="mask"/>
            <feComposite in="SourceGraphic" in2="mask" operator="in"/>
          </filter>
        </defs>
      </svg>
      <Image priority unoptimized style={{filter:"url(#pearl-raffle-key)"}} src={banner} alt="Pearls Raffle" className={styles.banner}/>
      {count>1 && <p className={styles.unit}>Ticket prices in $PEARLS</p>}
      <OwnerTools key={address}/>
    </div>
    <div className={styles.layout}>
      <section className={styles.active} aria-label="Active raffles">
        {count>1 ? <>
          <h2 className={styles.choose}>Choose a prize</h2>
          <div className={styles.gallery} role="group" aria-label="Raffle prizes"
            style={{"--wide":columns, "--wide-rows":Math.ceil(count/columns),
                    "--phone":phoneColumns, "--phone-rows":Math.ceil(count/phoneColumns)}}>
            {active.map(({row,index},i)=>{
              const id=String(row[1])
              const soldOut=ethers.BigNumber.from(row[3]).gte(row[4])
              return <div key={index+":"+row[0]+":"+id} className={styles.card}>
                <div className={styles.tile}>
                  <Art address={row[0]} tokenId={id} id={id} alt="" name={"Prize #"+id} className={styles.preview}/>
                  <button type="button" aria-pressed={selected===i}
                    aria-label={"Raffle "+(i+1)+" · NFT #"+id+(soldOut?" · Sold out":"")}
                    onClick={()=>select(i)}>
                    <span>{soldOut?"Sold out":"#"+id}</span>
                  </button>
                </div>
                <TicketStats data={row}/>
              </div>
            })}
          </div>
        </> : <h2>{count ? "Active raffle" : "Raffles"}</h2>}
        {active === null && <p>Loading raffles…</p>}
        {active === undefined && <p>Could not load raffles. {reload}</p>}
        {active?.length === 0 && <p>No active raffles yet</p>}
        {current && <RaffleFetcher showImage={count===1} key={current.index+":"+current.row[0]+":"+current.row[1]} data={current.row} number={current.index}/>}
      </section>
      <section className={styles.history}>
        <h2>Previous winners</h2>
        {winners === null && <p>Loading winners…</p>}
        {winners === undefined && <p>Could not load winners. {reload}</p>}
        {winners?.length === 0 && <p>No previous winners yet</p>}
        <div className={styles.results}>
          {winners?.map((data,i)=><PastWinners key={i+":"+data[0]+":"+data[1]} data={data}/>)}
        </div>
      </section>
    </div>
  </section>
}
