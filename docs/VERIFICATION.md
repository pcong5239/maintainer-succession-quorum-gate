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

## Contract semantic correction — deployed and live-verified

- Root cause: the deployed contract placed consequence-bearing policy semantics behind a long natural-language `exec_prompt`. The finalized live assessments `0xe73119008012606dbcf2aa8a2a6526c723ba01e7eaed044be1d704e5b2608a8a` and `0x8794cde28dd409dd52e1d44a5ccacc236897e7999aa3549a4f2b021c59f5f12d` both recorded verified policy bytes but classified policy semantics as `UNSUPPORTED` with `notice_status=ABSENT`; this prevented the intended assessment path and could also create validator disagreement.
- Correction: after exact SHA-256 verification, the contract supplies GenLayer's interpreter with a deterministic bounded excerpt of the verified policy bytes. The interpreter must derive the absence threshold, notice mode, and qualifying actions; a strict normalizer rejects malformed output. The leader and every validator independently re-fetch the policy/evidence and rerun that interpretation, so the normalized semantic fields are part of consensus and disagreement cannot mutate state.
- Current local contract source SHA-256: `335ed41da45bde9365b9b4ef19f999bb2b4b66b03a9dbdf6372bfba731e15ddc`.
- Regression coverage: contract `42 passed`; GenVM lint/validation passed with 33 methods; `compileall` and `git diff --check` passed. Added coverage includes strict integer semantic typing, configured and structurally complete npm evidence, paired activity ID/timestamp consensus, a long governance document with equal leader/validator prompts, different qualifying-action interpretations, a live-shaped public issue clause, a negated notice interpretation, semantic disagreement without mutation, and model-unavailable behavior.
- PRE_DEPLOY blocker closure: README deployment links are explicitly historical; `absence_days` accepts only an actual integer; `NPM_RELEASE` requires a configured package and complete `time`/`versions`/`maintainers` metadata with attributable version records; and validator agreement plus the canonical fingerprint include paired qualifying activity IDs and timestamps.
- The corrected source received anonymous `PRE_DEPLOY` approval and was deployed once at `0x14696Ca4114DF2D202b6E993028975169BF02211`. Deployment tx `0xa59b1ab5e3fc14d20aafb852d5176661472c2cdc660cd23625320960be4f098d` is `FINALIZED/SUCCESS/Accepted`; local, Explorer-source, and finalized code-hash readbacks all equal `335ed41da45bde9365b9b4ef19f999bb2b4b66b03a9dbdf6372bfba731e15ddc`.

## Post-PRE_DEPLOY frontend correction

- Corrected frontend revision: `7b41c2ed63a75d4da9e207eec53ddff335d9c0fb` (`fix: protect frontend reads from stale state and quota`).
- The correction is frontend-only; the deployed contract and contract source remain bound to the PRE_DEPLOY-approved revision and SHA-256 above.
- Root cause: the frontend used non-final public reads, refreshed the full read batch every 15 seconds, and could overlap batches. Under the observed Studionet `500 requests per hour` limit, a failed read was rendered as “not initialized”, leaving `Create Council` visible against an unknown public state.
- Correction: public reads request `latest-final`, refresh is bounded to 60 seconds with a single in-flight guard, and setup writes remain disabled while authoritative council state is unavailable.
- Corrected frontend verification: `30` tests passed; TypeScript check and production build passed. The build retains only the existing non-blocking bundle-size warning.
- Any later anonymous review, GitHub/Vercel release, and submission package must bind to the full corrected revision after the documentation commit that records this entry.

## Final frontend quota/readback correction

- Exact approved frontend revision: `d7d9d0e55ee1db5531040894819b53a128f158cb`.
- The final correction stops authoritative readback immediately on a non-retryable `500 requests per hour` quota error and adds a regression proving one readback attempt before `RECOVERABLE_FAILURE`.
- Frontend verification at this revision: `33` tests passed; TypeScript check, production build, and `git diff --check` passed. Contract source and Studionet deployment are unchanged.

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

Results: corrected local contract `42 passed`; GenVM lint/validation passed with 33 methods; compileall passed; corrected frontend `30 passed`; typecheck and build passed. The build reports a non-blocking bundle-size warning.

