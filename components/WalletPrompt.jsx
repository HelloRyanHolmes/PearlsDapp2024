import { useConnectModal } from "@rainbow-me/rainbowkit"

export default function WalletPrompt({ title, children }) {
  const { openConnectModal } = useConnectModal()
  return <section className="relative mx-auto w-11/12 max-w-sm bg-[#ffd6dd] text-center text-black rounded-3xl border-2 border-black p-5 shadow-xl">
    <h1 className="text-3xl">{title}</h1>
    <p className="my-3 text-lg">{children}</p>
    <button type="button" disabled={!openConnectModal} onClick={openConnectModal}
      className="bg-white text-xl px-5 py-3 border-2 border-black rounded-xl">Connect Wallet</button>
  </section>
}
