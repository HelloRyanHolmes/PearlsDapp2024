import { ethers } from "ethers"

const catalog = [
  ["Taco Tribe","0x47fae0155f418f7355b1ca8e46589811c272a7a8","balanceTaco"],
  ["Pearls","0x76840d45545c525be93576864288a7e2800144c7"],
  ["Doodled Tacos","0x0c0c19675311323ebb19c44318ce00d53ff65982","balanceDoodle"],
  ["Pixel Tacos","0x577efe0525c83d2bf2f8e9efb1e41ba3fcb84c86","balancePT"],
  ["Pixel Doodle","0x81c5a21e50f5d1e8ce0008e744285392e07ed982","balanceDP"],
  ["Baby Tacos","0xe0620c9f85a8e13f50cda8d8306209b25d027d51","balanceBT"],
  ["Guaco Tribe","0xadfcde93709670e2fc8501a5631842a43bf7133f","balanceGT"],
  ["Guac vs Sour Cream","0x4c4b675bfc5e9c5afd3af683366e627cb527626c","balanceGS"],
  ["Taco Sauce","0x257963e33fda191c648704f19c9d23aefe706855","tokenOfOwner"]
]
export const nftKey = item => item.collection.toLowerCase()+":"+item.id

export function available(items,listed) {
  const taken = new Set(listed.map(nftKey))
  const found = new Map()
  for (const item of items) {
    if (!ethers.utils.isAddress(item.collection) || !/^\d{1,78}$/.test(item.id)) continue
    const key = nftKey(item)
    if (!taken.has(key) && !found.has(key)) found.set(key,item)
  }
  return Array.from(found.values())
}

export async function directInventory(provider,account) {
  const groups = await Promise.allSettled(catalog.map(async ([name,collection,method])=>{
    const token = new ethers.Contract(collection,[
      "function balanceOf(address) view returns(uint256)",
      "function walletOfOwner(address) view returns(uint256[])"
    ],provider)
    const count = await token.balanceOf(account)
    if(count.isZero()) return []
    let ids
    if (method && !["balanceTaco","balanceDoodle"].includes(method)) {
      const reader = new ethers.Contract(method==="tokenOfOwner"
        ? "0x1f493cb31d7c366551e9d2e1c9627b19963483ac"
        : "0xd16097d8329727392a0ee22cf5ddd2f371dbd9f7",
        ["function "+method+"(address) view returns(tuple(uint256,uint256,uint256)[])"],provider)
      ids = (await reader[method](account)).map(row=>row[0])
    } else ids = await token.walletOfOwner(account)
    if(!count.eq(ids.length)) throw Error("Incomplete collection")
    return ids.map(id=>({collection,name,id:String(id)}))
  }))
  return {items:groups.flatMap(g=>g.value||[]),partial:groups.some(g=>g.status==="rejected")}
}
