import {queueAnnouncement} from "../../utils/announcementClient"
import Art from "../NFTArt"
import useCollectionName from "../useCollectionName"
import styles from "../../components/RaffleBoard.module.css"
import {openSea} from "../../utils/listingActions.mjs"
import {activeSigner} from "../../utils/activeSigner"
import {contractAdds} from "../../utils/contractAdds"
import raffleabi from "../../utils/newAbis/raffleabi"
import erc20abi from "../../utils/newAbis/erc20abi"
import {useState} from "react"
import {useAccount} from "wagmi"
import {ethers} from "ethers"
import QuantityDialog from "../UI/QuantityDialog"
import {validatePurchase} from "../../utils/raffleTickets.mjs"

const amountText=value=>ethers.utils.formatEther(value).replace(/\.0$/,"")
const money=value=>amountText(value)+" $PEARLS"

export function TicketStats({data}) {
  const participants=String(data[2])
  const sold=String(data[3]), total=String(data[4]), owned=String(data[5])
  return <div className={styles.stats}>
    <strong>{amountText(data[7])}<em className={styles.currency}> $PEARLS</em><span> / ticket</span></strong>
    <div className={styles.totals}>
      <span>{sold}<span className={styles.limit}> / {total}</span> sold</span>
      <span className={styles.people} title={participants+" participants"}>
        <svg aria-hidden="true" viewBox="0 0 24 18" width="16" height="12" fill="currentColor">
          <circle cx="8" cy="5" r="4"/><circle cx="18" cy="6" r="3"/>
          <path d="M0 18a8 8 0 0 1 16 0H0Zm18 0a10 10 0 0 0-2.6-6.7A6 6 0 0 1 24 17v1Z"/>
        </svg>
        <b>{participants}</b> <span>{participants==="1"?"participant":"participants"}</span>
      </span>
    </div>
    <p className={styles.owned}>
      <span>Your tickets</span><span>Yours</span> <b>{owned}</b>
    </p>
  </div>
}

export default function RaffleFetcher({data,number,showImage}) {
  const {address}=useAccount()
  const [amount,setAmount]=useState(1)
  const [loading,setLoading]=useState(false)
  const [notice,setNotice]=useState("")
  const [ticketModal,setTicketModal]=useState(false)
  const [collection,token,participants,sold,total,held,limit,price]=data
  const id=String(token)
  const label=useCollectionName(collection)||"Prize"
  const name=label+" #"+id
  const cost=ethers.BigNumber.from(price).mul(amount)
  const remaining=ethers.BigNumber.from(total).sub(sold)
  const room=ethers.BigNumber.from(limit).sub(held)
  const maximum=remaining.lt(room)?remaining:room

  async function buy(){
    if(loading)return
    setLoading(true)
    setNotice("")
    try {
      const signer=await activeSigner(address)
      const currency=new ethers.Contract(contractAdds.pearlToken,erc20abi,signer)
      const raffle=new ethers.Contract(contractAdds.raffle,raffleabi,signer)
      const check=async()=>validatePurchase(data,(await raffle.fetchActiveRaffles())[number],amount)
      await check()
      if((await currency.allowance(address,contractAdds.raffle)).lt(cost)){
        await activeSigner(address)
        const approval=await currency.approve(contractAdds.raffle,cost)
        await approval.wait()
      }
      await check()
      const ready=raffle.connect(await activeSigner(address))
      await ready.callStatic.enterPearlRaffle(number,amount)
      const tx=await ready.enterPearlRaffle(number,amount)
      const receipt=await tx.wait()
      if(receipt.status===1)queueAnnouncement(receipt.transactionHash||tx.hash)
      window.location.reload()
    } catch(error){
      setNotice(error.code==="RAFFLE_CHANGED"?error.message:"Check your wallet, balance and Polygon connection, then refresh.")
    } finally {setLoading(false)}
  }

  const openTickets=()=>{setNotice("");setTicketModal(true)}
  return <div className={showImage?styles.prize:styles.selection} aria-live="polite">
    {showImage && <div className={styles.single}>
      <div className={styles.picture}>
        <Art address={collection} id={id} tokenId={id} name={name} alt={name} className={styles.art}/>
        <button type="button" disabled={loading || maximum.lte(0)} aria-label={"Choose tickets for "+name} onClick={openTickets}/>
      </div>
      <TicketStats data={data}/>
    </div>}
    <div className={styles.info}>
      <a className={styles.name} href={openSea(collection,id)} target="_blank" rel="noopener noreferrer" title={name}><span>{label}</span> <b>#{id} ↗</b></a>
      <dl>
        <div><dt>Participants</dt><dd>{String(participants)}</dd></div>
        <div><dt>Your tickets</dt><dd>{String(held)} / {String(limit)}</dd></div>
      </dl>
      <button className={styles.buy} disabled={loading || maximum.lte(0)} onClick={openTickets}>
        {remaining.lte(0)?"Sold out":room.lte(0)?"Wallet limit reached":"Buy tickets"}
      </button>
    </div>
    {ticketModal && <QuantityDialog close={()=>{if(!loading)setTicketModal(false)}}>
      <div className={styles.order}>
        <h2>{name}</h2>
        <TicketStats data={data}/>
        <div>
          <button aria-label="Decrease quantity" disabled={loading || amount<=1} onClick={()=>setAmount(amount-1)}>−</button>
          <strong>{amount}</strong>
          <button aria-label="Increase quantity" disabled={loading || maximum.lte(amount)} onClick={()=>setAmount(amount+1)}>+</button>
        </div>
        <p>Total {money(cost)}</p>
        {notice && <p role="alert">{notice}</p>}
        <button className={styles.buy} disabled={loading} onClick={buy}>{loading?"Waiting for wallet…":"Buy"}</button>
      </div>
    </QuantityDialog>}
  </div>
}
