import Art from "../NFTArt"
import useCollectionName from "../useCollectionName"
import styles from "../../components/RaffleBoard.module.css"
import {openSea} from "../../utils/listingActions.mjs"

export default function PastWinners({data}) {
  const [collection,token,winner]=data
  const id=String(token)
  const label=useCollectionName(collection)||"Prize"
  const name=label+" #"+id
  return <article className={styles.result}>
    <a href={openSea(collection,id)} aria-label={name} target="_blank" rel="noopener noreferrer">
      <Art address={collection} tokenId={id} id={id} alt={name} name={name} className={styles.thumb}/>
    </a>
    <div>
      <p title={name}><span>{label}</span> <b>#{id}</b></p>
      <a href={"https://polygonscan.com/address/"+winner} title={winner} target="_blank" rel="noopener noreferrer">{winner.slice(0,5)}…{winner.slice(-4)}</a>
    </div>
  </article>
}
