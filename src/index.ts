import { ponder, type Event, type Context } from "@/generated";
import * as schema from "../ponder.schema";

// Target snapshot timestamps/blocks
const SNAPSHOTS = [
  // { timestamp: 1762155900, taken: false },
  { block: 42953965n, taken: false },
  { block: 43788028n, taken: false },
];

// Cache for fast pool lookup by reward pool address
const poolByRewardPool = new Map<string, string>();

// Helper function to take snapshot
async function takeSnapshot(
  context: Context,
  snapshotIndex: number,
  timestamp: number,
  blockNumber: bigint
) {
  if (SNAPSHOTS[snapshotIndex].taken) return;

  console.log(`Taking snapshot #${snapshotIndex} at timestamp ${timestamp}, block ${blockNumber}`);

  // Get all pool accounts with non-zero balance
  const poolAccounts = await context.db.sql.select().from(schema.PoolAccount).execute();

  // Get all pools
  const pools = await context.db.sql.select().from(schema.Pool).execute();

  // Save pool account snapshots
  for (const poolAccount of poolAccounts) {
    if (poolAccount.staked > 0n) {
      await context.db
        .insert(schema.PoolAccountSnapshot)
        .values({
          id: `${timestamp}-${poolAccount.id}`,
          snapshotTimestamp: timestamp,
          blockNumber,
          accountAddress: poolAccount.accountAddress,
          poolId: poolAccount.poolId,
          staked: poolAccount.staked,
          gauge: poolAccount.gauge,
        })
        .onConflictDoNothing();
    }
  }

  // Save pool snapshots
  for (const pool of pools) {
    await context.db
      .insert(schema.PoolSnapshot)
      .values({
        id: `${timestamp}-${pool.id}`,
        snapshotTimestamp: timestamp,
        blockNumber,
        poolId: pool.id,
        totalStaked: pool.totalStaked,
        totalSupply: pool.totalSupply,
        gauge: pool.gauge,
      })
      .onConflictDoNothing();
  }

  SNAPSHOTS[snapshotIndex].taken = true;
  console.log(
    `Snapshot #${snapshotIndex} completed: ${poolAccounts.length} accounts, ${pools.length} pools`
  );
}

// Booster: PoolAdded event
ponder.on(
  "Booster:PoolAdded",
  async ({
    event,
    context,
  }: {
    event: Event<"Booster:PoolAdded">;
    context: Context<"Booster:PoolAdded">;
  }) => {
    const poolId = event.args.pid.toString();

    // Create token entry
    await context.db
      .insert(schema.Token)
      .values({
        address: event.args.lpToken,
        name: "Unknown",
        symbol: "UNKNOWN",
        decimals: 18,
      })
      .onConflictDoNothing();

    // Create pool
    await context.db.insert(schema.Pool).values({
      id: poolId,
      lpToken: event.args.lpToken,
      gauge: event.args.gauge,
      rewardPool: event.args.rewardPool,
      totalSupply: 0n,
      totalStaked: 0n,
      isFactoryPool: true,
      startTime: Number(event.block.timestamp),
    });

    // Create factory pool data
    await context.db.insert(schema.FactoryPoolData).values({
      id: poolId,
      poolId: poolId,
      gauge: event.args.gauge,
      stash: event.args.stash,
      addedAt: Number(event.block.timestamp),
      isShutdown: false,
    });

    // Cache the mapping for fast lookup
    poolByRewardPool.set(event.args.rewardPool.toLowerCase(), poolId);
  }
);

// Booster: PoolShutdown event
ponder.on(
  "Booster:PoolShutdown",
  async ({
    event,
    context,
  }: {
    event: Event<"Booster:PoolShutdown">;
    context: Context<"Booster:PoolShutdown">;
  }) => {
    const poolId = event.args.poolId.toString();

    // Update factory pool data
    await context.db.update(schema.FactoryPoolData, { id: poolId }).set({ isShutdown: true });
  }
);

// BaseRewardPool: Transfer event
// Track all transfers including direct user-to-user transfers
ponder.on(
  "BaseRewardPool:Transfer",
  async ({
    event,
    context,
  }: {
    event: Event<"BaseRewardPool:Transfer">;
    context: Context<"BaseRewardPool:Transfer">;
  }) => {
    const from = event.args.from;
    const to = event.args.to;
    const amount = event.args.value;
    const timestamp = Number(event.block.timestamp);
    const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";
    const poolContractAddress = event.log.address.toLowerCase();

    // Skip transfers involving the pool contract itself as sender or receiver
    // The pool contract should not be tracked as a user account
    if (from.toLowerCase() === poolContractAddress || to.toLowerCase() === poolContractAddress) {
      console.log(
        `  ⚠️ Skipping transfer involving pool contract address ${event.log.address}, skipping transfer event.`
      );
      return;
    }

    // Fast lookup from cache
    const poolId = poolByRewardPool.get(poolContractAddress);

    if (!poolId) {
      // Pool hasn't been created yet via PoolAdded event, skip this transfer
      console.warn(
        `Warning: Pool ID not found for reward pool address ${event.log.address}, skipping transfer event.`
      );
      return;
    }

    // Handle transfer FROM user (decrease balance) or burn (from zero address)
    if (from !== ZERO_ADDRESS) {
      const fromPoolAccountId = `${poolId}-${from.toLowerCase()}`;

      await context.db
        .insert(schema.Account)
        .values({ address: from.toLowerCase() })
        .onConflictDoNothing();

      const fromPoolAccount = await context.db.find(schema.PoolAccount, { id: fromPoolAccountId });

      if (fromPoolAccount) {
        await context.db
          .update(schema.PoolAccount, { id: fromPoolAccountId })
          .set({ staked: fromPoolAccount.staked - amount });
      }
    }

    // Handle burn (to zero address) - decrease pool total
    if (to === ZERO_ADDRESS) {
      const pool = await context.db.find(schema.Pool, { id: poolId });
      if (pool) {
        await context.db.update(schema.Pool, { id: poolId }).set({
          totalStaked: pool.totalStaked - amount,
          totalSupply: pool.totalSupply - amount,
        });
      }
    }

    // Handle transfer TO user (increase balance) or mint (from zero address)
    if (to !== ZERO_ADDRESS) {
      const toPoolAccountId = `${poolId}-${to.toLowerCase()}`;

      await context.db
        .insert(schema.Account)
        .values({ address: to.toLowerCase() })
        .onConflictDoNothing();

      const pool = await context.db.find(schema.Pool, { id: poolId });

      await context.db
        .insert(schema.PoolAccount)
        .values({
          id: toPoolAccountId,
          accountAddress: to.toLowerCase(),
          poolId: poolId,
          staked: amount,
          gauge: pool?.gauge,
        })
        .onConflictDoUpdate((row: typeof schema.PoolAccount.$inferSelect) => ({
          staked: row.staked + amount,
        }));
    }

    // Handle mint (from zero address) - increase pool total
    if (from === ZERO_ADDRESS) {
      const pool = await context.db.find(schema.Pool, { id: poolId });
      if (pool) {
        await context.db.update(schema.Pool, { id: poolId }).set({
          totalStaked: pool.totalStaked + amount,
          totalSupply: pool.totalSupply + amount,
        });
      }
    }

    // Check if we need to take snapshots
    for (let i = 0; i < SNAPSHOTS.length; i++) {
      const snapshot = SNAPSHOTS[i];
      if (!snapshot.taken) {
        if (snapshot.block && event.block.number >= snapshot.block) {
          await takeSnapshot(context, i, timestamp, event.block.number);
        }
      }
    }
  }
);
