"use client"
import {queueAnnouncement} from "../utils/announcementClient"
import { useAccount } from 'wagmi';
import Image from "next/image";
import Swal from 'sweetalert2';
import { useEffect, useState } from 'react';
import { contractAdds } from '@/utils/contractAdds';
import pearlabi from '@/utils/newAbis/stakingpearlabi';
import { useGlobalContext } from '@/context/MainContext';
import { ethers } from "ethers";
import stakingBanner from '../assets/images/stakingBanner.webp'

import WalletPrompt from "./WalletPrompt"
import Background from "./Background"
import NFTArt from "./NFTArt"
import { polygonReads } from "@/utils/polygonReads"
import { activeSigner } from "@/utils/activeSigner"

const Staking = () => {
  const { isConnected, address } = useAccount()
  const [isClient, setIsClient] = useState(false)
  const { loader, setLoader } = useGlobalContext();
  const [unstakedList, setUnstakedList] = useState(false);
  const [result, setResult] = useState(null)
  const [retry, setRetry] = useState(0)
  const current = result?.address === address ? result : null
  const displayNFT = current?.items || []

  useEffect(() => {
    setIsClient(true)
    if (!isConnected || !address) return
    let cancelled = false
    const contract = new ethers.Contract(contractAdds.stakingPearls, pearlabi, polygonReads())
    contract.fetchMyNfts({ from: address }).then(rows => {
      const items = rows.map(([id, reward, status]) => ({
        tokenId: String(id), reward: ethers.utils.formatEther(reward),
        stakeType: Number(status), name: "Pearls #" + id,
      }))
      if (!cancelled) setResult({ address, items })
    }).catch(() => {
      if (!cancelled) setResult({ address, error: true })
    })
    return () => { cancelled = true }
  }, [isConnected, address, retry])

  async function stakingSetup() {
    return new ethers.Contract(contractAdds.stakingPearls, pearlabi, await activeSigner(address))
  }

  async function claim(tokenId) {
    setLoader(true);
    try {
      const contract = await stakingSetup();
      const res = await contract?.claim(tokenId);
      const receipt = await res.wait();
      if(receipt.status===1)queueAnnouncement(receipt.transactionHash||res.hash);

      setLoader(false);
      Swal.fire({
        title: 'Pearls Claimed!',
        text: 'Pearls was claimed!',
        icon: 'success',
        imageAlt: "Pearls!",
        confirmButtonText: 'LFG!',
        confirmButtonColor: "#facc14",
        customClass: {
          container: "border-8 border-black",
          popup: "bg-white rounded-2xl border-8 border-black",
          image: "-mb-5",
          confirmButton: "w-40 text-black"
        }
      }).then((res)=>{window.location.reload()});
    }
    catch (err) {
      setLoader(false);
      console.log(err);
    }
  }

  async function claimAll() {
    setLoader(true);
    try {
      const contract = await stakingSetup();
      const tokenIds = []

      displayNFT.map((item) => {
        const tokenId = item.tokenId;
        tokenIds.push(tokenId);
      })

      const res = await contract?.claimAll(tokenIds);
      const receipt = await res.wait();
      if(receipt.status===1)queueAnnouncement(receipt.transactionHash||res.hash);

      setLoader(false);
      Swal.fire({
        title: 'Pearls Claimed!',
        text: 'Pearls was claimed!',
        icon: 'success',
        imageAlt: "Pearls!",
        confirmButtonText: 'LFG!',
        confirmButtonColor: "#facc14",
        customClass: {
          container: "border-8 border-black",
          popup: "bg-white rounded-2xl border-8 border-black",
          image: "-mb-5",
          confirmButton: "w-40 text-black"
        }
      }).then((res)=>{window.location.reload()});
    }
    catch (err) {
      setLoader(false);
      console.log(err);
    }
    setLoader(false);
  }

  async function softStake(tokenId) {
    setLoader(true);
    try {
      const contract = await stakingSetup();
      const res = await contract?.softStake(tokenId);
      const receipt = await res.wait();
      if(receipt.status===1)queueAnnouncement(receipt.transactionHash||res.hash);
      Swal.fire({
        title: 'Staked!',
        text: 'NFT was Staked!',
        icon: 'success',
        imageAlt: "Pearls!",
        confirmButtonText: 'LFG!',
        confirmButtonColor: "#facc14",
        customClass: {
          container: "border-8 border-black",
          popup: "bg-white rounded-2xl border-8 border-black",
          image: "-mb-5",
          confirmButton: "w-40 text-black"
        }
      }).then((res)=>{window.location.reload()});
    }
    catch (err) {
    setLoader(false);
      console.log(err);
    }
    setLoader(false);
  }

  async function softStakeAll() {
    setLoader(true);
    try {
      const contract = await stakingSetup();
      const tokenIds = []
      displayNFT.map((item) => {
        const tokenId = item.tokenId;
        tokenIds.push(tokenId);
      })
      const res = await contract?.softStakeAll(tokenIds);
      const receipt = await res.wait();
      if(receipt.status===1)queueAnnouncement(receipt.transactionHash||res.hash);
      Swal.fire({
        title: 'Staked!',
        text: 'NFTs were Staked',
        icon: 'success',
        imageAlt: "Taco!",
        confirmButtonText: 'LFG!',
        confirmButtonColor: "#facc14",
        customClass: {
          container: "border-8 border-black",
          popup: "bg-white rounded-2xl border-8 border-black",
          image: "-mb-5",
          confirmButton: "w-40 text-black"
        }
      }).then((res)=>{window.location.reload()});
    }
    catch (err) {
    setLoader(false);
      console.log(err);
    }
    setLoader(false);
  }
  
  return (
    <div className='min-h-screen w-full pb-12 bg-pearl-gray text-center'>

      {(!isConnected || !isClient) && <><Background /><div className="relative min-h-[100svh] grid place-items-center pt-24 pb-8"><WalletPrompt title="Pearls Staking">Connect your wallet to see your Pearls and rewards.</WalletPrompt></div></>}
      {isConnected && isClient && <div className="w-full pt-24">
            <div className="flex justify-center w-[90%] md:w-[60%] max-w-[1000px] mx-auto px-2">
              <Image className="block w-full h-auto rounded-lg mx-auto" src={stakingBanner} alt="staking banner" width={1000} height={1000} />
            </div>
            <h1 className="mt-5 mb-4 px-3">Stake your Pearls NFTs to get 10 $PEARLS daily!</h1>
            <div className="w-[94%] max-w-sm mx-auto flex flex-col items-center">
              <div className="rounded-t-lg border-2 border-black w-32 py-1 px-2 border-b-0 flex flex-col bg-pearl-red">
                <h2 className="text-sm text-white pb-1">You Own:</h2>
                <h3 className="bg-white rounded text-lg">{current?.items ? displayNFT.length : "..."} NFTs</h3>
              </div>
              <div className="flex justify-center items-center w-full bg-red-500/50 rounded-xl border-2 border-black">
              <button aria-pressed={unstakedList} onClick={()=>{setUnstakedList(true)}} className={` transition-all duration-300 ease-in-out transform w-1/2 min-h-11 hover:brightness-125 text-white p-2 rounded-md m-2 ${ unstakedList && " bg-pearl-red border-2 border-black " } `}>Not Staked</button>
              <button aria-pressed={!unstakedList} onClick={()=>{setUnstakedList(false)}} className={` transition-all duration-300 ease-in-out transform w-1/2 min-h-11 hover:brightness-125 text-white p-2 rounded-md m-2 ${ !unstakedList && " bg-pearl-red border-2 border-black " } `}>Staked</button>
              </div>
            </div>
            
            <div className="flex justify-center items-center mt-6 bg-white/10 rounded-xl w-fit mx-auto">
              {!current && <p>Loading Pearls...</p>}
              {current?.error && <button onClick={() => { setResult(null); setRetry(n => n + 1) }}>Could not load Pearls. Try again</button>}
              {current?.items && !displayNFT.some(item => item.stakeType === (unstakedList ? 0 : 1)) && <p>No Pearls in this tab.</p>}
              { unstakedList && displayNFT.some(item => item.stakeType === 0) && <button onClick={softStakeAll} className="bg-pearl-red border-2 border-black border-x-4 transition-all duration-300 ease-in-out hover:-translate-y-2 transform w-64 hover:brightness-125 text-white p-2 rounded-md m-2">Stake All</button>}
              { !unstakedList && displayNFT.some(item => item.stakeType === 1) && <button onClick={claimAll} className="bg-pearl-red border-2 border-black border-x-4 transition-all duration-300 ease-in-out hover:-translate-y-2 transform w-64 hover:brightness-125 text-white p-2 rounded-md m-2">Claim All</button>}
            </div>
            <div className="flex justify-center items-center">
              <div className="flex flex-wrap justify-center items-center">
                {displayNFT.map((item, index)=>{
                  if(unstakedList ? item.stakeType == "0" :  item.stakeType == "1" ) return (
                    <div key={item.tokenId} className="m-2 bg-gradient-to-br from-red-800 via-pearl-red to-red-900 border-2 p-2 border-black w-64 rounded-xl">
                      <div className="flex flex-col justify-center items-center">
                        <div className=' rounded-lg bg-white w-full overflow-hidden relative group hover:scale-110 hover:border-2 hover:border-white transition-all duration-300 ease-in-out hover:shadow-black hover:shadow-2xl hover:z-50'>
                          <h1 className="text-black absolute bg-white group-hover:hidden rounded-br-xl px-3 py-0.5 top-0 left-0">{item.name}</h1>
                          <NFTArt address={contractAdds.pearlNFT} id={item.tokenId} alt={item.name} className=' bg-white w-full h-full object-cover ' width={100} height={100} />
                        </div>
                        <div className='grid grid-cols-1 gap-3 w-full mt-2 bg-white/50 border-x-4 border-white px-2 rounded-full shadow-inner'>
                          
                          {
                            Number(item.reward)>0 ?
                            <h1 className={`text-black  `}>Reward: {Number(item.reward).toFixed(1)}</h1>:
                            <h1 className={`text-black  `}>Stake to get rewards</h1>
                          }
                          {/* <h1 className="text-black">Stake Type: {item.stakeType}</h1> */}
                        </div>
                        <div className='grid grid-cols-1 gap-2 w-full mt-2'>
                          {item.stakeType == "1" && <button onClick={()=>{claim(item.tokenId)}} className=" bg-white border-black border-2 hover:bg-pearl-red hover:border-white hover:text-white cursor-pointer w-full text-black p-2 rounded-md">Claim</button>}
                          {item.stakeType == "0" && <button onClick={()=>{softStake(item.tokenId)}} className="bg-black/50 hover:bg-black/80 cursor-pointer w-full text-white p-2 rounded-md">Stake</button>}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        }

        

    </div>
  )
}

export default Staking