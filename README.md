# Aura Ponder

A high-performance indexer for Aura Finance on Gnosis Chain using [Ponder](https://ponder.sh).

## Features

- 🚀 **High Performance**: 3-4x faster than The Graph (30min-2hr vs 4-12hr for full sync)
- 📊 **Comprehensive Tracking**: Monitors pools, stakes, rewards, and transfers
- 🔄 **Real-time Updates**: Hot reload in development mode
- 🐘 **PostgreSQL Support**: Optional database backend for production
- 🐳 **Docker Ready**: Includes docker-compose for easy deployment
- 📈 **GraphQL API**: Powerful querying with Ponder's built-in GraphQL server

## Prerequisites

- **Node.js**: v18 or higher
- **pnpm**: v8 or higher (specified: 10.14.0)
- **PostgreSQL**: (optional) for production deployments
- **RPC Access**: Gnosis Chain RPC endpoint

## Setup

1. Install dependencies:

```bash
pnpm install
```

2. Create `.env` file:

```bash
cp .env.example .env
```

3. Update `.env` with your RPC URL:

```bash
PONDER_RPC_URL_100=https://rpc.gnosischain.com
```

## Development

Run the indexer in development mode:

```bash
pnpm dev
```

This will:

- Start indexing from the configured start blocks
- Watch for file changes and hot reload
- Serve the GraphQL API at http://localhost:42069/graphql

## Production

Build and start in production mode:

```bash
pnpm start
```

Serve the GraphQL API without indexing:

```bash
pnpm serve
```

## Schema

The schema tracks:

- **Accounts**: User addresses
- **Tokens**: ERC20 tokens (LP tokens, reward tokens)
- **Pools**: Aura pools with gauge and reward info
- **PoolAccounts**: User stakes in pools
- **Global**: Protocol-wide stats (total pools, AURA supply)
- **Transactions**: Stake and withdraw events
- **ExtraRewards**: Additional reward distributions

## Contracts Tracked

- **Booster** (29283292): Main pool management contract
- **AuraToken** (29283285): AURA token transfers
- **StashRewardDistro** (32450413): Extra reward distributions

## GraphQL Queries

Example queries at http://localhost:42069/graphql:

```graphql
# Get all pools
{
  pools {
    items {
      id
      lpToken
      totalSupply
      shutdown
    }
  }
}

# Get pool accounts
{
  poolAccounts(where: { staked_gt: "0" }) {
    items {
      id
      accountAddress
      staked
      pool {
        lpToken
      }
    }
  }
}

# Get global stats
{
  global(id: "global") {
    poolsCount
    auraTotalSupply
  }
}
```

## Performance

Expected sync times for Gnosis (~5-6M blocks):

- Development (with cache): 30min - 2hr
- Cold start: 1-4hr

This is significantly faster than The Graph (4-12hr).

## Docker Deployment

Start PostgreSQL using Docker:

```bash
docker-compose up -d
```

The PostgreSQL database will be available at `localhost:5432` with credentials defined in [docker-compose.yml](docker-compose.yml).

## Scripts

The [scripts/](scripts/) folder contains utility tools for validation and reporting:

- `check-pool-self-balance.ts` - Verify pool self-balances
- `check-single-balance.ts` - Check individual account balance
- `debug-pool-self-balances.ts` - Debug pool balance issues
- `generate-pool-accounts-report-graphql.ts` - Generate account reports via GraphQL
- `generate-pool-accounts-report-rpc.ts` - Generate account reports via RPC
- `generate-pool-report-graphql.ts` - Generate pool reports via GraphQL
- `generate-pool-report-rpc.ts` - Generate pool reports via RPC
- `get-reward-pools.ts` - List all reward pools
- `validate-reports.ts` - Compare and validate reports

See [scripts/README-pool-report.md](scripts/README-pool-report.md) for detailed usage.

## Code Quality

Lint and format your code:

```bash
# Run linter
pnpm lint

# Fix linting issues
pnpm lint:fix

# Format code
pnpm format

# Check formatting
pnpm format:check
```

## Documentation

- [SCHEMA.md](SCHEMA.md) - Detailed schema documentation
- [BALANCE_TRACKING.md](BALANCE_TRACKING.md) - Balance tracking implementation details
- [scripts/README-pool-report.md](scripts/README-pool-report.md) - Reporting tools guide

## License

ISC
