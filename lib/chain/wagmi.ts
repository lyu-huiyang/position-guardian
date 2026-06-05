import { defineChain, http } from 'viem';
import { getDefaultConfig } from '@rainbow-me/rainbowkit';

// Browser-side chain object — needs a real RPC URL (NEXT_PUBLIC) so RainbowKit
// can add the network to the wallet and back read transports.
const rpcUrl = process.env.NEXT_PUBLIC_TENDERLY_RPC_URL ?? '';

const chain = defineChain({
  id: 7357,
  name: 'Tenderly Mainnet Fork',
  nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
  rpcUrls: { default: { http: [rpcUrl] } },
});

export const wagmiConfig = getDefaultConfig({
  appName: 'Position Guardian',
  projectId: process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID ?? '',
  chains: [chain],
  transports: { [chain.id]: http(rpcUrl) },
  ssr: true,
});
