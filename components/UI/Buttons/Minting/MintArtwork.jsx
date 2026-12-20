// The original 3000px animation frames include the space above the button.
export default function MintArtwork() {
  return (
    <span className="relative block w-40 overflow-hidden" style={{ aspectRatio: '2100 / 940' }}>
      <span className="sr-only">Mint</span>
      {['up', 'down'].map(state => (
        <img key={state} alt="" src={'/fast/v1/ui/mint-' + state + '.webp'}
          className={'absolute max-w-none ' + (state === 'up' ? 'group-hover:hidden group-active:hidden' : 'hidden group-hover:block group-active:block')}
          style={{ width: '142.857%', left: '-0.476%', top: '-185.53%' }} />
      ))}
    </span>
  )
}
