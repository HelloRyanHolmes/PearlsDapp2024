import { useState } from "react"
import prizes from "../utils/localPrizes.json"

export default function NFTArt({ address, id, alt, className, openSeaHref }) {
  const [attempt, setAttempt] = useState(0)
  const key = address.toLowerCase() + "-" + id
  const urls = prizes.includes(key) ? ["/prizes/" + key + ".webp"] : []
  urls.push("/api/nft-art/" + address + "/" + id)
  if (!urls[attempt]) return <button type="button" className="text-black p-4" onClick={() => setAttempt(0)}>
    Retry image for {alt}
  </button>
  const image = <img key={attempt} alt={alt} className={className} src={urls[attempt]}
    loading="lazy" decoding="async" width="320" height="320" style={{ aspectRatio: "1" }}
    onError={() => setAttempt(value => value + 1)} />
  return openSeaHref ? <a href={openSeaHref} target="_blank" rel="noopener noreferrer"
    aria-label={`View ${alt} on OpenSea (opens in a new tab)`}
    className="block cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-black">{image}</a> : image
}
