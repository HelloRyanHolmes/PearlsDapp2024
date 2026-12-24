import styles from './pearls.module.css';

export const metadata = {
  title: 'Pearls | Oyster Bar',
  description: 'Archive preview of the Pearls information site',
  robots: { index: false, follow: false },
};

const roles = [
  ['General', '7dffc4400d6f-500.webp'],
  ['Captains', 'f3625e6a5263-500.webp'],
  ['Caporals', '1bcef2ddb99b-500.webp'],
  ['Soldiers', '21548b09bf72-500.webp'],
  ['OG', 'e903b203c931-500.webp'],
  ['Team Member', 'd9219ee6c6e1-500.webp'],
  ['Owner', '7aa596b8ac85-500.webp'],
];
const overlays = ['GM', 'GN', 'LFG'].flatMap(label =>
  ['black', 'tan', 'white'].map(color => [label, color])
);
const img = name => '/pearls-info/' + name;

function External({ href, children }) {
  return <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>;
}

export default function PearlsInfoPage() {
  return (
    <main className={styles.page}>
      <aside className={styles.notice} role="note">
        <strong>Archive preview — not ready to publish.</strong> Original artwork and verified links are recovered. The original WordPress text, section ordering, and overlay generator are pending recovery.
      </aside>
      <header className={styles.siteHeader}>
        <h1>Pearls</h1>
        <nav aria-label="Pearls information sections" className={styles.nav}>
          <a href="#about">About</a>
          <External href="https://pearls.gitbook.io/pearls/">Whitepaper</External>
          <External href="https://opensea.io/collection/pearlsnfts">OpenSea</External>
          <External href="https://rarible.com/collection/polygon/0x76840d45545c525be93576864288a7e2800144c7">Rarible</External>
          <a href="#burn">Burn</a><a href="#overlays">Overlays</a>
          <a href="/build-a-pearl">Build a Pearl</a><a href="/">Mint Now</a>
        </nav>
      </header>
      <picture>
        <source media="(max-width: 768px)" srcSet={img('b5d53fda2648-768.webp')} />
        <img className={styles.hero} src={img('b5d53fda2648-2800.webp')} alt="Original Pearls artwork" />
      </picture>
      <section id="about" className={styles.section}>
        <h2>About</h2>
        <picture>
          <source media="(max-width: 768px)" srcSet={img('f663fd00f5ea-768.webp')} />
          <img className={styles.hero} src={img('f663fd00f5ea-2800.webp')} alt="Original Pearls characters" loading="lazy" />
        </picture>
        <p className={styles.gap}>Original About page text not recovered. The official Whitepaper remains linked above.</p>
        <h3>Archived role artwork</h3>
        <div className={styles.roles}>{roles.map(([label,file]) =>
          <figure key={file}><img src={img(file)} alt={label} width="500" height="500" loading="lazy" /><figcaption>{label}</figcaption></figure>
        )}</div>
      </section>
      <section id="burn" className={styles.section}>
        <h2>Burn</h2>
        <img className={styles.hero} src={img('76e565a2a84f-1024.webp')} alt="Original Pearls burn banner" loading="lazy" />
        <p className={styles.gap}>Original Burn page instructions have not been recovered. No burn controls are included in this preview.</p>
      </section>
      <section id="overlays" className={styles.section}>
        <h2>Overlays</h2>
        <div className={styles.overlays}>{overlays.map(([label,color]) =>
          <figure key={label+'-'+color}><img src={img(label+'-'+color+'-preview.webp')} alt={label+' '+color+' overlay preview'} loading="lazy" /><figcaption>{label} · {color}</figcaption></figure>
        )}</div>
        <p className={styles.gap}>These are the original archived thumbnails, not the downloadable overlay files. The original generator and source artwork must still be recovered.</p>
      </section>
      <footer className={styles.footer}>
        <picture>
          <source media="(max-width: 768px)" srcSet={img('c4f030e9bcad-768.webp')} />
          <img src={img('c4f030e9bcad-2000.webp')} alt="Archived Pearls footer artwork" loading="lazy" />
        </picture>
        <a href="/">Return to Oyster Bar</a>
      </footer>
    </main>
  );
}
