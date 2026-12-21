"use client"
import dynamic from "next/dynamic"
import { useEffect, useState } from "react"
import { useAccount, useNetwork } from "wagmi"
import { ethers } from "ethers"
import { polygonReads } from "../utils/polygonReads"
import { contractAdds } from "../utils/contractAdds"

const Manager = dynamic(() => import("./ListingManager"))

export default function OwnerTools({market = false}) {
  const {address} = useAccount()
  const {chain} = useNetwork()
  const target = market ? contractAdds.minimart : contractAdds.raffle
  const [owner, setOwner] = useState("")
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    if (!address) return
    let cancelled = false
    const app = new ethers.Contract(target, ["function owner() view returns(address)"], polygonReads())
    setOwner("")
    app.owner().then(value => { if (!cancelled) setOwner(value.toLowerCase()) })
      .catch(() => { if (!cancelled) setOwner("failed") })
    return () => { cancelled = true }
  }, [address, target, retry])
  if (!address) return null
  if (owner === "failed") return <button type="button" onClick={() => setRetry(n=>n+1)}>Retry wallet permissions</button>
  if (owner !== address.toLowerCase()) return null
  if (chain?.id !== 137) return <p>Switch to Polygon to manage listings.</p>
  return <Manager key={target+address} account={address} market={market} />
}
