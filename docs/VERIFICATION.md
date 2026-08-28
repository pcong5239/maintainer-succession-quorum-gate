# Verification

## Historical deployed baseline

The entries in this section are bound to the pre-correction source that was approved and deployed before the semantic root-cause fix. They remain valid historical evidence for deployment parity and safe-fail behavior, but they are not evidence for the corrected contract source below.

- Exact PRE_DEPLOY-approved source revision: `e5e9c9f28283126f9dd8b77b5d34ac84d5a3300a`
- Contract implementation ancestor: `0b1f6c83ecfe6c1998824fff50c145a799b5021a`
- Contract source SHA-256: `ded9bec229e9fc635cb47b8b1ab09e37b69ca7d15b410efd95eed78cc2a227bd`
- Network: GenLayer Studionet, chain ID `61999`
- Replacement contract: `0xdBaCfc7CBefba1f56a09db99205319142B1A2206`
- Deployment transaction: `0x6ba54b428d89a03b5709c7beb47e2d4c047f294a22ad8dbe1df9f490a20cca0e`
- Explorer: `https://explorer-studio.genlayer.com/address/0xdBaCfc7CBefba1f56a09db99205319142B1A2206`
- Studio deployment status: `FINALIZED`; Explorer reports `SUCCESS` and `Accepted`.
- Explorer deployed-source readback: 62,490 UTF-8 characters; SHA-256 `ded9bec229e9fc635cb47b8b1ab09e37b69ca7d15b410efd95eed78cc2a227bd` (matches local source).
- `get_upgraders` finalized readback confirms `0x34b92E6553eaCA11A00A9d86d75d8a7881779D78`.
- Explorer `get_code_hash` finalized readback returns `ded9bec229e9fc635cb47b8b1ab09e37b69ca7d15b410efd95eed78cc2a227bd`, matching the local and deployed-source hashes; the Studio card remained visually stuck while the Explorer query succeeded.

## Contract semantic correction — local, not deployed

- Root cause: the deployed contract placed consequence-bearing policy semantics behind a long natural-language `exec_prompt`. The finalized live assessments `0xe73119008012606dbcf2aa8a2a6526c723ba01e7eaed044be1d704e5b2608a8a` and `0x8794cde28dd409dd52e1d44a5ccacc236897e7999aa3549a4f2b021c59f5f12d` both recorded verified policy bytes but classified policy semantics as `UNSUPPORTED` with `notice_status=ABSENT`; this prevented the intended assessment path and could also create validator disagreement.
- Correction: after exact SHA-256 verification, the contract supplies GenLayer's interpreter with a deterministic bounded excerpt of the verified policy bytes. The interpreter must derive the absence threshold, notice mode, and qualifying actions; a strict normalizer rejects malformed output. The leader and every validator independently re-fetch the policy/evidence and rerun that interpretation, so the normalized semantic fields are part of consensus and disagreement cannot mutate state.
- Current local contract source SHA-256: `335ed41da45bde9365b9b4ef19f999bb2b4b66b03a9dbdf6372bfba731e15ddc`.
- Regression coverage: contract `41 passed`; GenVM lint/validation passed with 33 methods; `compileall` and `git diff --check` passed. Added coverage includes strict integer semantic typing, configured and structurally complete npm evidence, paired activity ID/timestamp consensus, a long governance document with equal leader/validator prompts, different qualifying-action interpretations, a live-shaped public issue clause, a negated notice interpretation, semantic disagreement without mutation, and model-unavailable behavior.
- PRE_DEPLOY blocker closure: README deployment links are explicitly historical; `absence_days` accepts only an actual integer; `NPM_RELEASE` requires a configured package and complete `time`/`versions`/`maintainers` metadata with attributable version records; and validator agreement plus the canonical fingerprint include paired qualifying activity IDs and timestamps.
- No new Studio deployment, assessment, or transaction was made for this correction. The historical deployments remain bound to `ded9bec229e9fc635cb47b8b1ab09e37b69ca7d15b410efd95eed78cc2a227bd`; a fresh anonymous `PRE_DEPLOY` review is required before one controlled replacement deployment.

## Post-PRE_DEPLOY frontend correction

- Corrected frontend revision: `7b41c2ed63a75d4da9e207eec53ddff335d9c0fb` (`fix: protect frontend reads from stale state and quota`).
- The correction is frontend-only; the deployed contract and contract source remain bound to the PRE_DEPLOY-approved revision and SHA-256 above.
- Root cause: the frontend used non-final public reads, refreshed the full read batch every 15 seconds, and could overlap batches. Under the observed Studionet `500 requests per hour` limit, a failed read was rendered as “not initialized”, leaving `Create Council` visible against an unknown public state.
- Correction: public reads request `latest-final`, refresh is bounded to 60 seconds with a single in-flight guard, and setup writes remain disabled while authoritative council state is unavailable.
- Corrected frontend verification: `30` tests passed; TypeScript check and production build passed. The build retains only the existing non-blocking bundle-size warning.
- Any later anonymous review, GitHub/Vercel release, and submission package must bind to the full corrected revision after the documentation commit that records this entry.

The exact complete reviewed commit is recorded in each immutable checkpoint package. It is intentionally not embedded as the hash of the commit containing this file, because changing that value would create an impossible self-referential Git hash.

## Reproducible local checks

