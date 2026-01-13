# BaseRewardPool Report Generator

## Overview

This project includes two scripts to generate CSV reports containing detailed information about BaseRewardPools at a specific block number on the Gnosis chain:

1. **RPC Version** (`generate-pool-report.ts`) - Queries on-chain data directly via RPC calls
2. **GraphQL Version** (`generate-pool-report-graphql.ts`) - Queries data from the local Ponder GraphQL server

Both scripts produce reports with the same structure and fields.

## Generated Report

The scripts produce a CSV file with the following columns:

- **address**: The BaseRewardPool contract address
- **totalSupply**: Total supply of reward tokens in the pool
- **totalStaked**: Total amount staked (same as totalSupply for BaseRewardPools)
- **poolId**: The pool ID from the Booster contract
- **gauge**: The gauge address associated with the pool
- **blockNumber**: The block number at which the data was captured

## Method 1: RPC Version

### Prerequisites

1. Ensure you have the `PONDER_RPC_URL_100` environment variable set with a Gnosis RPC endpoint
2. Install dependencies: `pnpm install`

### Running the Script

```bash
# Generate report at block 42953965 (default)
npx tsx scripts/generate-pool-report.ts
```

### How It Works

- Queries `totalSupply()` and `pid()` directly from BaseRewardPool contracts
- Fetches `poolInfo()` from the Booster contract to get gauge addresses
- Makes direct RPC calls at the specified block number
- Output: `docs/pool-report-rpc-block-{blockNumber}.csv`

### Advantages

- **Precise historical data**: Queries exact on-chain state at any block
- **No indexer required**: Works independently of Ponder
- **Flexible**: Can query any block number with archive node access

## Method 2: GraphQL Version

### Prerequisites

1. Ponder server must be running at `http://localhost:42069`
2. Install dependencies: `pnpm install`

### Running the Script

```bash
# Start Ponder (if not already running)
pnpm dev

# In another terminal, generate the report
npx tsx scripts/generate-pool-report-graphql.ts
```

### How It Works

- Queries the `poolSnapshots` table from Ponder's GraphQL API
- Uses snapshot data captured at block 42953965
- Fetches pool metadata to map poolId to rewardPool addresses
- Output: `docs/pool-report-graphql-block-{blockNumber}.csv`

### Advantages

- **Fast**: No RPC calls needed, queries local database
- **Efficient**: Single GraphQL query fetches all data
- **Indexed data**: Leverages Ponder's indexed blockchain data
- **On-demand**: Can generate reports anytime without RPC rate limits

## Customizing the Block Number

### For RPC Version

To generate a report at a different block, edit the `REPORT_BLOCK` constant in `generate-pool-report.ts`:

```typescript
const REPORT_BLOCK = 42953965n; // Change this value
```

### For GraphQL Version

To generate a report at a different block:

1. Ensure snapshots exist at that block in Ponder (check `src/index.ts` SNAPSHOTS array)
2. Edit the `REPORT_BLOCK` constant in `generate-pool-report-graphql.ts`:

```typescript
const REPORT_BLOCK = 42953965n; // Change this value
```

Note: The GraphQL version requires that Ponder has taken a snapshot at the desired block.

## Output Files

Both scripts save their output to the `docs/` folder:

- **RPC Version**: `docs/pool-report-rpc-block-{blockNumber}.csv`
- **GraphQL Version**: `docs/pool-report-graphql-block-{blockNumber}.csv`

## BaseRewardPool Addresses

Both scripts query the following 36 BaseRewardPool addresses from the Ponder configuration:

```
0x026d163c28cc7dbf57d6ed57f14208ee412ca526
0x76757c8f977d2024aa9cf9485ad77ef57d7942dc
0x0821ed041620b83b306ffac74df3fa855cede51a
... (see ponder.config.ts for full list)
```

## Technical Details

### RPC Version Data Sources

1. **BaseRewardPool Contracts**: Queries `totalSupply()` and `pid()` functions at specific block
2. **Booster Contract**: Queries `poolInfo(poolId)` to retrieve gauge addresses

### GraphQL Version Data Sources

1. **Ponder PoolSnapshot Table**: Queries snapshot data at the specific block
2. **Ponder Pool Table**: Maps poolId to rewardPool addresses

### Block Number

Both reports use data at block `42953965` by default. This ensures data consistency and reproducibility.

### Error Handling

**RPC Version**: If a pool fails to fetch data, the script logs the error and continues processing the remaining pools.

**GraphQL Version**: If the Ponder server is not running, the script provides helpful instructions to start it.

## Reproducibility

### RPC Version

1. Ensure you have access to a Gnosis archive node (via `PONDER_RPC_URL_100`)
2. Run the script with the same `REPORT_BLOCK` value
3. The output should be identical as it queries immutable historical blockchain data

### GraphQL Version

1. Ensure Ponder has indexed up to the target block and taken snapshots
2. Run the Ponder server: `pnpm dev`
3. Run the script with the same `REPORT_BLOCK` value
4. Results will match the snapshot data stored in Ponder's database

## Comparison of Methods

| Feature          | RPC Version                    | GraphQL Version                  |
| ---------------- | ------------------------------ | -------------------------------- |
| **Speed**        | Slower (36 RPC calls)          | Faster (1-2 GraphQL queries)     |
| **Dependencies** | Archive RPC node               | Running Ponder server            |
| **Flexibility**  | Any block with archive node    | Blocks with snapshots only       |
| **Accuracy**     | Exact on-chain state           | Snapshot state (slight variance) |
| **Rate Limits**  | Subject to RPC limits          | No limits (local query)          |
| **Best For**     | Historical analysis, any block | Quick reports from indexed data  |

## Example CSV Output

```csv
address,totalSupply,totalStaked,poolId,gauge,blockNumber
0x026d163c28cc7dbf57d6ed57f14208ee412ca526,128042725482143208455,128042725482143208455,0,0x27519f69b2ac912aeb6fe066180fb25a17c71755,42953965
0x76757c8f977d2024aa9cf9485ad77ef57d7942dc,0,0,1,0xde3b7ec86b67b05d312ac8fd935b6f59836f2c41,42953965
...
```

## Notes

- **totalSupply = totalStaked**: In BaseRewardPool contracts, the `totalSupply()` represents the total staked amount
- **Pool IDs**: May not be sequential due to how pools were added to the Booster contract
- **Zero Balances**: Some pools may have zero totalSupply if no tokens are staked at that block
