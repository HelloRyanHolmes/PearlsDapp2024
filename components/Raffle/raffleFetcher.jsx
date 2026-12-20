import NFTArt from "../NFTArt"
import QuantityDialog from "../UI/QuantityDialog"
import { polygonReads } from "@/utils/polygonReads"
import { activeSigner } from "@/utils/activeSigner"
import useCollectionName from "../useCollectionName"
import { contractAdds } from "../../utils/contractAdds"
import raffleabi from "../../utils/newAbis/raffleabi"
import erc20abi from "../../utils/newAbis/erc20abi"
import { useState, useEffect } from "react"
import Image from "next/image"
import {useAccount} from "wagmi"

import {ethers} from "ethers"
import { InfinitySpin } from "react-loader-spinner"

export default function RaffleFetcher({number, data}){

    const [amount, setAmount] = useState(1)
    const [loading, setLoading] = useState(false)
    const [notice, setNotice] = useState("")
    const [ticketModal, setTicketModal] = useState(false)
    const { address } = useAccount()
    const arrowright = "/art/projectImages/arrowright.png"
    const [collection, tokenId, participants, sold, maxTickets, owned, walletMax, price, link] = data
    const id = String(tokenId)
    const entrants = String(participants), ticketsSold = String(sold), limit = String(maxTickets)
    const holding = String(owned), limitPerWallet = String(walletMax)
    const name = (useCollectionName(collection) || "NFT") + " #" + id

    function changeAmount(delta) {
        setAmount(value => Math.max(1, value + delta))
    }

    async function approve() {
        setLoading(true)
        setNotice("")
        try {
            const token = new ethers.Contract(contractAdds.pearlToken, erc20abi, await activeSigner(address))
            const allowance = await token.allowance(address, contractAdds.raffle)
            const cost = ethers.BigNumber.from(price).mul(amount)
            if (allowance.lt(cost)) {
                const approval = await token.approve(contractAdds.raffle, cost)
                await approval.wait()
            }
            const raffle = new ethers.Contract(contractAdds.raffle, raffleabi, await activeSigner(address))
            const txn = await raffle.enterPearlRaffle(number, amount)
            await txn.wait()
            window.location.reload()
        } catch {
            setNotice("Check your wallet and Polygon connection, then try again.")
        } finally {
            setLoading(false)
        }
    }

    return (
        <div className="flex justify-center min-w-0">
            <div className="bg-gradient-to-br from-red-800 via-pearl-red to-red-900 border-2 p-2 border-black w-full max-w-xs rounded-xl">
                <div className=' rounded-lg bg-white w-full overflow-hidden relative group hover:scale-110 hover:border-2 hover:border-white transition-all duration-300 ease-in-out hover:shadow-black hover:shadow-2xl hover:z-50'>
                    <h1 className="text-black absolute bg-white group-hover:hidden rounded-br-xl px-3 py-0.5 top-0 left-0">{name}</h1>
                    <NFTArt address={collection} id={id} alt={name} className=' bg-white w-full h-full object-cover ' width={100} height={100} />
                </div>
                {/^https:\/\//i.test(link) && <a href={link} rel="noopener noreferrer" target="_blank" className="inline-block underline text-white py-3">Check Item</a>}
                <div className="grid grid-cols-2 gap-2 mt-2">
                    <div className="bg-red-900 border-2 border-black text-black rounded-xl p-0.5 text-xs w-full flex flex-col items-center justify-center">
                        <h3 className="text-white mb-1">Participants:</h3>
                        <div className="text-base bg-white rounded-lg w-full">{entrants}</div>
                    </div>
                    <div className="bg-red-900 border-2 border-black text-black rounded-xl p-0.5 text-xs w-full flex flex-col items-center justify-center">
                        <h3 className="text-white mb-1">Tickets Sold:</h3>
                        <div className="text-base bg-white rounded-lg w-full">{ticketsSold}/{limit}</div>
                    </div>
                    <h2 className="bg-black/20 col-span-2 text-sm text-white border-2 border-x-4 border-black rounded-xl py-1 leading-none w-full mx-auto">Your Tickets: {holding}/{limitPerWallet}</h2>
                </div>
                <h2 className="text-black bg-gradient-to-br from-red-200 via-white/60 to-red-200 w-fit rounded-t-none rounded-xl py-1 px-4 mx-auto text-[1rem] border-x-2 border-black border-b-2">Price: {ethers.utils.formatEther(String(price))} $PEARLS</h2>

                <button disabled={loading} onClick={()=>{
                    setTicketModal(true);
                }} className="bg-black/50 hover:bg-black/80 cursor-pointer w-full text-white p-4 rounded-lg mt-2">Buy Tickets</button>


            </div>
            {ticketModal && <QuantityDialog close={() => setTicketModal(false)}>
                <div className="flex flex-col items-center p-4 pt-12">
                    <p>{name}</p>
                        <div className="grid grid-flow-col grid-cols-3 items-center gap-5">
                            <button aria-label="Decrease quantity" disabled={amount <= 1} onClick={()=>{changeAmount(-1)}} className="p-3">
                                <Image width={1920} height={1080} src={arrowright} alt="" className="w-[3rem] rotate-180"/>
                            </button>
                            <div className="text-[2.5rem] text-center text-black">{amount}</div>
                            <button aria-label="Increase quantity" onClick={()=>{changeAmount(1)}} className="p-3">
                                <Image width={1920} height={1080} src={arrowright} alt="" className="w-[3rem]"/>
                            </button>
                        </div>

                        {notice && <p role="alert">{notice}</p>}
                        {!loading ? <button onClick={approve} className={` group py-4 px-8 text-white rounded-xl border-2 border-black text-3xl bg-blue-400`}>
                        Buy
                        </button>:

                        <InfinitySpin
                        visible={true}
                        height="100"
                        width="100"
                        color="#a855f7"
                        secondaryColor="#fff"
                        radius="12.5"
                        wrapperStyle={{}}
                        wrapperClass=""
                        />
                        }

                    </div>
                </QuantityDialog>}
        </div>
    )
}