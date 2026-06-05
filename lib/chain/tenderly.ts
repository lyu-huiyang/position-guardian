import { createClient, http, rpcSchema, type Address, type Hex } from 'viem';
import { tenderlyChain } from './chains';

/** Tenderly admin (cheat) RPC methods — typed so we avoid `any`. */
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
