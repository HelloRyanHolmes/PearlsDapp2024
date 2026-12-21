import OwnerTools from "../OwnerTools"
import { useEffect, useState } from "react"
import Image from "next/image"
import { ethers } from "ethers"
import { polygonReads } from "@/utils/polygonReads"
import { contractAdds } from "@/utils/contractAdds"
import abi from "@/utils/newAbis/raffleabi"
import banner from "@/assets/images/raffle_banner.webp"
import token from "@/assets/images/pearl_token.png"
import RaffleFetcher from "./raffleFetcher"
import PastWinners from "./pastwinners"

export default function Listings({ address }) {
  const [active, setActive] = useState(null)
  const [winners, setWinners] = useState(null)
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    let cancelled = false
    setActive(null)
    setWinners(null)
    const contract = new ethers.Contract(contractAdds.raffle, abi, polygonReads())
    contract.fetchActiveRaffles({ from: address }).then(items => {
      if (!cancelled) setActive(items)
    }).catch(() => { if (!cancelled) setActive(undefined) })
    contract.fetchEndedRaffles({ from: address }).then(items => {
      if (!cancelled) setWinners(items.filter(row => row[0] !== ethers.constants.AddressZero).slice(0, 7))
    }).catch(() => { if (!cancelled) setWinners(undefined) })
    return () => { cancelled = true }
  }, [address, retry])
  return <div className="pearl-raffle min-h-screen bg-[#d1ffc3] text-black text-center pt-24 pb-16 px-3">
    <Image priority src={banner} alt="Pearls raffle" className="mx-auto w-full md:w-3/5" />
    <OwnerTools key={address} />
    <h1 className="text-2xl md:text-4xl my-6">Purchase Tickets Using <Image alt="" className="inline-block w-10" src={token} /> $PEARLS!</h1>
    {(active === undefined || winners === undefined) && <button onClick={() => setRetry(n => n + 1)}>Could not load all raffles. Try again</button>}
    <div className="flex flex-wrap gap-4 justify-center">
      {active === null && <p>Loading raffles...</p>}
      {active?.length === 0 && <p>No active raffles</p>}
      {active?.map((data, number) => <RaffleFetcher key={number + ":" + data[0] + ":" + data[1]} data={data} number={number} />)}
    </div>
    <h2 className="text-3xl md:text-5xl my-8">PREVIOUS WINNERS:</h2>
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 max-w-7xl mx-auto">
      {winners === null && <p>Loading previous winners...</p>}
      {winners?.length === 0 && <p>No previous winners</p>}
      {winners?.map((data, i) => <PastWinners key={i + ":" + data[0] + ":" + data[1]} data={data} />)}
    </div>
  </div>
}
