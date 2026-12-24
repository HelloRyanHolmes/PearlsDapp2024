"use client"
import {queueAnnouncement} from "../utils/announcementClient"
import { useAccount } from 'wagmi';
import { getAccount } from '@wagmi/core';
import Image from "next/image";
import Swal from 'sweetalert2';
import { useEffect, useRef, useState } from 'react';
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
import { stakingRows, stakingRewardLabel } from "@/utils/stakingRewards.mjs"
import { openSea } from "@/utils/listingActions.mjs"
import { claimableTokenIds, claimErrorMessage, runClaimBatches, MAX_CLAIM_BATCH } from "@/utils/claimBatches.mjs"
import { beginStakingAction, rememberStakingPending, forgetStakingPending, reconcileStakingPending, settleStakingTransaction } from "@/utils/stakingSession.mjs"

const Staking = () => {
  const { isConnected, address, connector } = useAccount()
  const [isClient, setIsClient] = useState(false)
  const { loader, setLoader } = useGlobalContext();
  const [unstakedList, setUnstakedList] = useState(false);
  const [result, setResult] = useState(null)
  const [retry, setRetry] = useState(0)
  const [claimBusy, setClaimBusy] = useState(false)
  const [claimProgress, setClaimProgress] = useState(null)
  const requestRevision = useRef(0)
  const mounted = useRef(false)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  function isWalletCurrent(walletAddress) {
    const selected=getAccount()
    return mounted.current && Boolean(walletAddress) && selected.isConnected &&
      selected.address?.toLowerCase()===walletAddress.toLowerCase() &&
      selected.connector===connector
  }
  function showProgress(walletAddress,message,hash) {
    if(isWalletCurrent(walletAddress))setClaimProgress({address:walletAddress,message,hash})
  }
  function refreshRewards() {
    if(!isWalletCurrent(address))return
    requestRevision.current++
    setResult(null)
    setRetry(n=>n+1)
  }
  useEffect(()=>{
    const refresh=event=>{
      if(event.detail?.address?.toLowerCase()===address?.toLowerCase())refreshRewards()
    }
    window.addEventListener('pearls-staking-refresh',refresh)
    return ()=>window.removeEventListener('pearls-staking-refresh',refresh)
  },[address,connector])

  const current = result?.address === address ? result : null
  const displayNFT = current?.items || []

  useEffect(() => {
    setIsClient(true)
    if (!isConnected || !address) return
    let cancelled = false
    const revision=requestRevision.current
    const contract = new ethers.Contract(contractAdds.stakingPearls, pearlabi, polygonReads())
    contract.fetchMyNfts({ from: address }).then(rows => {
      const items = stakingRows(rows)
      if (!cancelled && revision===requestRevision.current) setResult({ address, items })
    }).catch(() => {
      if (!cancelled && revision===requestRevision.current) setResult({ address, error: true })
    })
    return () => { cancelled = true }
  }, [isConnected, address, retry])

  async function stakingSetup(walletAddress) {
    if (!isWalletCurrent(walletAddress)) throw Error('Selected wallet changed')
    const signer=await activeSigner(walletAddress)
    if (!isWalletCurrent(walletAddress)) throw Error('Selected wallet changed')
    return new ethers.Contract(contractAdds.stakingPearls, pearlabi, signer)
  }

  async function freshItems(walletAddress) {
    const contractRead = new ethers.Contract(contractAdds.stakingPearls, pearlabi, polygonReads())
    return stakingRows(await contractRead.fetchMyNfts({ from: walletAddress }))
  }

  function startAction(walletAddress) {
    if (loader || claimBusy || !isWalletCurrent(walletAddress)) return null
    const release=beginStakingAction(walletAddress)
    if(!release)showProgress(walletAddress,'A staking transaction is already in progress for this wallet.')
    return release
  }

  function finishAction(walletAddress,release) {
    release()
    // Old account-scope callbacks can still finish after a user switches away
    // and back. Notify only the currently mounted view for the original wallet.
    if(isWalletCurrent(walletAddress)) {
      setLoader(false)
      setClaimBusy(false)
    }
    window.dispatchEvent(new CustomEvent('pearls-staking-refresh',{detail:{address:walletAddress}}))
  }

  async function singleStakingAction(method, tokenId) {
    const walletAddress=address
    const release=startAction(walletAddress)
    if(!release)return
    setLoader(true)
    const isClaim=method==='claim'
    showProgress(walletAddress,'Checking current rewards and staking status.')
    try {
      await reconcileStakingPending(walletAddress,polygonReads(),queueAnnouncement)
      const items=await freshItems(walletAddress)
      if(!isWalletCurrent(walletAddress))return
      const ids=isClaim?claimableTokenIds(items):items.filter(item=>item.stakeType===0).map(item=>item.tokenId)
      const selected=method==='softStakeAll'?ids:ids.filter(id=>id===String(tokenId))
      if(!selected.length) {
        showProgress(walletAddress,isClaim?'No claimable PEARLS for this NFT.':'No unstaked Pearls selected.')
        return
      }
      const contract=await stakingSetup(walletAddress)
      const transaction=method==='softStakeAll'?await contract.softStakeAll(selected):
        method==='softStake'?await contract.softStake(selected[0]):await contract.claim(selected[0])
      showProgress(walletAddress,'Waiting for transaction to confirm.',transaction.hash)
      await settleStakingTransaction(walletAddress,transaction,queueAnnouncement)
      if(isWalletCurrent(walletAddress)) {
        showProgress(walletAddress,isClaim?'PEARLS claimed successfully.':'Pearls staked successfully.')
        // The success dialog is informational. It never reloads or changes the wallet.
        void Swal.fire({
          title:isClaim?'Pearls Claimed!':'Staked!',
          text:isClaim?'Pearls were claimed!':method==='softStakeAll'?'NFTs were staked!':'NFT was staked!',
          icon:'success',confirmButtonText:'LFG!',confirmButtonColor:'#facc14',
          customClass:{container:'border-8 border-black',popup:'bg-white rounded-2xl border-8 border-black',
            image:'-mb-5',confirmButton:'w-40 text-black'}
        })
      }
    } catch(error) {
      showProgress(walletAddress,claimErrorMessage(error),error.pendingHash)
    } finally {
      finishAction(walletAddress,release)
    }
  }

  async function claim(tokenId) {
    return singleStakingAction('claim',tokenId)
  }

  async function claimAll() {
    const walletAddress=address
    const release=startAction(walletAddress)
    if(!release)return
    setClaimBusy(true)
    showProgress(walletAddress,'Checking your current rewards.')
    let result,pendingHash
    try {
      await reconcileStakingPending(walletAddress,polygonReads(),queueAnnouncement)
      const items=await freshItems(walletAddress)
      if(!isWalletCurrent(walletAddress))return
      const tokenIds=claimableTokenIds(items)
      if(!tokenIds.length) {
        showProgress(walletAddress,'No claimable PEARLS yet.')
        return
      }
      const minimumBatches=Math.ceil(tokenIds.length/MAX_CLAIM_BATCH)
      if(minimumBatches>1) {
        const confirmation=await Swal.fire({
          title:'Claim all PEARLS?',
          text:`Claim rewards from ${tokenIds.length} NFTs in at least ${minimumBatches} transactions. Approve each transaction in your wallet; confirmed batches stay claimed if you stop.`,
          icon:'info',showCancelButton:true,confirmButtonText:'Start claims',cancelButtonText:'Cancel',
          confirmButtonColor:'#facc14',
        })
        if(!confirmation.isConfirmed) {
          showProgress(walletAddress,'Claim cancelled. No transaction was requested.')
          return
        }
        if(!isWalletCurrent(walletAddress))return
      }
      result=await runClaimBatches(tokenIds,{
        getContract:()=>stakingSetup(walletAddress),
        onProgress:({total,completed,transactions,batch,phase,hash})=>{
          const stage=phase==='estimating'?'Preparing a safe batch.':
            phase==='approval'?`Approve transaction ${transactions+1} in your wallet (${batch} NFTs).`:
            phase==='confirming'?`Waiting for transaction ${transactions+1} to confirm.`:'Batch confirmed.'
          showProgress(walletAddress,`${completed} of ${total} NFTs processed. ${stage}`,hash)
        },
        onSubmit:(hash,nonce)=>rememberStakingPending(walletAddress,hash,nonce),
        onSettled:hash=>forgetStakingPending(walletAddress,hash),
        onConfirmed:queueAnnouncement,
      })
      if(result.status==='complete') {
        showProgress(walletAddress,`Claimed rewards from ${result.completed} NFTs in ${result.transactions} confirmed transaction${result.transactions===1?'':'s'}!`)
      } else {
        pendingHash=result.pendingHash
        throw result.error
      }
    } catch(error) {
      pendingHash=pendingHash||error.pendingHash
      showProgress(walletAddress,`${result?`${result.completed} of ${result.total} NFTs confirmed. `:''}${claimErrorMessage(error)} ${pendingHash?'Check the pending transaction before retrying.':'Confirmed batches are saved; retry Claim All for the remaining rewards.'}`,pendingHash)
    } finally {
      finishAction(walletAddress,release)
    }
  }

  async function softStake(tokenId) {
    return singleStakingAction('softStake',tokenId)
  }

  async function softStakeAll() {
    return singleStakingAction('softStakeAll')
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
              {current?.error && <button onClick={refreshRewards}>Could not load Pearls. Try again</button>}
              {current?.items && !displayNFT.some(item => item.stakeType === (unstakedList ? 0 : 1)) && <p>No Pearls in this tab.</p>}
              { unstakedList && displayNFT.some(item => item.stakeType === 0) && <button onClick={softStakeAll} disabled={claimBusy || loader} className="bg-pearl-red border-2 border-black border-x-4 transition-all duration-300 ease-in-out hover:-translate-y-2 transform w-64 hover:brightness-125 text-white p-2 rounded-md m-2">Stake All</button>}
              { !unstakedList && displayNFT.some(item => item.stakeType === 1) && <button onClick={claimAll} disabled={claimBusy || loader} className="bg-pearl-red border-2 border-black border-x-4 transition-all duration-300 ease-in-out hover:-translate-y-2 transform w-64 hover:brightness-125 text-white p-2 rounded-md m-2 disabled:opacity-60 disabled:cursor-not-allowed">{claimBusy ? "Claiming…" : "Claim All"}</button>}
            </div>
            {claimProgress?.address === address && <div role="status" aria-live="polite" className="mx-auto my-3 w-[94%] max-w-lg rounded-xl border-2 border-black bg-white px-4 py-3 text-sm text-black">
              <p>{claimProgress.message}</p>
              {claimProgress.hash && <a className="underline text-pearl-red" href={"https://polygonscan.com/tx/" + claimProgress.hash} target="_blank" rel="noopener noreferrer">View transaction on PolygonScan</a>}
            </div>}
            <div className="flex justify-center items-center">
              <div className="flex flex-wrap justify-center items-center">
                {displayNFT.map((item, index)=>{
                  if(unstakedList ? item.stakeType == "0" :  item.stakeType == "1" ) return (
                    <div key={item.tokenId} className="m-2 bg-gradient-to-br from-red-800 via-pearl-red to-red-900 border-2 p-2 border-black w-64 rounded-xl">
                      <div className="flex flex-col justify-center items-center">
                        <div className=' rounded-lg bg-white w-full overflow-hidden relative group hover:scale-110 hover:border-2 hover:border-white transition-all duration-300 ease-in-out hover:shadow-black hover:shadow-2xl hover:z-50'>
                          <h1 className="text-black absolute bg-white pointer-events-none group-hover:hidden rounded-br-xl px-3 py-0.5 top-0 left-0">{item.name}</h1>
                          <NFTArt address={contractAdds.pearlNFT} id={item.tokenId} alt={item.name} openSeaHref={openSea(contractAdds.pearlNFT, item.tokenId)} className=' bg-white w-full h-full object-cover ' width={100} height={100} />
                        </div>
                        <div className='grid grid-cols-1 gap-3 w-full mt-2 bg-white/50 border-x-4 border-white px-2 rounded-full shadow-inner'>
                          
                          <h1 className="text-black break-words">{stakingRewardLabel(item)}</h1>
                        </div>
                        <div className='grid grid-cols-1 gap-2 w-full mt-2'>
                          {item.stakeType == "1" && <button onClick={()=>{claim(item.tokenId)}} disabled={claimBusy || loader} className=" bg-white border-black border-2 hover:bg-pearl-red hover:border-white hover:text-white cursor-pointer w-full text-black p-2 rounded-md">Claim</button>}
                          {item.stakeType == "0" && <button onClick={()=>{softStake(item.tokenId)}} disabled={claimBusy || loader} className="bg-black/50 hover:bg-black/80 cursor-pointer w-full text-white p-2 rounded-md">Stake</button>}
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
