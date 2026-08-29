# Maintainer Succession Quorum Gate

Maintainer Succession Quorum Gate is a GenLayer governance workbench that asks validators to interpret a frozen public maintenance policy through a bounded context, verifies bounded GitHub/npm continuity evidence, and opens app-local succession authority only after validator consensus and a frozen-member quorum.

## Corrected-source Studionet deployment

- Contract: [`0x14696Ca4114DF2D202b6E993028975169BF02211`](https://explorer-studio.genlayer.com/address/0x14696Ca4114DF2D202b6E993028975169BF02211)
- Deployment transaction: [`0xa59b1ab5e3fc14d20aafb852d5176661472c2cdc660cd23625320960be4f098d`](https://explorer-studio.genlayer.com/tx/0xa59b1ab5e3fc14d20aafb852d5176661472c2cdc660cd23625320960be4f098d)
- Deployed source SHA-256: `335ed41da45bde9365b9b4ef19f999bb2b4b66b03a9dbdf6372bfba731e15ddc`
- Live application: [`maintainer-succession-quorum-gate.vercel.app`](https://maintainer-succession-quorum-gate.vercel.app)
- Vercel project: [`pcong/maintainer-succession-quorum-gate`](https://vercel.com/pcong/maintainer-succession-quorum-gate)
- Release evidence: [docs/VERIFICATION.md](docs/VERIFICATION.md)

## Trust problem

Remaining maintainers could falsely declare a critical role vacant, while an inactive incumbent could block continuity. Assessors choose only a role ID; they cannot inject evidence, an outcome, a candidate, or a verdict. The contract freezes the repository, policy commit/path/digest, roster, ordered backups, voters, and quorum before a dispute.

## Why GenLayer is essential

Validators independently fetch the exact frozen policy and public evidence. GenLayer's non-deterministic interpreter derives whether the policy adopts the supported 90-day notice model and which supported actions—merged PR, release, governance-path commit, or attributed npm release—qualify. A deterministic excerpt bounds long-document context, while a strict normalizer rejects malformed semantic output. Validators then agree on the normalized policy semantics, evidence facts, outcome, and fingerprint. Unsupported or ambiguous policy wording fails safe; only `VACANCY_THRESHOLD_MET` opens a succession ballot.

## How it works

1. The admin creates a council, adds 1–5 roles with ordered backups, adds up to 12 voters, then permanently freezes the configuration.
2. An incumbent may acknowledge or contest their role.
3. Any account may request an assessment. Validators independently interpret the frozen policy excerpt and re-fetch bounded evidence.
4. If the public-evidence threshold is met, frozen voters cast one `YES`, `NO`, or `ABSTAIN` vote.
5. Quorum selects the pre-ranked backup; only that candidate may accept or decline succession.
6. Acceptance changes active app-local authority and increments the role epoch.
7. Release intents require approvals from current active role epochs; succession invalidates stale approvals.
8. Auditors can read council, role, assessment, ballot, vote, release, upgrader, code-hash, and cap state without a wallet.

The project never transfers GitHub/npm credentials and does not prove personal identity or legal abandonment.

## Architecture

- `contracts/maintainer_succession_quorum_gate.py`: sole authority for frozen configuration, policy/evidence consensus, ballots, role epochs, and release authorization.
- `frontend/`: static Vite/React workbench using `genlayer-js`; it displays contract state and submits signed calls but cannot invent outcomes.
- GitHub and npm: public evidence sources only.
- GenLayer Studionet receipts and contract readbacks: authority for transaction success and resulting state.
- No backend, database, relayer, or scheduler.

## Intelligent Contract

The non-economic contract supports 15 writes and 18 views. The role lifecycle is `INCUMBENT → ASSESSING → CONTINUITY | SUCCESSION_OPEN | HOLD`, followed by quorum/candidate resolution to `SUCCESSOR_ACTIVE` or restoration to `INCUMBENT`. Evidence transport failures cannot prove absence. Validator disagreement rejects execution before state mutation.

The deployment is explicitly `UPGRADABLE`. The deployment sender is registered in `Root.upgraders`; upgrades must preserve storage layout.

## Transaction lifecycle

The frontend starts disconnected on every reload and presents only detected MetaMask, OKX Wallet, and Rabby providers. A write is single-flight and bound to the selected provider/account. Pending intent and hash are persisted. Success requires a transaction hash, `FINALIZED`, successful consensus/execution, cache invalidation, and method-specific authoritative readback. Reload reconciliation never resubmits automatically.

## Run locally

Prerequisites: Python 3.13, current `genvm-lint`, and Node.js 18+.

```powershell
py -3.13 -m pytest -q
$env:PYTHONIOENCODING='utf-8'
genvm-lint check contracts\maintainer_succession_quorum_gate.py
cd frontend
npm install
npm run dev
```

Copy `frontend/.env.example` to a local environment file and set `VITE_CONTRACT_ADDRESS` only to the verified Studionet deployment address. The example intentionally contains no fake address.

## Tests and verification

Current local results for the corrected local contract source and historical deployed baseline, plus the corrected frontend revision `7b41c2ed63a75d4da9e207eec53ddff335d9c0fb`:

- Contract: 42 tests passed, including strict semantic typing, npm evidence fail-safe behavior, and activity timestamp consensus regressions.
- GenVM lint and validation: passed; 33 public methods.
- Frontend: 30 tests passed; TypeScript check and production build passed.
- The corrected source is deployed with exact source parity and finalized readbacks.
- The live matrix covers council setup, policy/evidence consensus, quorum, succession, duplicate rejection, and current-epoch release approval.
- Production deployment is available at [`maintainer-succession-quorum-gate.vercel.app`](https://maintainer-succession-quorum-gate.vercel.app); user-wallet E2E evidence remains a required release gate.

See [docs/VERIFICATION.md](docs/VERIFICATION.md) for the exact-revision evidence ledger.

## Deployment

Studionet uses RPC `https://studio.genlayer.com/api`, chain ID `61999`, and `https://explorer-studio.genlayer.com`. Deployment classification, account lock, parity evidence, recovery limits, and reset procedures are recorded in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Security and trust boundaries

- Policy bytes must match the frozen SHA-256 digest.
- Only supported policy semantics can authorize an assessment outcome.
- Policy interpretation is deliberately bounded: the interpreter must identify explicit succession/vacancy notice or public maintainer-inactivity issue semantics; negated, ambiguous, malformed, and unsupported output fails closed.
- GitHub/npm usernames are evidence identifiers, not identity proof.
- Full 30-record pages are treated as potentially truncated, never as proof of absence.
- HTTP `0`, `429`, and `5xx` evidence failures resolve safely.
- The admin cannot declare vacancy or change frozen governance.
- Voters cannot vote twice; candidates cannot open their own succession.
- Role epochs invalidate stale release approvals.

## Known limitations

- One repository and one optional npm package per council.
- Maximum 5 roles, 3 ordered backups per role, 12 voters, and one active succession ballot.
- The supported policy model fixes a 90-day absence window and a 7-day ballot.
- Public platform activity can be incomplete and does not establish a person's identity or intent.
- App-local release authorization does not change permissions on GitHub or npm.
- Studionet is a temporary development network; account or network loss may require replacement deployment.
