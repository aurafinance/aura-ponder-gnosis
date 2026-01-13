import { readFileSync } from "fs";
import { resolve } from "path";

/**
 * Report Validation Script
 *
 * Validates consistency between:
 * 1. Account balances sum vs pool total supply (GraphQL)
 * 2. Account balances sum vs pool total supply (RPC)
 * 3. Pool reports (GraphQL vs RPC)
 * 4. Account reports (GraphQL vs RPC)
 */

const BLOCK_NUMBER = "42953965";

interface PoolReportRow {
  address: string;
  totalSupply: bigint;
  totalStaked: bigint;
  poolId: string;
  gauge: string;
  blockNumber: string;
}

interface AccountReportRow {
  poolAddress: string;
  poolId: string;
  gauge: string;
  blockNumber: string;
  accountAddress: string;
  accountBalance: bigint;
}

function parsePoolReport(filePath: string): Map<string, PoolReportRow> {
  const content = readFileSync(filePath, "utf-8");
  const lines = content.trim().split("\n");
  const map = new Map<string, PoolReportRow>();

  for (let i = 1; i < lines.length; i++) {
    const [address, totalSupply, totalStaked, poolId, gauge, blockNumber] = lines[i].split(",");
    map.set(poolId, {
      address: address.toLowerCase(),
      totalSupply: BigInt(totalSupply),
      totalStaked: BigInt(totalStaked),
      poolId,
      gauge: gauge.toLowerCase(),
      blockNumber,
    });
  }

  return map;
}

function parseAccountReport(filePath: string): AccountReportRow[] {
  const content = readFileSync(filePath, "utf-8");
  const lines = content.trim().split("\n");
  const rows: AccountReportRow[] = [];

  for (let i = 1; i < lines.length; i++) {
    const [poolAddress, poolId, gauge, blockNumber, accountAddress, accountBalance] =
      lines[i].split(",");
    rows.push({
      poolAddress: poolAddress.toLowerCase(),
      poolId,
      gauge: gauge.toLowerCase(),
      blockNumber,
      accountAddress: accountAddress.toLowerCase(),
      accountBalance: BigInt(accountBalance),
    });
  }

  return rows;
}

function sumAccountBalancesByPool(accounts: AccountReportRow[]): Map<string, bigint> {
  const sums = new Map<string, bigint>();

  for (const account of accounts) {
    const current = sums.get(account.poolId) || 0n;
    sums.set(account.poolId, current + account.accountBalance);
  }

  return sums;
}

console.log("=".repeat(80));
console.log("REPORT VALIDATION ANALYSIS");
console.log("=".repeat(80));
console.log();

// Load all reports
const poolReportGraphQL = parsePoolReport(
  resolve(process.cwd(), `docs/pool-report-graphql-block-${BLOCK_NUMBER}.csv`)
);
const poolReportRPC = parsePoolReport(
  resolve(process.cwd(), `docs/pool-report-rpc-block-${BLOCK_NUMBER}.csv`)
);
const accountReportGraphQL = parseAccountReport(
  resolve(process.cwd(), `docs/pool-accounts-report-graphql-block-${BLOCK_NUMBER}.csv`)
);
const accountReportRPC = parseAccountReport(
  resolve(process.cwd(), `docs/pool-accounts-report-rpc-block-${BLOCK_NUMBER}.csv`)
);

// ============================================================================
// 1. GRAPHQL: Sum account balances vs pool total supply
// ============================================================================
console.log("1. GraphQL Reports: Account Balances Sum vs Pool Total Supply");
console.log("-".repeat(80));

const graphqlAccountSums = sumAccountBalancesByPool(accountReportGraphQL);
let graphqlMismatches = 0;

for (const [poolId, poolData] of poolReportGraphQL) {
  const accountSum = graphqlAccountSums.get(poolId) || 0n;
  const totalSupply = poolData.totalSupply;
  const delta = totalSupply - accountSum;

  if (delta !== 0n) {
    graphqlMismatches++;
    console.log(`\n  Pool ${poolId} (${poolData.address}):`);
    console.log(`    Total Supply:      ${totalSupply.toString()}`);
    console.log(`    Accounts Sum:      ${accountSum.toString()}`);
    console.log(`    Delta:             ${delta.toString()} (${delta > 0n ? "+" : ""}${delta})`);
  }
}

