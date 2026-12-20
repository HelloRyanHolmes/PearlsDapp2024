"use client"
import dynamic from "next/dynamic"
import { useEffect, useState } from "react"
import { useAccount } from "wagmi"
import WalletPrompt from "./WalletPrompt"
import Background from "./Background"

const Listings = dynamic(() => import("./Minimart/minimartAggregator"))

export default function Minimart() {
  const { address, isConnected } = useAccount()
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  const ready = mounted && isConnected && address
  return <div className="market min-h-screen bg-[#FFD6DD] text-center pb-12">
    {!ready && <Background />}
    <div className="relative pt-24">
      <img src="/fast/v1/ui/minimart.webp" alt="MiniMart" className="w-[90%] md:w-1/2 mx-auto mb-5" />
      {!ready && <WalletPrompt title="MiniMart">Connect your wallet to browse NFT listings.</WalletPrompt>}
      {ready && <Listings key={address} />}
    </div>
  </div>
}
