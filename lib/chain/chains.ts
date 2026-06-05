import { defineChain } from 'viem';

/**
 * Tenderly Virtual TestNet — fork of mainnet, but custom chain id 7357 (D-011)
 * to avoid MetaMask routing conflicts with real mainnet (chain id 1).
 * RPC URL is passed explicitly at client construction (keeps the secret out of
 * any client bundle), so rpcUrls here is just a structural placeholder.
 */
export const tenderlyChain = defineChain({
  id: 7357,
  name: 'Tenderly Mainnet Fork',
  nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
  rpcUrls: { default: { http: [''] } },
});
