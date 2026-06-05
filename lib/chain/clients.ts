import { createPublicClient, createWalletClient, http } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { tenderlyChain } from './chains';

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set (check .env.local)`);
  return value;
}

/** Read-only client against the Tenderly public RPC. Server/script side only. */
export const publicClient = createPublicClient({
  chain: tenderlyChain,
  transport: http(process.env.TENDERLY_RPC_URL),
});

/**
 * Wallet client signing with the test wallet private key. ONLY for setup
 * scripts on the Tenderly vnet — the app never signs on the user's behalf.
 */
export function getWalletClient() {
  const account = privateKeyToAccount(
    requireEnv('TEST_WALLET_PRIVATE_KEY') as `0x${string}`
  );
  return createWalletClient({
    account,
    chain: tenderlyChain,
    transport: http(requireEnv('TENDERLY_RPC_URL')),
  });
}
