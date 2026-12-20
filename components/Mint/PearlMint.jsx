"use client"

import { ethers } from "ethers"
import Image from 'next/image'
import { polygonReads } from "@/utils/polygonReads"
import { useEffect, useState } from "react"
import Swal from 'sweetalert2'
import { contractAdds } from "../../utils/contractAdds"
import abi from "../../utils/newAbis/mintabi"

import { useGlobalContext } from "../../context/MainContext"

import MintArtwork from "../UI/Buttons/Minting/MintArtwork"
import QuantityDialog from "../UI/QuantityDialog"
import { activeSigner } from "@/utils/activeSigner"
import oops from "../../assets/images/OOPS.webp"
const error = oops.src
const arrowright = "/art/projectImages/arrowright.png"

import { useAccount } from 'wagmi'

export async function pearlMintSetup(address) {

    const add = contractAdds.pearlNFT;

    try {
        const signer = await activeSigner(address)
        const contract = new ethers.Contract(add, abi, signer);

        return contract;
    }
    catch (err) {
        console.log("Error", err)
        Swal.fire({
            title: 'Error!',
            text: 'Couldn\'t Get Contract',
            // imageUrl: error,
            // imageWidth: 200,
            // imageHeight: 200,
            imageAlt: "Pearls OOPS!",
            confirmButtonText: 'Bruh 😭',
            confirmButtonColor: "#facc14",
            customClass: {
                container: "border-8 border-black",
                popup: "bg-white rounded-2xl border-8 border-black",
                image: "-mb-5",
                confirmButton: "w-40 text-black"
            }
        })
    }

}

export default function PearlMint() {

    const [amount, setAmount] = useState(1);
    const [amountBoxShow, setAmountBoxShow] = useState(false);
    const { isConnected, address } = useAccount()

    const { setLoader } = useGlobalContext();


    const [supply, setSupply] = useState("...")
    useEffect(() => {
        let cancelled = false
        const contract = new ethers.Contract(contractAdds.pearlNFT, abi, polygonReads())
        contract.totalSupply().then(value => {
            if (!cancelled) setSupply(String(value))
        }).catch(() => { if (!cancelled) setSupply("Unavailable") })
        return () => { cancelled = true }
    }, [])

    async function mint() {
        setLoader(true)
        if (isConnected) {
          const contract = await pearlMintSetup(address);
          if (!contract) { setLoader(false); return }

          await contract.mint(amount, {value: ethers.utils.parseEther(String(15 * amount)) }).then(
            (res) => {
                console.log(res);
                Swal.fire({
                    title: 'Success!',
                    text: 'Pearls Minted',
                    icon: 'success',
                    confirmButtonText: 'LFG '
                })
            }).catch(
                (err) => {
                    console.log(err)
                    Swal.fire({
                        title: 'Error!',
                        text: 'Couldn\'t Mint Pearls NFTs',
                        // imageUrl: error,
                        // imageWidth: 200,
                        // imageHeight: 200,
                        imageAlt: "Pearls OOPS!",
                        confirmButtonText: 'Bruh 😭',
                        confirmButtonColor: "#facc14",
                        customClass: {
                            container: "border-8 border-black",
                            popup: "bg-white rounded-2xl border-8 border-black",
                            image: "-mb-5",
                            confirmButton: "w-40 text-black"
                        }
                    })
                });

        }
        else {
            console.log("Not Connected")
        }
        setLoader(false)
    }

    async function changeAmount(val){
        if(amount>=1)
        setAmount(amount+val);
        if(amount == 0 && val == 1)
        setAmount(1);
    }

    return (
        <>
            {isConnected && <button aria-label="Choose mint quantity" onClick={() => setAmountBoxShow(true)}
                className="absolute inset-0 flex items-center justify-center pt-20 group">
                <span className="md:hidden"><MintArtwork /></span>
            </button>}
            <p className="pointer-events-none absolute top-28 left-1/2 -translate-x-1/2 whitespace-nowrap bg-pearl-red text-white px-4 py-2 rounded-xl border-2 border-red-400 text-xl">Minted: {supply}/4321</p>
            {amountBoxShow && <QuantityDialog close={() => setAmountBoxShow(false)}>
                <div className="bg-pearl-red flex flex-col items-center p-4 pt-12">
                    <p>Mint Pearls</p>
                        <div className="grid grid-flow-col grid-cols-3 items-center gap-5">
                            <button aria-label="Decrease quantity" disabled={amount <= 1} onClick={()=>{changeAmount(-1)}} className="p-3">
                                <Image width={1920} height={1080} src={arrowright} alt="" className="w-[3rem] rotate-180"/>
                            </button>
                            <div className="text-[2.5rem] text-center text-black">{amount}</div>
                            <button aria-label="Increase quantity" onClick={()=>{changeAmount(1)}} className="p-3">
                                <Image width={1920} height={1080} src={arrowright} alt="" className="w-[3rem]"/>
                            </button>
                        </div>
                    <button onClick={() => { setAmountBoxShow(false); mint() }} className="mt-5 group">
                        <MintArtwork />
                    </button>
                </div>
            </QuantityDialog>}
        </>
    )
}
