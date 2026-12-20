"use client"

import { contractAdds } from "../../utils/contractAdds";
import erc20abi from "../../utils/newAbis/erc20abi";
import erc721abi from "../../utils/newAbis/erc721abi";
import minimartabi from "../../utils/newAbis/minimartabi";
import { MutatingDots } from "react-loader-spinner";
import { useAccount } from "wagmi";

import { ethers } from "ethers";
import Image from "next/image";
import { useEffect, useState } from "react";
import Swal from 'sweetalert2';

import NFTArt from "../NFTArt"
import { polygonReads } from "@/utils/polygonReads"
import { activeSigner } from "@/utils/activeSigner"
import oops from "../../assets/images/OOPS.webp"
const error = oops.src

export default function MinimartAggregator() {

  const { address } = useAccount();
  const [loadingNFTs, setLoadingNFTs] = useState(true)
  const [loading, setLoading] = useState(false);
  const [displayNFT, setDisplayNFT] = useState([]);


  async function setERC20() {
    return new ethers.Contract(contractAdds.pearlToken, erc20abi, await activeSigner(address))
  }

  async function approve(price, index) {
    try {
      setLoading(true)
      const contract = await setERC20();

      const allowance = await contract.allowance(address, contractAdds.pearlMinimart);


      if (allowance.lt(ethers.utils.parseEther(String(price)))) {

        const resp = await contract.approve(contractAdds.pearlMinimart, ethers.utils.parseEther(String(price)));
        await resp.wait().then((res) => {
          buy(price, index);
        })
      }

      else {
        buy(price, index)
      }

    }

    catch (err) {
      console.log(err);
      setLoading(false);
    }

  }

  async function minimartContractSetup() {
    return new ethers.Contract(contractAdds.pearlMinimart, minimartabi, await activeSigner(address))
  }

  async function buy(price, index) {
    try {
      const contract = await minimartContractSetup();
      const resp = await contract.buyMinimartItem(ethers.utils.parseEther(String(price)), index);

      await resp.wait().then(() => {
        Swal.fire({
          icon: "success",
          title: "Item Bought",
          showConfirmButton: false,
          timer: 1500
        }).then((res) => {
          setLoading(false);
          window.location.reload();
        });


      })
    }
    catch (err) {
      setLoading(false);
      console.log(err);
      Swal.fire({
        icon: "error",
        title: "Couldn't buy Marketplace Item",
        showConfirmButton: false,
        timer: 1500
      });
    }
  }

  async function unList(item) {
    try {
      setLoading(true);
      const contract = await minimartContractSetup();
      const resp = await contract.unListItem(item);

      await resp.wait().then(() => {
        console.log(resp)
        Swal.fire({
          icon: "success",
          title: "Item Unlisted",
          showConfirmButton: false,
          timer: 1500
        }).then((res) => { window.location.reload() }); setLoading(false);
      });
    }
    catch (err) {
      setLoading(false);
      console.log(err);
      Swal.fire({
        icon: "error",
        title: "Couldn't Unlist Marketplace Items",
        showConfirmButton: false,
        timer: 1500
      });
    }
  }

  const [failed, setFailed] = useState(false)
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    let cancelled = false
    const contract = new ethers.Contract(contractAdds.pearlMinimart, minimartabi, polygonReads())
    setLoadingNFTs(true)
    setFailed(false)
    contract.fetchData({ from: address }).then(rows => {
      if (cancelled) return
      const items = rows.map(([collection, id, owner, price], i) => ({
        collection, tokenId: String(id), owner, i, price: ethers.utils.formatEther(price),
        name: "NFT #" + id,
      })).filter(item => item.collection !== ethers.constants.AddressZero)
      setDisplayNFT(items)
      const names = new Map()
      for (const { collection } of items) {
        if (!names.has(collection)) {
          const token = new ethers.Contract(collection, erc721abi, polygonReads())
          names.set(collection, token.name().catch(() => "NFT"))
        }
      }
      Promise.all(items.map(async item => ({
        ...item, name: (await names.get(item.collection)) + " #" + item.tokenId,
      }))).then(named => { if (!cancelled) setDisplayNFT(named) })
    }).catch(() => { if (!cancelled) setFailed(true) })
      .finally(() => { if (!cancelled) setLoadingNFTs(false) })
    return () => { cancelled = true }
  }, [address, retry])

  return (
    <div className="relative w-[90%] mx-auto">
      <div className="flex flex-row items-center justify-center w-full gap-5">
        <h3 className="text-black text-xl mb-10 grow px-4 py-1 bg-yellow-300 w-fit mx-auto border-2 border-black rounded-full"></h3>
        <h1 className="text-black text-3xl mb-10 px-4 py-1 bg-yellow-300 w-fit mx-auto border-2 border-black rounded-full">Listed NFTs</h1>
        <h3 className="text-black text-xl mb-10 grow px-4 py-1 bg-yellow-300 w-fit mx-auto border-2 border-black rounded-full"></h3>
      </div>
      <div className="mt-5 w-full">

        <div className="flex gap-5 items-center flex-wrap">
          {displayNFT.map((item) => (
            <div key={item.i} className="mx-auto max-w-full">
              <div className="p-1.5 w-fit mx-auto rounded-3xl shadow-xl shadow-black/30 bg-white relative z-[1]"><NFTArt address={item.collection} id={item.tokenId} alt={item.name} className="shadow-md bg-white shadow-black/30 w-52 h-52 mx-auto rounded-2xl relative z-[2] border-2 border-black" /></div>
              <div className="bg-gradient-to-b from-[#fa9292] to-[#f6c461] w-60 px-5 -mt-24 shadow-2xl shadow-black/60 pt-28 border-2 border-black rounded-2xl">
                <h1 className="text-black text-xl rounded-t-xl bg-white w-fit px-3 mx-auto border-2 border-black border-b-0">{item.name}</h1>
                <h1 className="text-black bg-yellow-400 border-[2px] py-2 rounded-2xl border-black">{item.price} $PEARLS</h1>
                {address.toLowerCase() === item.owner.toLowerCase() ? <button disabled={loading} onClick={() => { unList(item.i) }} className={`bg-red-500 py-2 text-2xl px-5 my-3 duration-300 rounded-2xl border-2 border-black hover:bg-red-600`}>{!loading? "Unlist":
                  <MutatingDots
                  visible={true}
                  height="100"
                  width="100"
                  color="#a855f7"
                  secondaryColor="#fff"
                  radius="12.5"
                  ariaLabel="mutating-dots-loading"
                  wrapperStyle={{}}
                  wrapperClass=""
                  />
                }</button>
                : <button disabled={loading} onClick={() => { approve(item.price, item.i) }} className={`bg-blue-400 duration-300 relative text-2xl py-2 px-5 my-3 text-white rounded-2xl border-2 border-black hover:bg-blue-500`}>{!loading ? "Buy":
                <MutatingDots
                visible={true}
                height="100"
                width="100"
                color="#a855f7"
                secondaryColor="#fff"
                radius="12.5"
                ariaLabel="mutating-dots-loading"
                wrapperStyle={{}}
                wrapperClass=""
                />
                }</button>}
              </div>
            </div>
          ))}

        </div>


        <div className="w-full">
          {failed && <button onClick={() => setRetry(n => n + 1)}>Could not load listings. Try again</button>}
          {(!failed && !loadingNFTs && !displayNFT.length) && <h2 className="text-black text-3xl mx-auto text-center w-full">No NFTs Listed! <br /> Come Back Later</h2>}
        </div>

      </div>
        {loadingNFTs &&<div className="w-full flex items-center justify-center mx-auto"> <MutatingDots
                  visible={true}
                  height="100"
                  width="100"
                  color="#ffd000"
                  secondaryColor="#fff"
                  radius="12.5"
                  ariaLabel="mutating-dots-loading"
                  wrapperStyle={{}}
                  wrapperClass=""
                  />
                  <h1 className="animate-pulse text-black">Loading All Items...</h1>
                  </div>}


    </div>
  )
}