import { useEffect, useState } from "react"
import { ethers } from "ethers"
import { polygonReads } from "../utils/polygonReads"

const names = new Map()

export function collectionName(address) {
  const key = address.toLowerCase()
  if (!names.has(key)) {
    const token = new ethers.Contract(address, ["function name() view returns (string)"], polygonReads())
    names.set(key, token.name().catch(() => {
      names.delete(key)
      return "NFT"
    }))
  }
  return names.get(key)
}

export default function useCollectionName(address) {
  const [name, setName] = useState("")
  useEffect(() => {
    let cancelled = false
    collectionName(address).then(value => {
      if (!cancelled) setName(value)
    })
    return () => { cancelled = true }
  }, [address])
  return name
}
