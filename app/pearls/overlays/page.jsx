import OverlayStudio from './OverlayStudio';
import styles from '../pearls.module.css';

export const metadata={title:'Pearls Overlays | Oyster Bar', description:'Create Pearl artwork with original transparent overlays.'};

export default function OverlayPage(){
  return <main className={styles.page}>
    <header className={styles.siteHeader}><h1>Pearls Overlays</h1><p>Choose a Pearl by NFT number or upload your own artwork. Add an original overlay, preview the result, then save a PNG.</p></header>
    <OverlayStudio/>
    <footer className={styles.footer}><div className={styles.nav}><a href="/pearls">About Pearls</a><a href="/build-a-pearl">Build a Pearl</a><a href="/">Oyster Bar</a></div></footer>
  </main>
}
