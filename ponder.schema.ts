import { onchainTable } from "@ponder/core";

// ============ Core Entities ============

export const Account = onchainTable("account", (t) => ({
  address: t.hex().primaryKey(),
}));

export const Token = onchainTable("token", (t) => ({
  address: t.hex().primaryKey(),
  name: t.text().notNull(),
  symbol: t.text().notNull(),
  decimals: t.integer().notNull(),
}));

export const Global = onchainTable("global", (t) => ({
  id: t.text().primaryKey(),
  aura: t.hex(),
  auraTotalSupply: t.bigint().notNull().default(0n),
  auraMaxSupply: t.bigint(),
  auraReductionPerCliff: t.bigint(),
  auraTotalCliffs: t.bigint(),
  auraMinterMinted: t.bigint().notNull().default(0n),
  auraMinter: t.hex(),
  booster: t.hex(),
  platformFee: t.bigint(),
  lockIncentive: t.bigint(),
  earmarkIncentive: t.bigint(),
  stakerIncentive: t.bigint(),
  voteDelegate: t.hex(),
}));

// ============ Pool Entities ============

export const Pool = onchainTable("pool", (t) => ({
  id: t.text().primaryKey(),
  depositToken: t.hex(),
  lpToken: t.hex().notNull(),
  totalSupply: t.bigint().notNull().default(0n),
  totalStaked: t.bigint().notNull().default(0n),
  rewardPool: t.hex().notNull(),
  rewardToken: t.hex(),
  isFactoryPool: t.boolean().notNull().default(true),
  startTime: t.integer(),
  gauge: t.hex(),
}));

export const FactoryPoolData = onchainTable("factory_pool_data", (t) => ({
  id: t.text().primaryKey(), // pool.id
  addedAt: t.integer(),
  balancerPoolId: t.hex(),
  poolId: t.text().notNull(),
  gauge: t.hex().notNull(),
  stash: t.hex().notNull(),
  isShutdown: t.boolean().notNull().default(false),
}));

export const PoolAccount = onchainTable("pool_account", (t) => ({
  id: t.text().primaryKey(), // pool.id + account.address
  accountAddress: t.hex().notNull(),
  poolId: t.text().notNull(),
  staked: t.bigint().notNull().default(0n),
  gauge: t.hex(),
}));

export const PoolAccountSnapshot = onchainTable("pool_account_snapshot", (t) => ({
  id: t.text().primaryKey(), // timestamp + pool.id + account.address
  snapshotTimestamp: t.integer().notNull(),
  blockNumber: t.bigint().notNull(),
  accountAddress: t.hex().notNull(),
  poolId: t.text().notNull(),
  staked: t.bigint().notNull(),
  gauge: t.hex(),
}));

export const PoolSnapshot = onchainTable("pool_snapshot", (t) => ({
  id: t.text().primaryKey(), // timestamp + pool.id
  snapshotTimestamp: t.integer().notNull(),
  blockNumber: t.bigint().notNull(),
  poolId: t.text().notNull(),
  totalStaked: t.bigint().notNull(),
  totalSupply: t.bigint().notNull(),
  gauge: t.hex(),
}));

export const PoolAccountRewards = onchainTable("pool_account_rewards", (t) => ({
  id: t.text().primaryKey(), // rewardToken.address + poolAccount.id
  poolAccountId: t.text().notNull(),
  rewardTokenAddress: t.hex().notNull(),
  rewards: t.bigint().notNull().default(0n),
  rewardPerTokenPaid: t.bigint().notNull().default(0n),
}));

export const PoolRewardData = onchainTable("pool_reward_data", (t) => ({
  id: t.text().primaryKey(), // pool.id + token.address
  address: t.hex().notNull(),
  tokenAddress: t.hex().notNull(),
  periodFinish: t.integer().notNull(),
  lastUpdateTime: t.integer().notNull(),
  rewardRate: t.bigint().notNull(),
  rewardPerTokenStored: t.bigint().notNull(),
  queuedRewards: t.bigint().notNull().default(0n),
  poolId: t.text().notNull(),
}));

export const Gauge = onchainTable("gauge", (t) => ({
  address: t.hex().primaryKey(),
  poolId: t.text(),
  balance: t.bigint().notNull().default(0n),
  workingSupply: t.bigint().notNull().default(0n),
  totalSupply: t.bigint().notNull().default(0n),
}));

// ============ Extra Rewards ============

export const ExtraReward = onchainTable("extra_reward", (t) => ({
  id: t.hex().primaryKey(), // pool.id + token.address
  poolId: t.text().notNull(),
  tokenAddress: t.hex().notNull(),
  amount: t.bigint().notNull().default(0n),
}));

export const FundedReward = onchainTable("funded_reward", (t) => ({
  id: t.hex().primaryKey(), // pool.id + token.address + epoch + txHash
  extraRewardId: t.hex().notNull(),
  amount: t.bigint().notNull(),
  epoch: t.bigint().notNull(),
  poolId: t.text().notNull(),
  tokenAddress: t.hex().notNull(),
  txHash: t.hex().notNull(),
  timestamp: t.integer().notNull(),
}));

