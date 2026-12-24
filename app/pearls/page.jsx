import styles from './pearls.module.css';

export const metadata = {
  title: 'About Pearls | Oyster Bar',
  description: 'Explore the Pearls NFT collection on Polygon and the Oyster Bar.',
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
const img = name => '/pearls-info/' + name;

function External({ href, children }) {
  return <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>;
}

export default function PearlsInfoPage() {
  return (
    <main className={styles.page}>
      <header className={styles.siteHeader}>
        <h1>Pearls</h1>
        <picture>
          <source media="(max-width: 768px)" srcSet={img('b5d53fda2648-768.webp')} />
          <img className={styles.hero} src={img('b5d53fda2648-2800.webp')} alt="Pearls NFT character artwork" />
        </picture>
        <nav aria-label="Explore Pearls" className={styles.nav}>
          <a href="/">Mint a Pearl</a>
          <a href="/stake">Stake</a>
          <a href="/raffle">Raffles</a>
          <a href="/build-a-pearl">Build a Pearl</a>
          <a href="/pearls/overlays">Overlays</a>
          <External href="https://opensea.io/collection/pearlsnfts">OpenSea</External>
          <External href="https://rarible.com/collection/polygon/0x76840d45545c525be93576864288a7e2800144c7">Rarible</External>
        </nav>
      </header>
      <section id="about" className={styles.section}>
        <div className={styles.about}>
          <div>
            <h2>About Pearls</h2>
            <p>Pearls is a community-focused NFT project. Originally launched across several blockchains, the collection now focuses on Polygon. The project brings together people who share an interest in NFTs and cryptocurrency.</p>
            <p>Its original vision emphasizes an open community, decentralization, transparency, privacy, and security. Pearls NFTs connect holders with the project's community features and activities.</p>
            <div className={styles.nav}><External href="https://pearls.gitbook.io/pearls/">Read the Pearls Whitepaper</External></div>
          </div>
          <picture>
            <source media="(max-width: 768px)" srcSet={img('f663fd00f5ea-768.webp')} />
            <img className={styles.hero} src={img('f663fd00f5ea-2800.webp')} alt="Pearls characters together" loading="lazy" />
          </picture>
        </div>
      </section>
      <section id="oyster-bar" className={styles.section}>
        <h2>Explore the Oyster Bar</h2>
        <div className={styles.actions}>
          <article><h3>Mint</h3><p>Visit the mint page to explore the Pearls collection.</p><a href="/">Mint a Pearl</a></article>
          <article><h3>Stake</h3><p>Connect your wallet to view your Pearls and staking options.</p><a href="/stake">Open Staking</a></article>
          <article><h3>Raffles</h3><p>See the current NFT raffles in the Oyster Bar.</p><a href="/raffle">View Raffles</a></article>
          <article><h3>Build a Pearl</h3><p>Try the existing builder and combine character traits to create your own Pearl artwork.</p><a href="/build-a-pearl">Open Builder</a></article>
          <article><h3>Overlays</h3><p>Add original GM, GN and LFG artwork to an NFT or uploaded image.</p><a href="/pearls/overlays">Open Overlays</a></article>
        </div>
      </section>
      <section id="community" className={styles.section}>
        <h2>Pearls Community</h2>
        <div className={styles.roles}>{roles.map(([label,file]) =>
          <figure key={file}><img src={img(file)} alt={label+' illustration'} width="500" height="500" loading="lazy" /><figcaption>{label}</figcaption></figure>
        )}</div>
      </section>
      <footer className={styles.footer}>
        <picture>
          <source media="(max-width: 768px)" srcSet={img('c4f030e9bcad-768.webp')} />
          <img src={img('c4f030e9bcad-2000.webp')} alt="Pearls artwork" loading="lazy" />
        </picture>
        <div className={styles.nav}>
          <External href="https://pearls.gitbook.io/pearls/">Whitepaper</External>
          <External href="https://opensea.io/collection/pearlsnfts">OpenSea</External>
          <a href="/">Return to Oyster Bar</a>
        </div>
      </footer>
    </main>
  );
}
