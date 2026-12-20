'use client'

import Image from "next/image";
import PearlMint from "./Mint/PearlMint";

import { useAccount } from 'wagmi'
import { useEffect, useState } from "react";

import Background from "./Background"

export default function Minting() {
  const { isConnected, address } = useAccount()
  const [isClient, setIsClient] = useState(false)

  useEffect(() => {
    setIsClient(true)
  }, [isConnected])


  return (
    <>
      <Background connected={isClient && isConnected} />
      <div className="min-h-[100svh] relative">
        <PearlMint key={address} />
      </div>
    </>
  )
}
