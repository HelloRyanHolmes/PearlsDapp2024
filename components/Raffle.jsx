'use client'

import Image from "next/image";
import { useAccount } from 'wagmi'
import { useEffect, useState } from "react";
import dynamic from "next/dynamic"
import WalletPrompt from "./WalletPrompt"
import Background from "./Background"
const Listings = dynamic(() => import("./Raffle/Listings"))

export default function Raffle() {
  const { isConnected, address } = useAccount()
  const [isClient, setIsClient] = useState(false)

  useEffect(() => {
    setIsClient(true)
  }, [isConnected])

  return (
    <>
      {(!isClient || !isConnected) && <><Background /><div className="relative min-h-[100svh] grid place-items-center pt-24 pb-8"><WalletPrompt title="Pearls Raffle">Connect your wallet to see prizes and your tickets.</WalletPrompt></div></>}
      {isConnected && isClient && address && <Listings key={address} address={address} />}
    </>
  )
}
