"use client"

import Image from 'next/image'
import { usePathname } from 'next/navigation'
import buildDown from "@/assets/images/build_down.png"
import buildUp from "@/assets/images/build_up.png"
import { contractAdds } from '@/utils/contractAdds'
import pearlTokenabi from '@/utils/newAbis/pearlTokenabi'
import {ethers} from "ethers";
//Wagmi
import { useAccount } from 'wagmi'


import mintBtnUp from '../assets/images/mint_up.png'
import mintBtnDown from '../assets/images/mint_down.png'

import stakeBtnUp from '../assets/images/stake_up.png'
import stakeBtnDown from '../assets/images/stake_down.png'

import raffleBtnUp from '../assets/images/raffle_up.png'
import raffleBtnDown from '../assets/images/raffle_down.png'

import { polygonReads } from "../utils/polygonReads"
//Button Layout
import { useEffect, useState } from 'react'
import NavButton from './UI/Buttons/navButton'
import { SiOpensea } from 'react-icons/si'
import { FaBookOpen } from 'react-icons/fa'
import { WalletConnectButton } from "./UI/Buttons/walletConnectButton"

function AboutNavButton({ selected }) {
  return <a href="/pearls" aria-label="About Pearls" title="About Pearls" aria-current={selected ? "page" : undefined}
    className={`w-20 h-20 min-[890px]:w-12 min-[890px]:h-12 shrink-0 flex items-center justify-center rounded-[10px] text-black outline-none focus-visible:ring-2 focus-visible:ring-black bg-[#f5b6ce] shadow-[inset_0_-4px_0_#cc779e,2px_2px_0_#a89da3] active:translate-y-1 hover:bg-[#eca2bf] ${selected ? 'translate-y-0.5 bg-[#eca2bf]' : ''}`}>
    <FaBookOpen className="w-[52%] h-[52%]" aria-hidden="true" />
  </a>
}

export default function Navbar() {

    const params = usePathname();

    const [openNav, setOpenNav] = useState(false);

    const [balance, setBalance] = useState(null)
    const { address, isConnected } = useAccount()

    useEffect(() => setOpenNav(false), [params])
    useEffect(() => {
        if (!address || !isConnected) return
        let cancelled = false
        const token = new ethers.Contract(contractAdds.pearlToken, pearlTokenabi, polygonReads())
        const update = () => {
            if (document.hidden) return
            token.balanceOf(address).then(value => {
                const amount = Number(ethers.utils.formatEther(value)).toLocaleString("en-US", { maximumFractionDigits: 2 })
                if (!cancelled) setBalance({ address, amount })
            }).catch(() => { if (!cancelled) setBalance({ address, amount: "Unavailable" }) })
        }
        update()
        document.addEventListener("visibilitychange", update)
        return () => {
            cancelled = true
            document.removeEventListener("visibilitychange", update)
        }
    }, [address, isConnected])

    return (<>
        {openNav && <nav aria-label='Site menu' onClick={() => setOpenNav(false)} className='fixed inset-0 z-50 bg-[#FFD6DD] flex flex-wrap gap-6 items-center justify-center overflow-y-auto pt-20'>
            <NavButton upImage={mintBtnUp} downImage={mintBtnDown} selected={params == "/" ? true : false} link={"/"} />
            <NavButton upImage={stakeBtnUp} downImage={stakeBtnDown} selected={params == "/stake" ? true : false} link={"/stake"} />
            <NavButton upImage={raffleBtnUp} downImage={raffleBtnDown} selected={params == "/raffle" ? true : false} link={"/raffle"} />
            <AboutNavButton selected={params === "/pearls"} />
            <a href="/build-a-pearl" aria-current={params === "/build-a-pearl" ? "page" : undefined} aria-label="Build a Pearl" className="group w-20 min-[890px]:w-12">
                <Image src={buildUp} alt="" className="group-hover:hidden" />
                <Image src={buildDown} alt="" className="hidden group-hover:block" />
            </a>
        </nav>}

        <div suppressHydrationWarning={true} className="pearl-header w-full flex items-center justify-between px-10 max-lg:px-2 fixed z-50 top-0 left-0 py-4">


            <button type="button" aria-expanded={openNav} aria-label={openNav ? "Close menu" : "Open menu"}
                onClick={() => setOpenNav(value => !value)}
                className="min-[890px]:hidden shrink-0 w-11 h-11 bg-pearl-red border-2 border-black text-white rounded-lg text-2xl">
                {openNav ? "├ù" : "Γÿ░"}
            </button>
            <div className="w-fit max-[890px]:hidden flex flex-row items-center justify-center gap-5 max-[1060px]:gap-2 max-lg:gap-1">
                <NavButton upImage={mintBtnUp} downImage={mintBtnDown} selected={params == "/" ? true : false} link={"/"} />
                <NavButton upImage={stakeBtnUp} downImage={stakeBtnDown} selected={params == "/stake" ? true : false} link={"/stake"} />
                <NavButton upImage={raffleBtnUp} downImage={raffleBtnDown} selected={params == "/raffle" ? true : false} link={"/raffle"} />
            <AboutNavButton selected={params === "/pearls"} />
            <a href="/build-a-pearl" aria-current={params === "/build-a-pearl" ? "page" : undefined} aria-label="Build a Pearl" className="group w-20 min-[890px]:w-12">
                <Image src={buildUp} alt="" className="group-hover:hidden" />
                <Image src={buildDown} alt="" className="hidden group-hover:block" />
            </a>
            </div>
            
            <div suppressHydrationWarning={true} className='pearl-wallet flex flex-row gap-2'>
              <a href="https://opensea.io/collection/pearlsnfts" target="_blank" rel="noopener noreferrer"
                aria-label="Pearls on OpenSea" title="View Pearls on OpenSea"
                className="flex shrink-0 w-9 h-11 items-center justify-center rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-black hover:opacity-80 min-[890px]:w-11">
                <SiOpensea aria-hidden="true" className="text-[#2081e2] bg-white rounded-full text-[28px] min-[890px]:text-[32px]" />
              </a>
              <WalletConnectButton />
              {isConnected && <div className="bg-pearl-red px-4 py-2.5 rounded-lg border-2 border-black text-white">
                {balance?.address === address ? balance.amount : "..."} $PEARLS
              </div>}
            </div>
        </div>
    </>
    )
}

