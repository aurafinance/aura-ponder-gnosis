import { createWriteStream } from "fs";
import { readFileSync } from "fs";
import { resolve } from "path";
import { createPublicClient, http } from "viem";
import { gnosis } from "viem/chains";
import BaseRewardPoolAbi from "../abis/common/BaseRewardPool.json";
import { BoosterAbi } from "../abis/BoosterAbi";

/**
 * BaseRewardPool Account Balances Report Generator (RPC Version)
 *
 * Generates a CSV report with individual account balances per pool by querying
 * on-chain data via RPC calls at a specific block.
 *
 * Prerequisites:
 *   - PONDER_RPC_URL_100 environment variable set with Gnosis RPC endpoint
 *   - Reference CSV file from GraphQL version to get account addresses
 *
 * Usage:
 *   npx tsx scripts/generate-pool-accounts-report-rpc.ts
 *
 * Output: docs/pool-accounts-report-rpc-block-{blockNumber}.csv
 */

// Target block for the report
const REPORT_BLOCK = 42953965n;

// Booster contract address on Gnosis
const BOOSTER_ADDRESS = "0x98Ef32edd24e2c92525E59afc4475C1242a30184";

// Rate limiting configuration
const BATCH_SIZE = 10; // Process 10 accounts at a time
const BATCH_DELAY_MS = 2000; // Wait 2 seconds between batches
const RETRY_DELAY_MS = 5000; // Wait 5 seconds before retrying on error
const MAX_RETRIES = 3; // Maximum number of retries per call

// Helper function to sleep
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

interface AccountReportData {
  poolAddress: string;
  poolId: string;
  gauge: string;
  blockNumber: bigint;
  accountAddress: string;
  accountBalance: bigint;
}

interface PoolAccountPair {
  poolAddress: string;
  accountAddress: string;
}

// Read the GraphQL report to extract pool and account addresses
function readReferenceData(): PoolAccountPair[] {
  const csvPath = resolve(process.cwd(), "docs/pool-accounts-report-graphql-block-42953965.csv");

  try {
    const csvContent = readFileSync(csvPath, "utf-8");
    const lines = csvContent.split("\n").slice(1); // Skip header

    const pairs: PoolAccountPair[] = [];
    for (const line of lines) {
      if (line.trim()) {
        const [poolAddress, , , , accountAddress] = line.split(",");
        if (poolAddress && accountAddress) {
          pairs.push({
            poolAddress: poolAddress.trim().toLowerCase(),
            accountAddress: accountAddress.trim().toLowerCase(),
          });
        }
      }
    }

    return pairs;
  } catch (error) {
    console.error(`Error reading reference CSV: ${error}`);
    throw error;
  }
}

