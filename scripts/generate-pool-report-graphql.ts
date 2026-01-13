import { createWriteStream } from "fs";
import { resolve } from "path";

/**
 * BaseRewardPool Report Generator (GraphQL Version)
 *
 * Generates a CSV report with pool data by querying the local Ponder GraphQL server.
 *
 * Prerequisites:
 *   - Ponder server must be running at http://localhost:42069
 *
 * Usage:
 *   npx tsx scripts/generate-pool-report-graphql.ts
 *
 * Output: docs/pool-report-graphql-block-{blockNumber}.csv
 */

// Ponder GraphQL endpoint
const PONDER_GRAPHQL_URL = "http://localhost:42069";

// Target block for the report
const REPORT_BLOCK = 42953965n;

// BaseRewardPool addresses from config (we'll use these to filter)
const BASE_REWARD_POOLS = [
  "0x026d163c28cc7dbf57d6ed57f14208ee412ca526",
  "0x76757c8f977d2024aa9cf9485ad77ef57d7942dc",
  "0x0821ed041620b83b306ffac74df3fa855cede51a",
  "0xb26baaf9fb85e925a8a38ecbcffe1b23b199afd7",
  "0x7e6ccd111b56dd650af9d598e23f0cb0da7e59e7",
  "0x112ea63d3a70bb7926f95da81eadf71aba0f0955",
  "0xf4116f1be90057e6f85b0dcc14c47c84cc4575da",
  "0x14a81c9283cc16897daa3f466847baa260b770eb",
  "0xddb26f9864da5cf70c680942be91fc7e9aa2401c",
  "0x51867537e5532186e76ba5380235512a9a4ca52a",
  "0xde151980d461696543aa07a19bbe2603b20ecbae",
  "0x49aadc30b5ccc57bddd55ac8bd7d8db7cf1f2b8b",
  "0x750c5ed835d300d4ba5054cf2fad946f0a0df0cd",
  "0x85298595d4f6f8fa91f8658ba9c10f9a85b17f62",
  "0x7513105d6cf9d18756d95ded81d6d3f68db4b8da",
  "0x408883e983695dec78cf66480e6efef907a73c21",
  "0xfad4505c5bf3d3654ba7c97a0cea6e7b35882959",
  "0xd48c2a5d7c2ccf7f0abf3cc3696ddb081962ed25",
  "0x6869b960599a45396e67c086c6aa5123269291fa",
  "0x37748422f82b0c07ccbd40347abc1da55ac138a0",
  "0x13e5aa7310b17a8eaf233731de54eed95a72e57a",
  "0x198f9709870d061c40ed5c08b1b09093144dde2b",
  "0xf85896ccc6e199ac983227075a9fda9f76cbb7b6",
  "0x39fc1ea8f83af3bf7d0a43226987056987c162bd",
  "0x41faeaec99ca60cfc1ced927ca93f480f040325f",
  "0x4bdaaebd01fce060e0075bc577ed0d716c17bd32",
  "0x0992896c51bb543696bf63430de05461767ff106",
  "0x8f37b65a7d17295c1d9489da13100c4349af5d26",
  "0xfb7f44c0cc0d9f258641dfab5bb019112402efaa",
  "0xa5e570cd7dd3ca983fe6d8bc5fa282869b159ef9",
  "0x4acea385d20b276ce793e1671bcba5cd3d7a2f73",
  "0x8b59f9d4f24a266630756131fe62c3476886e496",
  "0x1a57f9b77f6d5342181eb8b6ad0ef5a921172fdf",
  "0x22fea9972ef027f6da55cb4c4da63af1b6e36a98",
  "0x237c69abec126bb86f9986f60344680788d96219",
  "0x02af6056e597624e522d54ef8b9a3b76318e0053",
];

interface PoolReportData {
  address: string;
  totalSupply: string;
  totalStaked: string;
  poolId: string;
  gauge: string;
  blockNumber: string;
}

interface PoolSnapshot {
  id: string;
  poolId: string;
  blockNumber: string;
  totalSupply: string;
  totalStaked: string;
  gauge: string | null;
}

interface Pool {
  id: string;
  rewardPool: string;
}

interface PoolSnapshotsResponse {
  data: {
    poolSnapshots: {
      items: PoolSnapshot[];
      pageInfo: {
        hasNextPage: boolean;
        endCursor: string | null;
      };
    };
  };
}

interface PoolsResponse {
  data: {
    pools: {
      items: Pool[];
      pageInfo: {
        hasNextPage: boolean;
        endCursor: string | null;
      };
    };
  };
}

async function queryPonderGraphQL(query: string): Promise<Record<string, unknown>> {
  const response = await fetch(PONDER_GRAPHQL_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query }),
  });

  if (!response.ok) {
    throw new Error(`GraphQL request failed: ${response.statusText}`);
  }

  return response.json();
}

async function getAllPools(): Promise<Pool[]> {
  const allPools: Pool[] = [];
  let hasNextPage = true;
  let cursor: string | null = null;
  const limit = 100;

  console.log("Fetching pools from Ponder GraphQL server...");

  while (hasNextPage) {
    const cursorQuery = cursor ? `, after: "${cursor}"` : "";
    const query = `
      query {
        pools(limit: ${limit}${cursorQuery}, orderBy: "id", orderDirection: "asc") {
          items {
            id
            rewardPool
          }
          pageInfo {
            hasNextPage
            endCursor
          }
        }
      }
    `;

    const response: PoolsResponse = await queryPonderGraphQL(query);
    const pools = response.data.pools.items;
    allPools.push(...pools);

    hasNextPage = response.data.pools.pageInfo.hasNextPage;
    cursor = response.data.pools.pageInfo.endCursor;

    console.log(`  Fetched ${pools.length} pools (total: ${allPools.length})...`);
  }

  return allPools;
}