## Production Vercel deployment — bounded wallet/UI E2E

- GitHub repository: `https://github.com/pcong5239/maintainer-succession-quorum-gate`.
- Final frontend correction revision: `d7d9d0e55ee1db5531040894819b53a128f158cb`.
- Vercel project: `https://vercel.com/pcong/maintainer-succession-quorum-gate`.
- Production URL: `https://maintainer-succession-quorum-gate.vercel.app`.
- Controlled production deployment from the approved revision: `dpl_DVfMxrR6DjVsacLap8ZrdWbiw8eJ`, `READY`, with the Vite build succeeding from `frontend/` and `VITE_CONTRACT_ADDRESS` bound to the verified Studionet contract `0x14696Ca4114DF2D202b6E993028975169BF02211`.
- Wallet/UI E2E: Chrome connected the external wallet path with account `0x5d598f10a428fb2039edbc3ace83351650b286e0` on chain `61999`. After the bounded RPC recovery, the production UI rendered the real `ACTIVE` council, assessment attempt `2`, role `SUCCESSION_OPEN` epoch `2`, and the corrected `Assess Role #1` control was disabled. No duplicate assessment was sent because the on-chain role was already in succession.
- Prior signed production transaction retained as evidence: `0x2ae6de8e800c9cb8baba0a4582041c3c082ad210b0a52506113bf4c64b2f40ab`, finalized independently as `MAJORITY_AGREE` with GenVM return `VACANCY_THRESHOLD_MET`; its initial frontend readback failure was traced to the exhausted hourly RPC quota and is not counted as a verified UI success.

## Corrected-source live proof matrix

| Case | Purpose | Evidence and authoritative readback | Result |
|---|---|---|---|
| PD-01 | Exact deployment/parity/upgrader | Deploy `0xa59b1ab5e3fc14d20aafb852d5176661472c2cdc660cd23625320960be4f098d`; contract `0x14696Ca4114DF2D202b6E993028975169BF02211`; code hash matches `335ed4…e15ddc`; upgrader `0x34b92E…779D78` | PASS |
| PD-02 | Frozen configuration | Create `0x3ef8b09150f4769360811ff515b559270e6af0cf1c7d1648d9b51117dd629688`; role `0x868cd829cfb4e6c010e104fac22dac2142766375804143d147028fc6573ecaf6`; voter `0xef853455dea31fc73212481dafa861a89d9486cfd5c9999f7d1e4c4275a46f1a`; freeze `0xbfadd0547bbf0324edfd6e21c11c128a0c090fd78c4f71e3f5b5789e6cb9b9c4`; all `FINALIZED/SUCCESS/Accepted`; readback `ACTIVE`, 1 role, 1 voter, quorum 1 | PASS |
| PD-03 | Consequential policy/evidence consensus | Assess `0x9bcaa36074c514009af4429e936ea9eebfde190df4d675ece8599b12459a7577` is `FINALIZED/SUCCESS/Accepted`, return `VACANCY_THRESHOLD_MET`; readback policy `SUFFICIENT`, semantics `VALID`, notice `PRESENT`, activity `ZERO_ACTIVITY`, role `SUCCESSION_OPEN`, ballot `ACTIVE` | PASS |
| PD-05 | Quorum plus duplicate protection | YES `0x6d49b4e43bb7b355549ab8bbb553f2573d948e4e0418c7d411d85c659b347bdf` succeeds and readback is `QUORUM_REACHED`, one YES; delayed duplicate `0xd5e31a2df5e0482d6466ea29f9394d748d1965c34a554c1519bcefc1394e77c5` rolls back `BALLOT_NOT_ACTIVE` without mutation | PASS |
| PD-07 | Candidate acceptance/epoch | `0xef74e34641cfd999a85e0298bb7567885d9568373827190e60c9cfb31e26bb50` succeeds; successor `0x22A290…F22FB1`, state `SUCCESSOR_ACTIVE`, epoch 2, ballot `ACCEPTED`; delayed duplicate `0x65fa8a17704c9ee96fb7efe15c27a1ba4e09bdf5516342a1784922ee52ebc53d` rolls back `NO_ACTIVE_BALLOT_FOR_ROLE` | PASS |
| PD-08 | Current-epoch release authority | Create `0x6aa06b46c02ccc4ce3195caf35f87b3d92368dcff7938bf4ecfb2de7d211cfee`; approve `0x2c0cfe770b341e641b3305b77b212f8befaa0156ab287cc022752c88ce4771e5`; finalize `0x9b7a2b2b0c9aebcae0b976580baaeee3cde79f22502f48dacf472c119d73cf81`; all `FINALIZED/SUCCESS/Accepted`; snapshot epoch 2, `1/1`, terminal `APPROVED` | PASS |