```powershell
py -3.13 -m pytest -q
$env:PYTHONIOENCODING='utf-8'
genvm-lint check contracts\maintainer_succession_quorum_gate.py
py -3.13 -m compileall -q contracts tests
cd frontend
npm test -- --run
npm run typecheck
npm run build
```

Results: corrected local contract `41 passed`; GenVM lint/validation passed with 33 methods; compileall passed; corrected frontend `30 passed`; typecheck and build passed. The build reports a non-blocking bundle-size warning.

## Live evidence currently recorded

- Replacement council creation finalized: `0x725efc08c2de838cb5bf4ae613a098c1de96b7cb10008c7f0aaff5b96ab09c85`.
- Role 1 finalized: `add_role` `0x3904f75aef96d0d32ece1dd5d0327161d9c6a617f3bef9778577b3136a9e3a40`.
- Role 2 finalized: `add_role` `0x070c1dda7f758561c9e43bfab5a72b67d63520800dd71bad63fea9cef854f956`.
- Admin voter finalized: `add_voter` `0x1fb939f683ae46666d7bf61ae33f11f160342b1f095f6ea92933ff32b93c7c09`.
- Role 1 voter finalized: `add_voter` `0x917551acdd70a84349b1570ecf5d1037b53d9639040f945d27f82ddc42aae4d3`.
- Role 2 backup voter finalized: `add_voter` `0x6fa13beab0604939fd901c6727f4f0d9cd6b1c7b644c4ee27f475ea1ea475837`.
- Freeze finalized: `freeze_council` `0xe6a902dfc328314c827c458edae06f4bb47b6a380b9f024782e225193547022b`.
- Frozen council readback: `ACTIVE`, `roles_count=2`, `voters_count=3`, `quorum=2`, `has_active_ballot=false`, `active_ballot_role_id=0`; policy fields match the recorded LLVM fixture.
- The role-1 assessment attempt was rejected before transaction creation by Studio RPC rate limiting (`Rate limit exceeded: 500 requests per hour`, `2026-08-28T13:04:08Z`); it caused no state mutation.
- A later role-1 assessment transaction was created and finalized as `0x6e37a7e5c5b419477a85b5b0793c8cd44dc55b227b0b347812eead39ae6e6d28`; Explorer records `FINALIZED`, GenVM `SUCCESS`, Normal execution, rotation count `3`, and consensus result `Undetermined`. The return value was `UNRESOLVED` with leader evidence `github_activity_status=UNAVAILABLE`, `policy_semantics_status=UNSUPPORTED`, and `notice_status=ABSENT`.
- Explorer consensus data records three disagreeing validators and one agreeing validator in the final round; all successful validator/leader receipts returned `UNRESOLVED` and retained the same contract-state hash `c3198edc038ab3ebbfb1d2a3649648bed3b581c4dd09644e91684678bd1db2bb`. No accepted state transition or succession ballot was produced. The subsequent Studio read attempt hit a generic RPC state-read error, so no assessment/ballot PASS is claimed.
- Assessment transaction Explorer: `https://explorer-studio.genlayer.com/tx/0x6e37a7e5c5b419477a85b5b0793c8cd44dc55b227b0b347812eead39ae6e6d28`.
- The earlier melkor deployment is retained as a safe-fail negative proof: its assessment returned `POLICY_NOT_SATISFIED` and opened no ballot.
- No live PASS is claimed for the assessment, ballot, succession, release, upgrade, or Vercel rows until each has a full hash, finalized receipt, and authoritative readback.

## Planned live proof matrix

Every write row will record exact source revision, account/role, arguments, transaction hash, lifecycle, leader execution, consensus/finality, authoritative pre/post readback, and result. Failed attempts and retries remain in the ledger.

| Case | Purpose | Actor | Methods / readback |
|---|---|---|---|
| PD-01 | Exact deployment, source parity, upgrader | locked deployer/upgrader | deployment, source parity, `get_upgraders`, and `get_code_hash` PASS |
| PD-02 | Frozen configuration and replay/caps | admin plus unauthorized account | council/roles/voters/freeze finalized with full hashes; negative/replay cases pending |
| PD-03 | Continuity and policy-dependent semantics | permissionless assessor | assessment finalized `UNDETERMINED` after validator disagreement; no state mutation or ballot; positive continuity remains unproven |
| PD-04 | Unavailable/ambiguous policy fails safe and retry works | permissionless assessor | melkor safe-fail negative proof recorded; replacement retry pending |
| PD-05 | Ballot below/at quorum, duplicate/unauthorized vote | frozen voters plus outsider | `cast_vote`; ballot/vote views |
| PD-06 | Candidate decline restores incumbent | selected backup | `decline_succession`; role/ballot views |
| PD-07 | Candidate acceptance increments epoch | selected backup | `accept_succession`; authority/role views |
| PD-08 | Current-epoch release approvals and stale invalidation | consumer and active role wallets | release writes/views |
| PD-09 | Permissionless expiry/finalization | bystander | `finalize_or_expire_ballot`; ballot/role views |
| PD-10 | Safe upgrade rehearsal and unauthorized rejection | locked upgrader plus outsider | `upgrade`; code/upgrader views and preserved storage |

Rows may be split only where distinct transactions are necessary to prove the stated risk. No live PASS is claimed yet.

## Known limitations

Public GitHub/npm evidence is bounded and does not prove identity or intent. The contract controls only app-local authority. Studionet reset or loss of the recorded upgrader account can require replacement deployment. See [DEPLOYMENT.md](DEPLOYMENT.md).