if (graphqlMismatches === 0) {
  console.log("\n  ✓ All pools match! Account balances sum equals total supply for all pools.");
} else {
  console.log(`\n  ✗ Found ${graphqlMismatches} pool(s) with mismatches.`);
}

console.log();
console.log("=".repeat(80));
console.log();

// ============================================================================
// 2. RPC: Sum account balances vs pool total supply
// ============================================================================
console.log("2. RPC Reports: Account Balances Sum vs Pool Total Supply");
console.log("-".repeat(80));

const rpcAccountSums = sumAccountBalancesByPool(accountReportRPC);
let rpcMismatches = 0;

for (const [poolId, poolData] of poolReportRPC) {
  const accountSum = rpcAccountSums.get(poolId) || 0n;
  const totalSupply = poolData.totalSupply;
  const delta = totalSupply - accountSum;

  if (delta !== 0n) {
    rpcMismatches++;
    console.log(`\n  Pool ${poolId} (${poolData.address}):`);
    console.log(`    Total Supply:      ${totalSupply.toString()}`);
    console.log(`    Accounts Sum:      ${accountSum.toString()}`);
    console.log(`    Delta:             ${delta.toString()} (${delta > 0n ? "+" : ""}${delta})`);
  }
}

if (rpcMismatches === 0) {
  console.log("\n  ✓ All pools match! Account balances sum equals total supply for all pools.");
} else {
  console.log(`\n  ✗ Found ${rpcMismatches} pool(s) with mismatches.`);
}

console.log();
console.log("=".repeat(80));
console.log();

// ============================================================================
// 3. Compare Pool Reports: GraphQL vs RPC
// ============================================================================
console.log("3. Pool Reports Comparison: GraphQL vs RPC");
console.log("-".repeat(80));

let poolReportMismatches = 0;

for (const [poolId, graphqlData] of poolReportGraphQL) {
  const rpcData = poolReportRPC.get(poolId);

  if (!rpcData) {
    poolReportMismatches++;
    console.log(`\n  Pool ${poolId}: Missing in RPC report!`);
    continue;
  }

  const supplyDelta = graphqlData.totalSupply - rpcData.totalSupply;
  const stakedDelta = graphqlData.totalStaked - rpcData.totalStaked;

  if (supplyDelta !== 0n || stakedDelta !== 0n) {
    poolReportMismatches++;
    console.log(`\n  Pool ${poolId} (${graphqlData.address}):`);

    if (supplyDelta !== 0n) {
      console.log(`    Total Supply:`);
      console.log(`      GraphQL:  ${graphqlData.totalSupply.toString()}`);
      console.log(`      RPC:      ${rpcData.totalSupply.toString()}`);
      console.log(
        `      Delta:    ${supplyDelta.toString()} (${supplyDelta > 0n ? "GraphQL higher" : "RPC higher"})`
      );
    }

    if (stakedDelta !== 0n) {
      console.log(`    Total Staked:`);
      console.log(`      GraphQL:  ${graphqlData.totalStaked.toString()}`);
      console.log(`      RPC:      ${rpcData.totalStaked.toString()}`);
      console.log(
        `      Delta:    ${stakedDelta.toString()} (${stakedDelta > 0n ? "GraphQL higher" : "RPC higher"})`
      );
    }
  }
}

if (poolReportMismatches === 0) {
  console.log("\n  ✓ All pools match! GraphQL and RPC pool reports are identical.");
} else {
  console.log(`\n  ✗ Found ${poolReportMismatches} pool(s) with mismatches.`);
}

console.log();
console.log("=".repeat(80));
console.log();

// ============================================================================
// 4. Compare Account Reports: GraphQL vs RPC
// ============================================================================
console.log("4. Account Reports Comparison: GraphQL vs RPC");
console.log("-".repeat(80));

// Create maps for easy lookup
const graphqlAccountMap = new Map<string, bigint>();
const rpcAccountMap = new Map<string, bigint>();

for (const account of accountReportGraphQL) {
  const key = `${account.poolId}-${account.accountAddress}`;
  graphqlAccountMap.set(key, account.accountBalance);
}

