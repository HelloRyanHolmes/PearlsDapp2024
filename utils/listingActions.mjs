import { ethers } from "ethers"

const { AddressZero, MaxUint256 } = ethers.constants
const { getAddress, parseEther, formatEther } = ethers.utils
export const same = (a, b) => !!a && !!b && a.toLowerCase() === b.toLowerCase()
export const nftABI = [
  "function ownerOf(uint256) view returns (address)",
  "function getApproved(uint256) view returns (address)",
  "function isApprovedForAll(address,address) view returns (bool)",
  "function approve(address,uint256)"
]
export function openSea(collection, id) {
  return "https://opensea.io/item/polygon/" + collection.toLowerCase() + "/" + id
}

function integer(value, label, allowZero = false) {
  if (!/^\d{1,78}$/.test(value)) throw Error("Enter a whole number for " + label + ".")
  const n = ethers.BigNumber.from(value)
  if (n.gt(MaxUint256) || (!allowZero && n.isZero())) throw Error("Invalid " + label + ".")
  return n.toString()
}

function nftFields(form) {
  let address = (form.collection || '').trim(), id = (form.id || '').trim()
  if (form.url?.trim()) {
    const match = form.url.trim().match(/^https:\/\/(?:www\.)?opensea\.io\/(?:assets|item)\/(?:matic|polygon)\/(0x[a-f0-9]{40})\/(\d+)\/?(?:[?#].*)?$/i)
    if (!match) throw Error("Paste a Polygon OpenSea item URL or enter the contract and token ID.")
    ;[, address, id] = match
  }
  if (!ethers.utils.isAddress(address) || same(address, AddressZero)) throw Error("Check the NFT contract address.")
  const collection = getAddress(address)
  return {collection, id:integer(id, "token ID", true)}
}

export function openSeaFields(url) {
  try { return nftFields({url}) } catch { return null }
}

export function parseListing(form, market) {
  const {collection,id} = nftFields(form)
  if (!/^\d{1,78}(?:\.\d{1,18})?$/.test(form.price.trim())) throw Error("Enter a positive token price with up to 18 decimals.")
  const price = parseEther(form.price.trim())
  if (price.isZero() || price.gt(MaxUint256)) throw Error("Invalid price.")
  const item = {collection, id, price:formatEther(price)}
  if (!market) {
    item.total = integer(form.total.trim(), "ticket count")
    item.limit = integer(form.limit.trim(), "wallet limit")
    if (ethers.BigNumber.from(item.limit).gt(item.total)) throw Error("Wallet limit exceeds the ticket count.")
  }
  return item
}

export async function inventory(contract, market, address) {
  const rows = await (market ? contract.fetchData({from:address}) : contract.fetchActiveRaffles({from:address}))
  // A sale can leave an empty slot. Never derive the contract index from filtered results.
  return rows.map((r, index) => ({
    index, collection:r[0], id:String(r[1]), price:formatEther(r[market ? 3 : 7]),
    ...(market ? {} : {sold:String(r[3]), total:String(r[4]), limit:String(r[6])})
  })).filter(item => !same(item.collection, AddressZero))
}

export const maxRaffles = 10

export async function planAction({app, nft, account, market, action, item, other}) {
  if (!same(await app.owner(), account)) throw Error("Connect the contract owner on Polygon.")
  const rows = await inventory(app, market, account)
  const {collection, id, index, limit, total, price} = item
  const matches = row => same(row.collection, collection) && row.id === id
  if (action !== "create") {
    const current = rows.find(row => row.index === index)
    if (!current || !matches(current) || current.sold !== item.sold || current.price !== price ||
        current.total !== total || current.limit !== limit) throw Error("This listing changed. Refresh before continuing.")
    if (market && action === "unlist") return {method:"unListItem", args:[index]}
    if (!market && action === "delete" && current.sold === "0") return {method:"deleteRaffle", args:[index]}
    if (!market && action === "winner" && current.sold !== "0") return {method:"declareWinner", args:[index]}
    throw Error("This action is unavailable for this listing.")
  }
  if (rows.some(matches) || (other && (await inventory(other, !market, account)).some(matches))) {
    throw Error("This NFT is already listed. Remove its existing listing first.")
  }
  const slot = market ? null : (await app.activeRaffles()).toString()
  if (!market && (Number(slot) >= maxRaffles || rows.length >= maxRaffles)) {
    throw Error("All 10 raffles are active. Finish one before adding another.")
  }
  if (!same(await nft.ownerOf(id), account)) throw Error("The connected owner wallet does not hold this NFT.")
  const approved = await nft.getApproved(id)
  if (!same(approved, app.address) && !await nft.isApprovedForAll(account, app.address)) {
    if (!same(approved, AddressZero)) throw Error("This NFT has a different approved spender. Review that approval before listing.")
    return {method:"approve", args:[app.address, id]}
  }
  const cost = parseEther(price).toString()
  if (market) return {method:"setMinimartItem", args:[collection, id, cost]}
  if (rows.some(row => String(row.index) === slot)) throw Error("Raffle slot already occupied. Refresh and try again.")
  return {method:"setRaffleItem", args:[slot, collection, limit, openSea(collection,id), id, total, cost]}
}