async function getPoolSnapshots(): Promise<PoolSnapshot[]> {
  const allSnapshots: PoolSnapshot[] = [];
  let hasNextPage = true;
  let cursor: string | null = null;
  const limit = 100;

  console.log(`Fetching pool snapshots at block ${REPORT_BLOCK}...`);

  while (hasNextPage) {
    const cursorQuery = cursor ? `, after: "${cursor}"` : "";
    const query = `
      query {
        poolSnapshots(
          where: { blockNumber: "${REPORT_BLOCK}" }
          limit: ${limit}${cursorQuery}
          orderBy: "poolId"
          orderDirection: "asc"
        ) {
          items {
            id
            poolId
            blockNumber
            totalSupply
            totalStaked
            gauge
          }
          pageInfo {
            hasNextPage
            endCursor
          }
        }
      }
    `;

    const response: PoolSnapshotsResponse = await queryPonderGraphQL(query);
    const snapshots = response.data.poolSnapshots.items;
    allSnapshots.push(...snapshots);

    hasNextPage = response.data.poolSnapshots.pageInfo.hasNextPage;
    cursor = response.data.poolSnapshots.pageInfo.endCursor;

    console.log(`  Fetched ${snapshots.length} snapshots (total: ${allSnapshots.length})...`);
  }

  return allSnapshots;
}

async function generatePoolReport() {
  console.log(`Generating pool report from Ponder GraphQL at block ${REPORT_BLOCK}...`);
  console.log(`Connecting to: ${PONDER_GRAPHQL_URL}\n`);

  try {
    // Fetch all pools from Ponder to get rewardPool addresses
    const allPools = await getAllPools();

    // Create a mapping from poolId to rewardPool address
    const poolIdToRewardPool = new Map<string, string>();
    for (const pool of allPools) {
      poolIdToRewardPool.set(pool.id, pool.rewardPool.toLowerCase());
    }

    // Normalize addresses for comparison
    const baseRewardPoolsSet = new Set(BASE_REWARD_POOLS.map((addr) => addr.toLowerCase()));

    // Fetch snapshots at the target block
    const snapshots = await getPoolSnapshots();

    console.log(`\nTotal snapshots found: ${snapshots.length}`);

    // Filter snapshots to only include those with rewardPool addresses in our list
    const reportData: PoolReportData[] = snapshots
      .filter((snapshot) => {
        const rewardPoolAddr = poolIdToRewardPool.get(snapshot.poolId);
        return rewardPoolAddr && baseRewardPoolsSet.has(rewardPoolAddr);
      })
      .map((snapshot) => ({
        address: poolIdToRewardPool.get(snapshot.poolId)!,
        totalSupply: snapshot.totalStaked, // In BaseRewardPool, totalSupply() = totalStaked
        totalStaked: snapshot.totalStaked,
        poolId: snapshot.poolId,
        gauge: snapshot.gauge?.toLowerCase() || "",
        blockNumber: snapshot.blockNumber,
      }));

    console.log(`Found ${reportData.length} matching pools with snapshots`);

    // Sort by poolId (as number) for consistent ordering
    reportData.sort((a, b) => parseInt(a.poolId) - parseInt(b.poolId));

    // Generate CSV
    const csvFilePath = resolve(
      process.cwd(),
      `docs/pool-report-graphql-block-${REPORT_BLOCK}.csv`
    );
    const writeStream = createWriteStream(csvFilePath);

    console.log(`\nWriting CSV to: ${csvFilePath}`);

    // Write CSV header
    writeStream.write("address,totalSupply,totalStaked,poolId,gauge,blockNumber\n");

    // Write data rows
    for (const row of reportData) {
      writeStream.write(
        `${row.address},${row.totalSupply},${row.totalStaked},${row.poolId},${row.gauge},${row.blockNumber}\n`
      );
    }

    writeStream.end();

    // Wait for stream to finish
    await new Promise<void>((resolve, reject) => {
      writeStream.on("finish", resolve);
      writeStream.on("error", reject);
    });

    console.log(`\nReport generated: ${csvFilePath}`);
    console.log(`Total pools processed: ${reportData.length}`);

    // Show summary of pools with non-zero balances
    const nonZeroPools = reportData.filter((row) => BigInt(row.totalStaked) > 0n);
    console.log(`Pools with non-zero balance: ${nonZeroPools.length}`);

    return csvFilePath;
  } catch (error) {
    if (error instanceof Error && error.message.includes("fetch")) {
      console.error("\n✗ Error: Could not connect to Ponder GraphQL server.");
      console.error("  Make sure Ponder is running at http://localhost:42069");
      console.error("\n  Start Ponder with: pnpm dev\n");
    }
    throw error;
  }
}

// Run the report generation
generatePoolReport()
  .then((filePath) => {
    console.log(`\n✓ Success! Report saved to: ${filePath}`);
    process.exit(0);
  })
  .catch((error) => {
    console.error("\n✗ Error generating report:", error.message);
    process.exit(1);
  });
