import Link from "next/link"
import Image from "next/image"

export default function NavButton({ upImage, downImage, selected, link }) {
  const label = link === "/" ? "Mint" : link.slice(1)
  return <Link href={selected ? "/" : link} prefetch={false}
    aria-label={selected ? "Return to mint" : label} className="group">
    {!selected && <Image width={80} height={80} src={upImage} alt="" className="w-20 min-[890px]:w-12 group-hover:hidden" />}
    <Image width={80} height={80} src={downImage} alt=""
      className={"w-20 min-[890px]:w-12 " + (selected ? "" : "hidden group-hover:block")} />
  </Link>
}
