import { createPublicClient, http } from "viem";
import { gnosis } from "viem/chains";

const BaseRewardPoolAbi = [
  {
    inputs: [{ name: "account", type: "address" }],
    name: "balanceOf",
    outputs: [{ name: "", type: "uint256" }],
    stateMutability: "view",
    type: "function",
  },
] as const;

const client = createPublicClient({
  chain: gnosis,
  transport: http(process.env.PONDER_RPC_URL_100),
});

const poolAddress = "0x026d163c28cc7dbf57d6ed57f14208ee412ca526"; // Pool 0
const accountAddress = "0xFDd882b8d75e32Aac06EDC0fE577eDD8039bcd8C";
const blockNumber = 42953965n;

async function checkBalance() {
  console.log(
    `Checking balance for ${accountAddress} in pool ${poolAddress} at block ${blockNumber}...`
  );

  const balance = await client.readContract({
    address: poolAddress as `0x${string}`,
    abi: BaseRewardPoolAbi,
    functionName: "balanceOf",
    args: [accountAddress as `0x${string}`],
    blockNumber,
  });

  console.log(`Balance: ${balance.toString()}`);
}

checkBalance();
