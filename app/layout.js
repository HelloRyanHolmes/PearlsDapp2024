import AnnouncementRetry from "../components/AnnouncementRetry"
import Navbar from "../components/Navbar"
import "./globals.css";
import candybeans from "next/font/local"
import Providers from "@/utils/Providers";
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import image from "./opengraph-image.png"
const font = candybeans({ src: "../assets/fonts/candy-beans.otf" })


export const metadata = {
  metadataBase: new URL("https://oysterbar.tacotribe.shop"),
  title: "Pearls NFT",
  description: "Pearls NFT collection",

  // openGraph: {
  //   title: 'Pearls NFT',
  //   description: 'Pearls NFT collection',
  //   url: 'https://oysterbar.tacotribe.shop',
  //   siteName: 'Pearls NFTs',
  //   images: [
  //     {
  //       url: image,
  //       width: 800,
  //       height: 600,
  //     },
  //     {
  //       url: image,
  //       width: 1800,
  //       height: 1600,
  //       alt: 'Pearls NFTs',
  //     },
  //   ],
  //   locale: 'en_US',
  //   type: 'website',
  // },
  // twitter: {
  //   card: 'summary_large_image',
  //   title: 'Pearls NFT',
  //   description: 'Pearls NFT collection',
  //   siteId: '1467726470533754880',
  //   creator: '@3xbuilds',
  //   creatorId: '1467726470533754880',
  //   images: [image],
  // },

};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
         
      </head>
      <body className={font.className + ""}>
        <Providers>
          <ToastContainer />
          <Navbar />
          <AnnouncementRetry />
          {children}
        </Providers>
      </body>
    </html>
  );
}
