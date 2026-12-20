import { useEffect, useRef } from "react"

export default function QuantityDialog({ close, children }) {
  const ref = useRef(null)
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog ref={ref} aria-label="Choose quantity" onCancel={close}
      className="quantity-dialog bg-yellow-400 border-2 border-black rounded-2xl shadow-2xl">
      <button type="button" aria-label="Close" onClick={close}
        className="absolute right-0 top-0 z-10 text-black text-2xl">×</button>
      {children}
    </dialog>
  )
}