for (const account of accountReportRPC) {
  const key = `${account.poolId}-${account.accountAddress}`;
  rpcAccountMap.set(key, account.accountBalance);
}

// Find accounts only in GraphQL
const onlyInGraphQL = new Set<string>();
for (const key of graphqlAccountMap.keys()) {
  if (!rpcAccountMap.has(key)) {
    onlyInGraphQL.add(key);
  }
}

// Find accounts only in RPC
const onlyInRPC = new Set<string>();
for (const key of rpcAccountMap.keys()) {
  if (!graphqlAccountMap.has(key)) {
    onlyInRPC.add(key);
  }
}

// Find accounts with different balances
const differentBalances: { key: string; graphql: bigint; rpc: bigint; delta: bigint }[] = [];
for (const [key, graphqlBalance] of graphqlAccountMap) {
  const rpcBalance = rpcAccountMap.get(key);
  if (rpcBalance !== undefined && graphqlBalance !== rpcBalance) {
    differentBalances.push({
      key,
      graphql: graphqlBalance,
      rpc: rpcBalance,
      delta: graphqlBalance - rpcBalance,
    });
  }
}

console.log(`\n  GraphQL report: ${accountReportGraphQL.length} accounts`);
console.log(`  RPC report:     ${accountReportRPC.length} accounts`);
console.log();

if (onlyInGraphQL.size > 0) {
  console.log(`  Accounts only in GraphQL: ${onlyInGraphQL.size}`);
  const samples = Array.from(onlyInGraphQL).slice(0, 10);
  for (const key of samples) {
    const [poolId, address] = key.split("-");
    console.log(`    Pool ${poolId}: ${address} (balance: ${graphqlAccountMap.get(key)})`);
  }
  if (onlyInGraphQL.size > 10) {
    console.log(`    ... and ${onlyInGraphQL.size - 10} more`);
  }
  console.log();
}

if (onlyInRPC.size > 0) {
  console.log(`  Accounts only in RPC: ${onlyInRPC.size}`);
  const samples = Array.from(onlyInRPC).slice(0, 10);
  for (const key of samples) {
    const [poolId, address] = key.split("-");
    console.log(`    Pool ${poolId}: ${address} (balance: ${rpcAccountMap.get(key)})`);
  }
  if (onlyInRPC.size > 10) {
    console.log(`    ... and ${onlyInRPC.size - 10} more`);
  }
  console.log();
}

if (differentBalances.length > 0) {
  console.log(`  Accounts with different balances: ${differentBalances.length}`);
  const samples = differentBalances.slice(0, 10);
  for (const item of samples) {
    const [poolId, address] = item.key.split("-");
    console.log(`    Pool ${poolId}: ${address}`);
    console.log(`      GraphQL: ${item.graphql.toString()}`);
    console.log(`      RPC:     ${item.rpc.toString()}`);
    console.log(`      Delta:   ${item.delta.toString()}`);
  }
  if (differentBalances.length > 10) {
    console.log(`    ... and ${differentBalances.length - 10} more`);
  }
  console.log();
}

if (onlyInGraphQL.size === 0 && onlyInRPC.size === 0 && differentBalances.length === 0) {
  console.log("  ✓ All accounts match! GraphQL and RPC account reports are identical.");
} else {
  console.log(`  ✗ Found discrepancies between GraphQL and RPC account reports.`);
}

console.log();
console.log("=".repeat(80));
console.log();

// ============================================================================
// SUMMARY
// ============================================================================
console.log("SUMMARY");
console.log("-".repeat(80));
console.log();
console.log(`  GraphQL Internal Consistency: ${graphqlMismatches === 0 ? "✓ PASS" : "✗ FAIL"}`);
console.log(`  RPC Internal Consistency:     ${rpcMismatches === 0 ? "✓ PASS" : "✗ FAIL"}`);
console.log(`  Pool Reports Match:           ${poolReportMismatches === 0 ? "✓ PASS" : "✗ FAIL"}`);
console.log(
  `  Account Reports Match:        ${onlyInGraphQL.size === 0 && onlyInRPC.size === 0 && differentBalances.length === 0 ? "✓ PASS" : "✗ FAIL"}`
);
console.log();
console.log("=".repeat(80));
