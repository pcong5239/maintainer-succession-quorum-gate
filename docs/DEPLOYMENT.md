# Deployment and Recovery

## Historical PRE_DEPLOY manifest

This manifest records the source that was approved and deployed before the policy-semantics correction. Its deployment receipts remain historical evidence; the approval is invalidated for any new deployment because the contract source has changed.

- Network: GenLayer Studionet
- Chain ID: `61999` (`0xf22f`)
- RPC: `https://studio.genlayer.com/api`
- Explorer: `https://explorer-studio.genlayer.com`
- Contract: `MaintainerSuccessionQuorumGate`
- Classification: `UPGRADABLE`
- Constructor arguments: none
- Locked deployer/upgrader: `0x34b92E6553eaCA11A00A9d86d75d8a7881779D78`
- Linked contracts: none
- Exact PRE_DEPLOY-approved source revision: `e5e9c9f28283126f9dd8b77b5d34ac84d5a3300a`
- Contract source SHA-256: `ded9bec229e9fc635cb47b8b1ab09e37b69ca7d15b410efd95eed78cc2a227bd`
- Replacement contract address: `0xdBaCfc7CBefba1f56a09db99205319142B1A2206`
- Deployment transaction: `0x6ba54b428d89a03b5709c7beb47e2d4c047f294a22ad8dbe1df9f490a20cca0e`
- Explorer: `https://explorer-studio.genlayer.com/address/0xdBaCfc7CBefba1f56a09db99205319142B1A2206`
- Studio/Explorer deployment status: `FINALIZED`; Explorer reports execution `SUCCESS` and `Accepted`.
- Explorer deployed-source SHA-256: `ded9bec229e9fc635cb47b8b1ab09e37b69ca7d15b410efd95eed78cc2a227bd`, matching the local exact source.
- Explorer `get_upgraders`: `0x34b92E6553eaCA11A00A9d86d75d8a7881779D78`.
- Explorer `get_code_hash`: `ded9bec229e9fc635cb47b8b1ab09e37b69ca7d15b410efd95eed78cc2a227bd`.

## Corrected-source deployment manifest

- Corrected local contract source SHA-256: `335ed41da45bde9365b9b4ef19f999bb2b4b66b03a9dbdf6372bfba731e15ddc`.
- The correction keeps GenLayer policy interpretation consequential while bounding its context: after exact policy-digest verification, the interpreter receives a deterministic excerpt and returns a strict semantic schema. Validators independently re-fetch the policy/evidence, rerun the interpreter, normalize the fields, and agree before mutation.
- The corrected source also fails closed on non-integer policy thresholds, unconfigured or incomplete npm evidence required by `NPM_RELEASE`, and any leader/validator mismatch in paired qualifying activity IDs and timestamps.
- Exact source revision: `89781f5100d3b945661535c8df13634e68b21999` (anonymous `PRE_DEPLOY` `APPROVED`).
- Contract address: `0x14696Ca4114DF2D202b6E993028975169BF02211`.
- Deployment transaction: `0xa59b1ab5e3fc14d20aafb852d5176661472c2cdc660cd23625320960be4f098d`.
- Explorer: `https://explorer-studio.genlayer.com/address/0x14696Ca4114DF2D202b6E993028975169BF02211`.
- Deployment is `FINALIZED/SUCCESS/Accepted`. Explorer source, local source, and finalized `get_code_hash` all match SHA-256 `335ed41da45bde9365b9b4ef19f999bb2b4b66b03a9dbdf6372bfba731e15ddc`; `get_upgraders` returns the locked account.

The post-deployment frontend correction is recorded at revision `7b41c2ed63a75d4da9e207eec53ddff335d9c0fb` (`fix: protect frontend reads from stale state and quota`). It does not change the Intelligent Contract or the deployed contract source. It switches public reads to `latest-final`, bounds refreshes to one 60-second interval at a time, and disables setup writes when the authoritative read is unavailable. The final release review must use the full revision after the documentation entry is committed.

The constructor registers the deployment sender in `gl.storage.Root.get().upgraders`. The public `upgrade(new_code)` method replaces Root Slot code. Every upgrade must preserve the existing storage-field order and types unless a separately reviewed migration plan is approved.

## Historical pre-correction live fixture

- Council creation transaction: `0x725efc08c2de838cb5bf4ae613a098c1de96b7cb10008c7f0aaff5b96ab09c85`.
- Council policy: `llvm-www`, commit `d8a667df93fe5ef58dd8670f6fc9ffbf2c0f78c9`, path `proposals/LP0004-project-governance.md`, digest `49b4b87fc9cf687f993dce9e3b5b19b37f892bff585688754b5e271a10034836`.
- Frozen readback: `ACTIVE`, two roles, three voters, quorum two, and no active ballot.
- A subsequent assessment submission was rejected before transaction creation because Studio returned `Rate limit exceeded: 500 requests per hour` at `2026-08-28T13:04:08Z`; no state mutation occurred.
- A later role-1 assessment transaction `0x6e37a7e5c5b419477a85b5b0793c8cd44dc55b227b0b347812eead39ae6e6d28` finalized with GenVM `SUCCESS` but consensus `Undetermined` after three validator disagreements in the final round. The normalized result was `UNRESOLVED`; no accepted assessment state transition or ballot was produced. Explorer evidence is at `https://explorer-studio.genlayer.com/tx/0x6e37a7e5c5b419477a85b5b0793c8cd44dc55b227b0b347812eead39ae6e6d28`.
- The frontend correction was locally verified with 30 frontend tests, typecheck, and production build; no Vercel deployment has been made.
- Some setup rows are currently represented by short hashes in the Studio UI and must be reconciled to full hashes before final release evidence.

## Recovery limits

If Studio UI state is reset while Studionet state and the recorded account remain available, import the contract by address, load the exact recorded source, verify `get_upgraders()` and `get_code_hash()`, and only then continue or upgrade.

If the recorded Studio account becomes unavailable, the existing contract may remain readable but its upgrade authority is lost. Deploy a replacement from the recorded source and manifest, rerun live tests, and update every frontend and evidence link.

If Studionet state is reset, the prior address and state are not recoverable. Redeploy from the recorded source, rerun the complete live matrix, and update the frontend and release evidence. No private key, seed phrase, or credential belongs in this repository.

Before release, a separate test deployment must complete a safe upgrade rehearsal and prove authorized upgrade, unauthorized rejection, storage compatibility, source parity, finality, execution success, and authoritative readback.