async function generatePoolAccountsReportRPC() {
  console.log(`Generating pool accounts report via RPC at block ${REPORT_BLOCK}...`);
  console.log(`Reading reference data from GraphQL report...\n`);

  // Read reference data
  const accountPairs = readReferenceData();
  console.log(`Found ${accountPairs.length} account records to verify\n`);

  // Create RPC client for on-chain calls
  const client = createPublicClient({
    chain: gnosis,
    transport: http(process.env.PONDER_RPC_URL_100),
  });

  const reportData: AccountReportData[] = [];
  const poolCache = new Map<string, { poolId: string; gauge: string }>();

  // Helper function to fetch account data with retry logic
  async function fetchAccountData(
    pair: PoolAccountPair,
    retries = 0
  ): Promise<AccountReportData | null> {
    try {
      // Get poolId and gauge (cache to avoid repeated calls)
      let poolInfo = poolCache.get(pair.poolAddress);

      if (!poolInfo) {
        const [poolId] = await Promise.all([
          client.readContract({
            address: pair.poolAddress as `0x${string}`,
            abi: BaseRewardPoolAbi,
            functionName: "pid",
            blockNumber: REPORT_BLOCK,
          }),
        ]);

        // Fetch pool info from Booster to get gauge address
        const boosterPoolInfo = (await client.readContract({
          address: BOOSTER_ADDRESS as `0x${string}`,
          abi: BoosterAbi,
          functionName: "poolInfo",
          args: [poolId as bigint],
          blockNumber: REPORT_BLOCK,
        })) as unknown as [string, string, string, string, string, boolean];

        poolInfo = {
          poolId: (poolId as bigint).toString(),
          gauge: (boosterPoolInfo[2] as string).toLowerCase(),
        };

        poolCache.set(pair.poolAddress, poolInfo);
      }

      // Get account balance at the specific block
      const balance = (await client.readContract({
        address: pair.poolAddress as `0x${string}`,
        abi: BaseRewardPoolAbi,
        functionName: "balanceOf",
        args: [pair.accountAddress as `0x${string}`],
        blockNumber: REPORT_BLOCK,
      })) as bigint;

      // Only return accounts with non-zero balance
      if (balance > 0n) {
        return {
          poolAddress: pair.poolAddress,
          poolId: poolInfo.poolId,
          gauge: poolInfo.gauge,
          blockNumber: REPORT_BLOCK,
          accountAddress: pair.accountAddress,
          accountBalance: balance,
        };
      }
      return null;
    } catch (error: unknown) {
      // Check if it's a rate limit error (429)
      if (error instanceof Error && error.message?.includes("429") && retries < MAX_RETRIES) {
        console.log(
          `  ⏸ Rate limit hit, waiting ${RETRY_DELAY_MS}ms before retry ${retries + 1}/${MAX_RETRIES}...`
        );
        await sleep(RETRY_DELAY_MS);
        return fetchAccountData(pair, retries + 1);
      }

      console.error(
        `  ✗ Error fetching data for ${pair.accountAddress} in pool ${pair.poolAddress}: ${error.message}`
      );
      return null;
    }
  }

  // Process accounts in batches with throttling
  let processed = 0;
  for (let i = 0; i < accountPairs.length; i += BATCH_SIZE) {
    const batch = accountPairs.slice(i, i + BATCH_SIZE);
    const batchNumber = Math.floor(i / BATCH_SIZE) + 1;
    const totalBatches = Math.ceil(accountPairs.length / BATCH_SIZE);

    console.log(
      `Processing batch ${batchNumber}/${totalBatches} (${i + 1}-${Math.min(i + BATCH_SIZE, accountPairs.length)}/${accountPairs.length} accounts)...`
    );

    // Process batch with sequential calls to avoid overwhelming the RPC
    for (const pair of batch) {
      const result = await fetchAccountData(pair);
      if (result) {
        reportData.push(result);
      }
      processed++;

      // Small delay between individual calls within a batch
      if (processed % BATCH_SIZE !== 0) {
        await sleep(100); // 100ms between calls within batch
      }
    }

    // Delay between batches (except for the last batch)
    if (i + BATCH_SIZE < accountPairs.length) {
      console.log(`  ⏸ Waiting ${BATCH_DELAY_MS}ms before next batch...`);
      await sleep(BATCH_DELAY_MS);
    }
  }

  console.log(`\nSuccessfully processed ${reportData.length} accounts with non-zero balances`);

  // Sort by poolId (as number) ascending, then by account address
  reportData.sort((a, b) => {
    const poolCompare = parseInt(a.poolId) - parseInt(b.poolId);
    if (poolCompare !== 0) return poolCompare;
    return a.accountAddress.localeCompare(b.accountAddress);
  });

  // Generate CSV
  const csvFilePath = resolve(
    process.cwd(),
    `docs/pool-accounts-report-rpc-block-${REPORT_BLOCK}.csv`
  );
  const writeStream = createWriteStream(csvFilePath);

  console.log(`\nWriting CSV to: ${csvFilePath}`);

  // Write CSV header
  writeStream.write("poolAddress,poolId,gauge,blockNumber,accountAddress,accountBalance\n");

  // Write data rows
  for (const row of reportData) {
    writeStream.write(
      `${row.poolAddress},${row.poolId},${row.gauge},${row.blockNumber},${row.accountAddress},${row.accountBalance}\n`
    );
  }

  writeStream.end();

  // Wait for stream to finish
  await new Promise<void>((resolve, reject) => {
    writeStream.on("finish", resolve);
    writeStream.on("error", reject);
  });

  console.log(`\nReport generated: ${csvFilePath}`);
  console.log(`Total accounts processed: ${reportData.length}`);

  // Show summary by pool
  const accountsByPool = new Map<string, number>();
  for (const row of reportData) {
    accountsByPool.set(row.poolId, (accountsByPool.get(row.poolId) || 0) + 1);
  }
  console.log(`\nAccounts per pool:`);
  const sortedPoolIds = Array.from(accountsByPool.keys()).sort((a, b) => parseInt(a) - parseInt(b));
  for (const poolId of sortedPoolIds) {
    console.log(`  Pool ${poolId}: ${accountsByPool.get(poolId)} accounts`);
  }

  return csvFilePath;
}

// Run the report generation
generatePoolAccountsReportRPC()
  .then((filePath) => {
    console.log(`\n✓ Success! Report saved to: ${filePath}`);
    process.exit(0);
  })
  .catch((error) => {
    console.error("\n✗ Error generating report:", error.message);
    process.exit(1);
  });
