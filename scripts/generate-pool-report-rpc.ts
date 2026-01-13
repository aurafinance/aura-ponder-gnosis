import { createWriteStream } from "fs";
import { resolve } from "path";
import { createPublicClient, http } from "viem";
import { gnosis } from "viem/chains";
import BaseRewardPoolAbi from "../abis/common/BaseRewardPool.json";
import { BoosterAbi } from "../abis/BoosterAbi";

/**
 * BaseRewardPool Report Generator
 *
 * Generates a CSV report with pool data at a specific block number.
 *
 * Usage:
 *   npx tsx scripts/generate-pool-report-rpc.ts
 *
 * To change the target block, modify REPORT_BLOCK below.
 * Output: pool-report-rpc-block-{REPORT_BLOCK}.csv
 */

// Target block for the report (change this to generate reports at different blocks)
const REPORT_BLOCK = 42953965n;

// Booster contract address on Gnosis
const BOOSTER_ADDRESS = "0x98Ef32edd24e2c92525E59afc4475C1242a30184";

// BaseRewardPool addresses from config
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
  totalSupply: bigint;
  totalStaked: bigint;
  poolId: string;
  gauge: string;
  blockNumber: bigint;
}

async function generatePoolReport() {
  console.log(`Generating pool report at block ${REPORT_BLOCK}...`);

  // Create RPC client for on-chain calls
  const client = createPublicClient({
    chain: gnosis,
    transport: http(process.env.PONDER_RPC_URL_100),
  });

  const reportData: PoolReportData[] = [];

  // For each BaseRewardPool address, fetch data
  for (const address of BASE_REWARD_POOLS) {
    console.log(`Fetching data for ${address}...`);

    try {
      // Call totalSupply and pid on-chain at the specific block
      const [totalSupply, poolId] = await Promise.all([
        client.readContract({
          address: address as `0x${string}`,
          abi: BaseRewardPoolAbi,
          functionName: "totalSupply",
          blockNumber: REPORT_BLOCK,
        }),
        client.readContract({
          address: address as `0x${string}`,
          abi: BaseRewardPoolAbi,
          functionName: "pid",
          blockNumber: REPORT_BLOCK,
        }),
      ]);

      // Fetch pool info from Booster to get gauge address
      const poolInfo = (await client.readContract({
        address: BOOSTER_ADDRESS as `0x${string}`,
        abi: BoosterAbi,
        functionName: "poolInfo",
        args: [poolId],
        blockNumber: REPORT_BLOCK,
      })) as unknown as [string, string, string, string, string, boolean];

      reportData.push({
        address: address.toLowerCase(),
        totalSupply: totalSupply as bigint,
        totalStaked: totalSupply as bigint, // totalSupply in BaseRewardPool = total staked
        poolId: (poolId as bigint).toString(),
        gauge: (poolInfo[2] as string).toLowerCase(), // gauge is the 3rd element in the tuple
        blockNumber: REPORT_BLOCK,
      });

      console.log(`  ✓ Pool ${poolId}: totalSupply = ${totalSupply}, gauge = ${poolInfo[2]}`);
    } catch (error) {
      console.error(`  ✗ Error fetching data for ${address}:`, error);
      // Continue with next pool
    }
  }

  // Generate CSV
  const csvFilePath = resolve(process.cwd(), `docs/pool-report-rpc-block-${REPORT_BLOCK}.csv`);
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

  return csvFilePath;
}

// Run the report generation
generatePoolReport()
  .then((filePath) => {
    console.log(`✓ Success! Report saved to: ${filePath}`);
    process.exit(0);
  })
  .catch((error) => {
    console.error("✗ Error generating report:", error);
    process.exit(1);
  });
