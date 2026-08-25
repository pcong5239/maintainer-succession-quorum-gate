# Verification

## Contract implementation revision

- Contract implementation commit: `0b1f6c83ecfe6c1998824fff50c145a799b5021a`
- Contract source SHA-256: `ded9bec229e9fc635cb47b8b1ab09e37b69ca7d15b410efd95eed78cc2a227bd`
- Network: GenLayer Studionet, chain ID `61999`
- Contract address, deployment transaction, Explorer link, deployed-source parity, and live web: recorded after their governing gates pass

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

Results: contract `32 passed`; GenVM lint/validation passed with 33 methods; compileall passed; frontend `28 passed`; typecheck and build passed. The build reports a non-blocking bundle-size warning.

## Planned live proof matrix

Every write row will record exact source revision, account/role, arguments, transaction hash, lifecycle, leader execution, consensus/finality, authoritative pre/post readback, and result. Failed attempts and retries remain in the ledger.

| Case | Purpose | Actor | Methods / readback |
|---|---|---|---|
| PD-01 | Exact deployment, source parity, upgrader | locked deployer/upgrader | deploy; `get_upgraders`; `get_code_hash` |
| PD-02 | Frozen configuration and replay/caps | admin plus unauthorized account | `create_council`; `add_role`; `add_voter`; `freeze_council`; nonce/config views |
| PD-03 | Continuity and policy-dependent semantics | permissionless assessor | `assess_vacancy`; assessment/role views |
| PD-04 | Unavailable/ambiguous policy fails safe and retry works | permissionless assessor | `assess_vacancy`; `retry_unresolved`; unchanged/no-ballot readback |
| PD-05 | Ballot below/at quorum, duplicate/unauthorized vote | frozen voters plus outsider | `cast_vote`; ballot/vote views |
| PD-06 | Candidate decline restores incumbent | selected backup | `decline_succession`; role/ballot views |
| PD-07 | Candidate acceptance increments epoch | selected backup | `accept_succession`; authority/role views |
| PD-08 | Current-epoch release approvals and stale invalidation | consumer and active role wallets | release writes/views |
| PD-09 | Permissionless expiry/finalization | bystander | `finalize_or_expire_ballot`; ballot/role views |
| PD-10 | Safe upgrade rehearsal and unauthorized rejection | locked upgrader plus outsider | `upgrade`; code/upgrader views and preserved storage |

Rows may be split only where distinct transactions are necessary to prove the stated risk. No live PASS is claimed yet.

## Known limitations

Public GitHub/npm evidence is bounded and does not prove identity or intent. The contract controls only app-local authority. Studionet reset or loss of the recorded upgrader account can require replacement deployment. See [DEPLOYMENT.md](DEPLOYMENT.md).
