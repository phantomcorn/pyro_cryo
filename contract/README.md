# Getting started

Set your private key and rpc url using 
```
npx hardhat keystore set PYROCRYO_SEPOLIA_PRIVATE_KEY         
```
and 
```
npx hardhat keystore set PYROCRYO_SEPOLIA_RPC_URL        
```


# Deploying

Run
```
make deploy
```

We use hardhat scripts instead of ignition modules. The reason is because ignition doesn't fully support UUPS pattern. 

## Upgrading

1. Write the new version in `contracts/`.
   - Extend the previous one (`PaymentRailV3 is PaymentRailV2`). Any function you want to change must be `virtual override` in the previous version.
   - Add `/// @custom:oz-upgrades-from contracts/<Previous>.sol:<Previous>` above the contract.
   - Never reorder or remove storage variables. Only add new ones.
   - Override `version()` with a new number.
2. Run `npx hardhat test` until it passes.
3. Set the contract name in `scripts/upgrade.ts`:
   ```js
   const UPGRADE_CONTRACT = "PaymentRailV3"
   ```
4. Use the proxy **owner's** key (see Getting started) and make sure it has Sepolia ETH.
5. Run:
   ```
   make upgrade
   ```
   A successful upgrade prints the new `version()`.
6. Copy the printed implementation address into `impl` in `scripts/parameters.ts`.
7. If the EIP-712 domain or the `pay` ABI changed, release these together with the upgrade:
   - Backend: `APP_VERSION` in `Web3jClient.java` must equal the contract's `VERSION`.
   - Frontend: `templates/index.html` must import the new ABI and call `pay` by full signature, e.g. `pay((bytes32,address,uint256,address,uint256),bytes)`. `pay` is overloaded, so ethers v6 cannot pick it otherwise.
   - Build: run `npx hardhat compile` before building the Java app. `build.gradle` copies the ABI from `contract/artifacts`.

# FAQ

### In `PaymentRail`, I seperate owner and signer. Why not keep them the same?

Seperate security levels. Owner concerns with the upgrading of contracts whereas signer concerns with signing signatures. We need not mix the two up. Signer is more user-facing so chances of it being leaked is higher. Owner can swap out signer when this happens.

