import { createClient, http, rpcSchema, type Address, type Hex } from 'viem';
import { tenderlyChain } from './chains';

// === tenderly_simulateBundle shapes (defensive: fields kept optional because
// the gateway's exact response is auth/version-sensitive, see D-006) ===
export interface TenderlySimTx {
  from: Address;
  to: Address;
  gas?: Hex;
  gasPrice?: Hex;
  value: Hex;
  data: Hex;
}
export interface TenderlyAssetChange {
  type?: string; // e.g. "Transfer"
  from?: string;
  to?: string;
  rawAmount?: string;
  amount?: string; // human-readable
  dollarValue?: string;
  assetInfo?: {
    symbol?: string;
    name?: string;
    decimals?: number;
    contractAddress?: string;
    dollarValue?: string;
  };
}
export interface TenderlySimResult {
  status?: boolean;
  gasUsed?: Hex | number | string;
  assetChanges?: TenderlyAssetChange[];
  error?: string;
  errorMessage?: string;
}

/** Tenderly admin (cheat + simulate) RPC methods — typed so we avoid `any`. */
type TenderlyRpcSchema = [
  { Method: 'tenderly_setBalance'; Parameters: [Address[], Hex]; ReturnType: Hex },
  {
    Method: 'tenderly_setErc20Balance';
    Parameters: [Address, Address[], Hex];
    ReturnType: unknown;
  },
  {
    Method: 'tenderly_setStorageAt';
    Parameters: [Address, Hex, Hex];
    ReturnType: unknown;
  },
  {
    Method: 'tenderly_simulateBundle';
    Parameters: [TenderlySimTx[], string]; // [transactions, blockNumberOrTag]
    ReturnType: TenderlySimResult[];
  },
];

const adminClient = createClient({
  chain: tenderlyChain,
  transport: http(process.env.TENDERLY_ADMIN_RPC_URL),
  rpcSchema: rpcSchema<TenderlyRpcSchema>(),
});

/** Set native ETH balance (for gas / Lido submit). `weiHex` is 0x hex wei. */
export async function setBalance(address: Address, weiHex: Hex): Promise<void> {
  await adminClient.request({ method: 'tenderly_setBalance', params: [[address], weiHex] });
}

/** Mint a standard ERC20 to `address`. NOT safe for share-based tokens (stETH). */
export async function setErc20Balance(
  token: Address,
  address: Address,
  amountHex: Hex
): Promise<void> {
  await adminClient.request({
    method: 'tenderly_setErc20Balance',
    params: [token, [address], amountHex],
  });
}

/** Low-level storage override (fallback for non-standard layouts). */
export async function setStorageAt(address: Address, slot: Hex, value: Hex): Promise<void> {
  await adminClient.request({ method: 'tenderly_setStorageAt', params: [address, slot, value] });
}

/**
 * Simulate a stateful bundle (each tx sees the prior tx's state) on Tenderly.
 * The block tag is REQUIRED by the gateway (probed: omitting it → invalid params).
 */
export async function simulateBundle(
  txs: TenderlySimTx[],
  blockTag = 'latest'
): Promise<TenderlySimResult[]> {
  return adminClient.request({ method: 'tenderly_simulateBundle', params: [txs, blockTag] });
}
