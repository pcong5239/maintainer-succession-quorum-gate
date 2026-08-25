# Deployment and Recovery

## PRE_DEPLOY manifest

- Network: GenLayer Studionet
- Chain ID: `61999` (`0xf22f`)
- RPC: `https://studio.genlayer.com/api`
- Explorer: `https://explorer-studio.genlayer.com`
- Contract: `MaintainerSuccessionQuorumGate`
- Classification: `UPGRADABLE`
- Constructor arguments: none
- Locked deployer/upgrader: `0x34b92E6553eaCA11A00A9d86d75d8a7881779D78`
- Linked contracts: none
- Contract address and deployment transaction: recorded after approved deployment
- Exact commit and source SHA-256: recorded in the PRE_DEPLOY review package and replaced here with the deployed values after deployment

The constructor registers the deployment sender in `gl.storage.Root.get().upgraders`. The public `upgrade(new_code)` method replaces Root Slot code. Every upgrade must preserve the existing storage-field order and types unless a separately reviewed migration plan is approved.

## Recovery limits

If Studio UI state is reset while Studionet state and the recorded account remain available, import the contract by address, load the exact recorded source, verify `get_upgraders()` and `get_code_hash()`, and only then continue or upgrade.

If the recorded Studio account becomes unavailable, the existing contract may remain readable but its upgrade authority is lost. Deploy a replacement from the recorded source and manifest, rerun live tests, and update every frontend and evidence link.

If Studionet state is reset, the prior address and state are not recoverable. Redeploy from the recorded source, rerun the complete live matrix, and update the frontend and release evidence. No private key, seed phrase, or credential belongs in this repository.

Before release, a separate test deployment must complete a safe upgrade rehearsal and prove authorized upgrade, unauthorized rejection, storage compatibility, source parity, finality, execution success, and authoritative readback.