All successful writes above have Explorer `FINALIZED`, GenVM `SUCCESS`, consensus `Accepted`, and matching finalized RPC readback. The two delayed duplicate submissions are retained as failed-attempt evidence and are not counted as successful journeys.

## Semantic correction continuity proof — exact revision `03da7ace`

- Exact reviewed source revision: `03da7acee7488b26db11c6353ade64cb397a9701`.
- Current contract source SHA-256: `798e579291b3b8aea2a75e65c3b11704d504949cd59adc03e6ee7020208c40ca`.
- Anonymous `PRE_DEPLOY` verdict: `APPROVED`, no blocking or non-blocking findings; deployment permission was limited to one controlled continuity assessment.
- Disposable Studionet contract: `0xc0c940Cdb1A3ac2448826e52dC31304f4032B784`; deployment tx `0xc5e8ebcbd4eb44090d5154acdba44bd180ec9663a7b05e2bda391e68daa21358` — `FINALIZED`, sender `0x34b92E6553eaCA11A00A9d86d75d8a7881779D78`.
- Frozen fixture: `sepahead/melkor`, commit `692c76f79f987cb9e5baed1ff4277b667649b64a`, path `GOVERNANCE.md`, digest `7dd544e04b50ad500f8636dec54935628b21b9b941558aec8e50932bf838b312`, npm package `ethers`, quorum `1`; council `ACTIVE`, one role, one voter, no active ballot.
- Setup receipts: council `0x15d2a2be0faa2d866c44cbc190ef1672fc22502465dc343e3b09f2deb385e9f0`; role `0x3992eab7b33821ec8767f763e3852452745ccff0e7d002c86af4e1b7e16b218e`; voter `0xd899d8e3ee032523150c56ce0e3fe7a4caddd7d6637e4a804d42f8e53109dfed`; freeze `0xf75aa83a7560ccb9a580253e9ff29685885f5055b0d727135c8043b7fe3be4a3`.
- One accidental duplicate role attempt was retained as negative evidence: `0x763c04fae6fb22aaac3d084998e0889f5ddfe3a076b5c2d1e4a241659167a448` finalized with GenVM `ERROR`, rollback `DUPLICATE_ROLE_ID`, and no state mutation.
- Required continuity assessment: `0xf9fbdb5c94060d020e6ce02f596ef456b5d57f57b1969bb48a78c303c612ea77` — Explorer `FINALIZED`, GenVM `SUCCESS`, return `CONTINUITY_PRESENT`.
- Finalized Explorer/authoritative readback: `policy_semantics_status=VALID`, `github_policy_status=SUFFICIENT`, `github_activity_status=ZERO_ACTIVITY`, `notice_status=PRESENT`, `npm_status=ACTIVITY_FOUND`, `qualifying_actions=[GOVERNANCE_COMMIT, MERGED_PR, NPM_RELEASE, RELEASE]`, `qualifying_activity_ids=[npm:6.17.0]`, `qualifying_activity_count=1`, role authority `INCUMBENT`, `is_release_authorized=true`, role epoch `1`, and no active ballot. This closes the reviewer continuity blocker without redeploying the release contract or retrying the assessment.

## Historical pre-correction live evidence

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
- These historical receipts remain bound only to the pre-correction source. Corrected-source PASS claims are exclusively the matrix above.

## Known limitations

Public GitHub/npm evidence is bounded and does not prove identity or intent. The contract controls only app-local authority. Studionet reset or loss of the recorded upgrader account can require replacement deployment. See [DEPLOYMENT.md](DEPLOYMENT.md).
