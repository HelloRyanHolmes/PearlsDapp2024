"use client"

import Image from 'next/image'
import Link from 'next/link'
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
import { useEffect, useRef, useState } from 'react'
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

function MobileNavLink({ href, label, description, image, current, onNavigate }) {
  return <Link href={href} prefetch={false} aria-current={current ? "page" : undefined}
    onClick={onNavigate} className="pearl-mobile-nav-link">
    <span className="pearl-mobile-nav-symbol" aria-hidden="true">
      {image ? <Image src={image} alt="" width={42} height={42} /> : <FaBookOpen />}
    </span>
    <span className="pearl-mobile-nav-copy"><strong>{label}</strong><small>{description}</small></span>
    <svg aria-hidden="true" className="pearl-mobile-nav-chevron" viewBox="0 0 16 16" fill="none"><path d="m6 3 5 5-5 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
  </Link>
}

function MobileMenu({ open, current, onNavigate }) {
  return <nav id="pearl-mobile-menu" aria-label="Site menu" hidden={!open} className="pearl-mobile-nav min-[890px]:hidden">
    <div className="pearl-mobile-nav-heading">Oyster Bar</div>
    <p className="pearl-mobile-nav-group">DApps</p>
    <MobileNavLink href="/" label="Mint" description="Mint a Pearl" image={current === "/" ? mintBtnDown : mintBtnUp} current={current === "/"} onNavigate={onNavigate} />
    <MobileNavLink href="/stake" label="Staking" description="Earn PEARLS" image={current === "/stake" ? stakeBtnDown : stakeBtnUp} current={current === "/stake"} onNavigate={onNavigate} />
    <MobileNavLink href="/raffle" label="Raffles" description="Enter NFT raffles" image={current === "/raffle" ? raffleBtnDown : raffleBtnUp} current={current === "/raffle"} onNavigate={onNavigate} />
    <p className="pearl-mobile-nav-group">Explore</p>
    <MobileNavLink href="/pearls" label="About Pearls" description="Discover the collection" current={current === "/pearls"} onNavigate={onNavigate} />
    <MobileNavLink href="/build-a-pearl" label="Build a Pearl" description="Create art and overlays" image={current === "/build-a-pearl" ? buildDown : buildUp} current={current === "/build-a-pearl"} onNavigate={onNavigate} />
  </nav>
}

export default function Navbar() {

    const params = usePathname();

    const [openNav, setOpenNav] = useState(false);
    const menuToggle = useRef(null)

    const [balance, setBalance] = useState(null)
    const { address, isConnected } = useAccount()

    useEffect(() => setOpenNav(false), [params])
    useEffect(() => {
        const desktop = window.matchMedia("(min-width: 890px)")
        const hideDesktopMenu = () => { if (desktop.matches) setOpenNav(false) }
        desktop.addEventListener("change", hideDesktopMenu)
        return () => desktop.removeEventListener("change", hideDesktopMenu)
    }, [])
    useEffect(() => {
        if (!openNav) return
        const escape = event => {
            if (event.key === "Escape") {
                setOpenNav(false)
                menuToggle.current?.focus()
            }
        }
        document.addEventListener("keydown", escape)
        return () => document.removeEventListener("keydown", escape)
    }, [openNav])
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
        {openNav && <div aria-hidden="true" onClick={() => {setOpenNav(false); menuToggle.current?.focus()}} className="pearl-mobile-nav-backdrop min-[890px]:hidden" />}

        <div suppressHydrationWarning={true} className="pearl-header w-full flex items-center justify-between px-10 max-lg:px-2 fixed z-50 top-0 left-0 py-4">


            <button ref={menuToggle} type="button" aria-controls="pearl-mobile-menu" aria-expanded={openNav} aria-label={openNav ? "Close menu" : "Open menu"}
                onClick={() => setOpenNav(value => !value)} className="pearl-mobile-menu-toggle min-[890px]:hidden">
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                  {openNav ? <path d="M5 5l14 14M19 5 5 19" /> : <path d="M3 5h18M3 12h18M3 19h18" />}
                </svg>
                <span>{openNav ? "Close" : "Menu"}</span>
            </button>
            <MobileMenu open={openNav} current={params} onNavigate={() => setOpenNav(false)} />
            <div className="w-fit hidden min-[890px]:flex flex-row items-center justify-center gap-5 max-[1060px]:gap-2 max-lg:gap-1">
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