export const QueuedReward = onchainTable("queued_reward", (t) => ({
  id: t.hex().primaryKey(), // pool.id + token.address + epoch + txHash
  extraRewardId: t.hex().notNull(),
  amount: t.bigint().notNull(),
  epoch: t.bigint().notNull(),
  poolId: t.text().notNull(),
  tokenAddress: t.hex().notNull(),
  txHash: t.hex().notNull(),
  timestamp: t.integer().notNull(),
}));

// ============ Vault (ERC-4626) ============

export const Vault = onchainTable("vault", (t) => ({
  address: t.hex().primaryKey(),
  name: t.text().notNull(),
  symbol: t.text().notNull(),
  decimals: t.integer().notNull(),
  assetAddress: t.hex().notNull(),
  underlyingAddress: t.hex().notNull(),
  totalUnderlying: t.bigint().notNull().default(0n),
  totalSupply: t.bigint().notNull().default(0n),
  strategy: t.hex(),
}));

export const VaultRewardData = onchainTable("vault_reward_data", (t) => ({
  id: t.text().primaryKey(), // vault.address + token.address
  tokenAddress: t.hex().notNull(),
  periodFinish: t.integer().notNull(),
  lastUpdateTime: t.integer().notNull(),
  rewardRate: t.bigint().notNull(),
  rewardPerTokenStored: t.bigint().notNull(),
  queuedRewards: t.bigint().notNull().default(0n),
  vaultAddress: t.hex().notNull(),
}));

export const VaultAccount = onchainTable("vault_account", (t) => ({
  id: t.text().primaryKey(), // vault.address + account.address
  accountAddress: t.hex().notNull(),
  vaultAddress: t.hex().notNull(),
  shares: t.bigint().notNull().default(0n),
}));

export const VaultAccountReward = onchainTable("vault_account_reward", (t) => ({
  id: t.text().primaryKey(), // rewardToken.address + vaultAccount.id
  vaultAccountId: t.text().notNull(),
  rewardTokenAddress: t.hex().notNull(),
  rewards: t.bigint().notNull().default(0n),
  rewardPerTokenPaid: t.bigint().notNull().default(0n),
}));

// ============ Transactions - Pool ============

export const PoolStakedTransaction = onchainTable("pool_staked_tx", (t) => ({
  id: t.text().primaryKey(),
  hash: t.hex().notNull(),
  timestamp: t.integer().notNull(),
  poolAccountId: t.text().notNull(),
  poolId: t.text().notNull(),
  amount: t.bigint().notNull(),
}));

export const PoolWithdrawnTransaction = onchainTable("pool_withdrawn_tx", (t) => ({
  id: t.text().primaryKey(),
  hash: t.hex().notNull(),
  timestamp: t.integer().notNull(),
  poolAccountId: t.text().notNull(),
  poolId: t.text().notNull(),
  amount: t.bigint().notNull(),
}));

export const PoolRewardPaidTransaction = onchainTable("pool_reward_paid_tx", (t) => ({
  id: t.text().primaryKey(),
  hash: t.hex().notNull(),
  timestamp: t.integer().notNull(),
  poolAccountId: t.text().notNull(),
  poolId: t.text().notNull(),
  reward: t.bigint().notNull(),
}));

// ============ Transactions - Vault ============

export const VaultDepositTransaction = onchainTable("vault_deposit_tx", (t) => ({
  id: t.text().primaryKey(),
  hash: t.hex().notNull(),
  timestamp: t.integer().notNull(),
  vaultAddress: t.hex().notNull(),
  vaultAccountId: t.text().notNull(),
  sender: t.hex().notNull(),
  owner: t.hex().notNull(),
  assets: t.bigint().notNull(),
  shares: t.bigint().notNull(),
}));

export const VaultWithdrawTransaction = onchainTable("vault_withdraw_tx", (t) => ({
  id: t.text().primaryKey(),
  hash: t.hex().notNull(),
  timestamp: t.integer().notNull(),
  vaultAddress: t.hex().notNull(),
  vaultAccountId: t.text().notNull(),
  sender: t.hex().notNull(),
  receiver: t.hex().notNull(),
  owner: t.hex().notNull(),
  assets: t.bigint().notNull(),
  shares: t.bigint().notNull(),
}));

export const VaultHarvestTransaction = onchainTable("vault_harvest_tx", (t) => ({
  id: t.text().primaryKey(),
  hash: t.hex().notNull(),
  timestamp: t.integer().notNull(),
  vaultAddress: t.hex().notNull(),
  vaultAccountId: t.text().notNull(),
  harvested: t.bigint().notNull(),
  sender: t.hex().notNull(),
  tokenAddress: t.hex(),
}));

export const VaultRewardPaidTransaction = onchainTable("vault_reward_paid_tx", (t) => ({
  id: t.text().primaryKey(),
  hash: t.hex().notNull(),
  timestamp: t.integer().notNull(),
  vaultAddress: t.hex().notNull(),
  vaultAccountId: t.text().notNull(),
  reward: t.bigint().notNull(),
  vaultRewardDataId: t.text().notNull(),
}));
