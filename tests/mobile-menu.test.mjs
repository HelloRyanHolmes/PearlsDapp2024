import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const navbar = fs.readFileSync(new URL('../components/Navbar.jsx', import.meta.url), 'utf8')
const css = fs.readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8')

test('mobile menu exposes recognizable vector toggle, explicit text and disclosure semantics', () => {
  assert.match(navbar, /aria-controls="pearl-mobile-menu" aria-expanded=\{openNav\}/)
  assert.match(navbar, /M3 5h18M3 12h18M3 19h18/)
  assert.match(navbar, /\{openNav \? "Close" : "Menu"\}/)
  assert.match(navbar, /id="pearl-mobile-menu" aria-label="Site menu" hidden=\{!open\}/)
  assert.match(css, /\.pearl-mobile-nav\[hidden\] \{ display: none !important; \}/)
})

test('all existing mobile menu routes retain clear labels and current-page state', () => {
  for (const [href,label] of [['/','Mint'],['/stake','Staking'],['/raffle','Raffles'],['/pearls','About Pearls'],['/build-a-pearl','Build a Pearl']]) {
    assert.ok(navbar.includes(`<MobileNavLink href="${href}" label="${label}"`))
  }
  assert.match(navbar, /aria-current=\{current \? "page" : undefined\}/)
  assert.match(navbar, /onClick=\{onNavigate\}/)
  assert.match(navbar, /<MobileMenu open=\{openNav\} current=\{params\} onNavigate=\{\(\) => setOpenNav\(false\)\}/)
  assert.match(navbar,/event\.key === "Escape"/)
  assert.match(navbar,/menuToggle\.current\?\.focus\(\)/)
  assert.match(css,/min-height: 58px/)
})

test('desktop icon links and existing marketplace/wallet controls remain separate from mobile disclosure', () => {
  assert.match(navbar,/w-fit hidden min-\[890px\]:flex flex-row/)
  assert.match(navbar,/https:\/\/opensea\.io\/collection\/pearlsnfts/)
  assert.match(navbar,/<WalletConnectButton \/>/)
  assert.match(navbar,/token\.balanceOf\(address\)/)
  assert.match(css,/@media \(min-width: 890px\) \{\s*\.pearl-mobile-menu-toggle, \.pearl-mobile-nav, \.pearl-mobile-nav-backdrop \{ display: none !important; \}/)
})
