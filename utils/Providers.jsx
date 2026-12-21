'use client';

import React from 'react'
import { useAccount } from 'wagmi'
import WalletSession from '../components/WalletSession'

//Context
import { GlobalContextProvider } from '../context/MainContext';

//Web3
import RainbowProvider from './rainbow/rainbowKit';

// Remount wallet-scoped balances, owner tools and transaction forms together.
function AccountScope({children}) {
  const {address,connector} = useAccount()
  return <GlobalContextProvider key={(connector?.id || "") + ":" + (address || "")}>
    {children}
  </GlobalContextProvider>
}

const Providers = ({ children }) => {

  return (
    <RainbowProvider>
      <WalletSession>
        <AccountScope>{children}</AccountScope>
      </WalletSession>
    </RainbowProvider>
  )
}

export default Providers