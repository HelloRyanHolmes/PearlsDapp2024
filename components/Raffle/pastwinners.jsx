import useCollectionName from "../useCollectionName"
import NFTArt from "../NFTArt"

export default function PastWinners({ data }) {
  const [collection, tokenId, winner] = data
  const result = { collection, id: String(tokenId), winner }
  const name = useCollectionName(collection) || "Prize"
  return <div className="bg-pearl-red text-white border-2 p-2 border-black rounded-xl min-w-0">
    <NFTArt address={result.collection} id={result.id} alt={"Prize #" + result.id}
      className="bg-white w-full object-contain rounded-lg" />
    <h2>{name} #{result.id}</h2>
    <a className="block truncate underline" href={"https://polygonscan.com/address/" + result.winner}>{result.winner}</a>
  </div>
}
