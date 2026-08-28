import hashlib
import json
import pytest
from urllib.parse import quote


ADMIN = "0x1111111111111111111111111111111111111111"
INCUMBENT_1 = "0x2222222222222222222222222222222222222222"
INCUMBENT_2 = "0x3333333333333333333333333333333333333333"
BACKUP_1_1 = "0x4444444444444444444444444444444444444444"
BACKUP_1_2 = "0x5555555555555555555555555555555555555555"
BACKUP_1_3 = "0x6666666666666666666666666666666666666666"
BACKUP_2_1 = "0x7777777777777777777777777777777777777777"
VOTER_1 = "0x8888888888888888888888888888888888888888"
VOTER_2 = "0x9999999999999999999999999999999999999999"
VOTER_3 = "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
VOTER_4 = "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
STRANGER = "0xcccccccccccccccccccccccccccccccccccccccc"

SAMPLE_POLICY = "Governance Policy v1: public succession notice is required after 90 days. Qualifying activity: merged PR, release, governance commit, or npm release."
SAMPLE_DIGEST = hashlib.sha256(SAMPLE_POLICY.encode("utf-8")).hexdigest()
SAMPLE_COMMIT = "a" * 40
SAMPLE_RELEASE_DIGEST = "b" * 64


def set_caller(contract_module, addr):
    contract_module.gl.message.sender_address = contract_module.Address(addr)


def set_time(contract_module, dt_value):
    contract_module.gl.message_raw["datetime"] = dt_value


def setup_standard_council(contract_module, gate, quorum=2):
    set_caller(contract_module, ADMIN)
    set_time(contract_module, "2026-08-25T12:00:00+00:00")
    gate.create_council(
        client_nonce="nonce-init-1",
        owner="test-org",
        repo="test-repo",
        npm_package="test-pkg",
        policy_commit=SAMPLE_COMMIT,
        policy_path="GOVERNANCE.md",
        digest=SAMPLE_DIGEST,
        quorum=quorum,
    )
    gate.add_role(
        role_id=1,
        incumbent_wallet=contract_module.Address(INCUMBENT_1),
        github_username="alice",
        backup_wallets=[
            contract_module.Address(BACKUP_1_1),
            contract_module.Address(BACKUP_1_2),
        ],
    )
    gate.add_role(
        role_id=2,
        incumbent_wallet=contract_module.Address(INCUMBENT_2),
        github_username="bob",
        backup_wallets=[contract_module.Address(BACKUP_2_1)],
    )
    gate.add_voter(contract_module.Address(VOTER_1))
    gate.add_voter(contract_module.Address(VOTER_2))
    gate.add_voter(contract_module.Address(VOTER_3))


def mock_policy_page(contract_module, body=SAMPLE_POLICY, status=200):
    url = f"https://raw.githubusercontent.com/test-org/test-repo/{SAMPLE_COMMIT}/GOVERNANCE.md"
    contract_module.gl.nondet.web.pages[url] = (status, body)


def mock_github_activity(contract_module, username, commits, status=200):
    window_start = "2026-05-27T12:00:00+00:00"
    window_end = "2026-08-25T12:00:00+00:00"
    pulls_url = "https://api.github.com/repos/test-org/test-repo/pulls?state=closed&sort=updated&direction=desc&per_page=30"
    releases_url = "https://api.github.com/repos/test-org/test-repo/releases?per_page=30"
    governance_url = (
        "https://api.github.com/repos/test-org/test-repo/commits"
        f"?path={quote('GOVERNANCE.md', safe='')}&author={quote(username, safe='')}"
        f"&since={quote(window_start, safe='')}&until={quote(window_end, safe='')}&per_page=30"
    )
    pulls = []
    releases = []
    governance = []
    for index, item in enumerate(commits):
        commit = item.get("commit", {}) if isinstance(item, dict) else {}
        message = str(commit.get("message", "")).lower() if isinstance(commit, dict) else ""
        author = item.get("author", {}) if isinstance(item, dict) else {}
        login = str(author.get("login", "")) if isinstance(author, dict) else ""
        date = str(commit.get("author", {}).get("date", "")) if isinstance(commit.get("author", {}), dict) else ""
        if "merge" in message:
            pulls.append({"number": index + 1, "merged_at": date, "user": {"login": login}, "merged_by": {"login": login}})
        elif "release" in message or "version" in message:
            releases.append({"id": index + 1, "published_at": date, "author": {"login": login}})
        elif "governance" in message or "codeowners" in message:
            governance.append({"sha": item.get("sha", ""), "commit": {"author": {"date": date}}, "author": {"login": login}})

    # Preserve the dedicated truncation fixture: a full page on any required
    # source is incomplete and cannot prove an absence window.
    if len(commits) >= 30 and not pulls and not releases and not governance:
        pulls = [{"number": i + 1, "merged_at": None, "user": {"login": "other"}, "merged_by": {"login": "other"}} for i in range(30)]

    contract_module.gl.nondet.web.pages[pulls_url] = (status, json.dumps(pulls))
    contract_module.gl.nondet.web.pages[releases_url] = (status, json.dumps(releases))
    contract_module.gl.nondet.web.pages[governance_url] = (status, json.dumps(governance))


def mock_npm_package(contract_module, pkg_name, pkg_data, status=200, complete=True):
    url = f"https://registry.npmjs.org/{pkg_name}"
    body = dict(pkg_data) if isinstance(pkg_data, dict) else pkg_data
    if complete and isinstance(body, dict):
        body.setdefault("versions", {})
    contract_module.gl.nondet.web.pages[url] = (status, json.dumps(body))


def create_fresh_gate(contract_module):
    instance = contract_module.MaintainerSuccessionQuorumGate()
    instance.roles = contract_module.TreeMap()
    instance.role_ids = contract_module.DynArray()
    instance.voters = contract_module.DynArray()
    instance.voter_map = contract_module.TreeMap()
    instance.assessments = contract_module.TreeMap()
    instance.assessment_counts = contract_module.TreeMap()
    instance.role_assessment_keys = contract_module.TreeMap()
    instance.latest_assessment_key = contract_module.TreeMap()
    instance.ballots = contract_module.TreeMap()
    instance.ballot_votes = contract_module.TreeMap()
    instance.has_voted = contract_module.TreeMap()
    instance.release_intents = contract_module.TreeMap()
    instance.release_digests = contract_module.DynArray()
    instance.release_approvals = contract_module.TreeMap()
    instance.nonces = contract_module.TreeMap()
    instance.__init__()
    return instance


# =====================================================================
# 1. CLOCK TESTS: No Host Clock Fallback / Fail-Closed
# =====================================================================

def test_clock_missing_datetime_rejected(contract_module, gate):
    set_caller(contract_module, ADMIN)
    set_time(contract_module, None)
    with pytest.raises(Exception, match="MISSING_TRANSACTION_DATETIME"):
        gate.create_council("n1", "org", "repo", "", SAMPLE_COMMIT, "p.md", SAMPLE_DIGEST, 1)


def test_clock_malformed_datetime_rejected(contract_module, gate):
    set_caller(contract_module, ADMIN)
    set_time(contract_module, "not-a-datetime")
    with pytest.raises(Exception, match="NON_UTC_TRANSACTION_DATETIME|MALFORMED_TRANSACTION_DATETIME"):
        gate.create_council("n1", "org", "repo", "", SAMPLE_COMMIT, "p.md", SAMPLE_DIGEST, 1)


def test_clock_naive_non_utc_rejected(contract_module, gate):
    set_caller(contract_module, ADMIN)
    set_time(contract_module, "2026-08-25T12:00:00")  # naive, no UTC tz
    with pytest.raises(Exception, match="NON_UTC_TRANSACTION_DATETIME"):
        gate.create_council("n1", "org", "repo", "", SAMPLE_COMMIT, "p.md", SAMPLE_DIGEST, 1)

    set_time(contract_module, "2026-08-25T12:00:00+05:00")  # non-zero offset
    with pytest.raises(Exception, match="NON_UTC_TRANSACTION_DATETIME"):
        gate.create_council("n2", "org", "repo", "", SAMPLE_COMMIT, "p.md", SAMPLE_DIGEST, 1)


def test_clock_valid_utc_accepted(contract_module, gate):
    set_caller(contract_module, ADMIN)
    set_time(contract_module, "2026-08-25T12:00:00Z")
    gate.create_council("n1", "org", "repo", "", SAMPLE_COMMIT, "p.md", SAMPLE_DIGEST, 1)
    assert gate.get_council()["state"] == "DRAFT"


# =====================================================================
# 2. EXACT POLICY DIGEST TESTS (64 Hex Characters SHA-256)
# =====================================================================

def test_create_council_rejects_short_or_prefix_digest(contract_module, gate):
    set_caller(contract_module, ADMIN)
    set_time(contract_module, "2026-08-25T12:00:00Z")
    # 32 hex chars (MD5 length) or prefix
    short_digest = SAMPLE_DIGEST[:32]
    with pytest.raises(Exception, match="INVALID_POLICY_DIGEST"):
        gate.create_council("n1", "org", "repo", "", SAMPLE_COMMIT, "p.md", short_digest, 1)


def test_assess_vacancy_requires_exact_64_hex_digest_match(contract_module, gate):
    setup_standard_council(contract_module, gate)
    gate.freeze_council()

    # Policy body whose hash is different
    mock_policy_page(contract_module, body="Different policy text")
    mock_github_activity(contract_module, "alice", [])
    mock_npm_package(contract_module, "test-pkg", {"time": {}, "maintainers": []})

    outcome = gate.assess_vacancy(1)
    assert outcome == "POLICY_NOT_SATISFIED"
    assert gate.get_role(1)["authority_state"] == "HOLD"


# =====================================================================
# 3. NOTICE EVIDENCE CLASSIFICATION TESTS
# =====================================================================

def test_assess_vacancy_notice_absent_yields_policy_not_satisfied(contract_module):
    # Policy text without any succession / vacancy notice clause
    policy_no_notice = "General Readme without any governance rules or notice requirements."
    policy_digest = hashlib.sha256(policy_no_notice.encode("utf-8")).hexdigest()

    set_caller(contract_module, ADMIN)
    set_time(contract_module, "2026-08-25T12:00:00Z")
    gate2 = create_fresh_gate(contract_module)

    gate2.create_council("n-pnn", "test-org", "test-repo", "", SAMPLE_COMMIT, "GOVERNANCE.md", policy_digest, 1)
    gate2.add_role(1, contract_module.Address(INCUMBENT_1), "alice", [contract_module.Address(BACKUP_1_1)])
    gate2.add_voter(contract_module.Address(VOTER_1))
    gate2.freeze_council()

    mock_policy_page(contract_module, body=policy_no_notice)
    mock_github_activity(contract_module, "alice", [])

    outcome = gate2.assess_vacancy(1)
    assert outcome == "POLICY_NOT_SATISFIED"
    rec = gate2.get_current_assessment(1)
    assert rec["notice_status"] == "ABSENT"
    assert "does not define the supported 90-day notice" in rec["reason"]


def test_assess_vacancy_notice_ambiguous_yields_unresolved(contract_module):
    ambiguous_policy = "Governance Policy: Contradictory and malformed notice requirements."
    amb_digest = hashlib.sha256(ambiguous_policy.encode("utf-8")).hexdigest()

    set_caller(contract_module, ADMIN)
    set_time(contract_module, "2026-08-25T12:00:00Z")
    gate_amb = create_fresh_gate(contract_module)

    gate_amb.create_council("n-amb", "test-org", "test-repo", "", SAMPLE_COMMIT, "GOVERNANCE.md", amb_digest, 1)
    gate_amb.add_role(1, contract_module.Address(INCUMBENT_1), "alice", [contract_module.Address(BACKUP_1_1)])
    gate_amb.add_voter(contract_module.Address(VOTER_1))
    gate_amb.freeze_council()

    mock_policy_page(contract_module, body=ambiguous_policy)
    mock_github_activity(contract_module, "alice", [])

    outcome = gate_amb.assess_vacancy(1)
    assert outcome == "UNRESOLVED"
    rec = gate_amb.get_current_assessment(1)
    assert rec["notice_status"] == "AMBIGUOUS"


# =====================================================================
# 4. NARROW QUALIFYING ACTIVITY TESTS
# =====================================================================

def test_qualifying_merge_commit_yields_continuity(contract_module, gate):
    setup_standard_council(contract_module, gate)
    gate.freeze_council()

    mock_policy_page(contract_module)
    merge_commits = [
        {
            "sha": "1" * 40,
            "commit": {
                "author": {"name": "Alice Dev", "date": "2026-07-10T12:00:00Z"},
                "message": "Merge pull request #42 from test/feature",
            },
            "author": {"login": "alice"},
            "parents": [{"sha": "p1"}, {"sha": "p2"}],
        }
    ]
    mock_github_activity(contract_module, "alice", merge_commits)
    mock_npm_package(contract_module, "test-pkg", {"time": {}, "maintainers": [{"name": "alice"}]})

    outcome = gate.assess_vacancy(1)
    assert outcome == "CONTINUITY_PRESENT"
    assert gate.get_role(1)["authority_state"] == "INCUMBENT"


def test_qualifying_release_commit_yields_continuity(contract_module, gate):
    setup_standard_council(contract_module, gate)
    gate.freeze_council()

    mock_policy_page(contract_module)
    release_commits = [
        {
            "sha": "2" * 40,
            "commit": {
                "author": {"name": "Alice Dev", "date": "2026-07-12T12:00:00Z"},
                "message": "chore(release): cut v2.1.0",
            },
            "author": {"login": "alice"},
        }
    ]
    mock_github_activity(contract_module, "alice", release_commits)
    mock_npm_package(contract_module, "test-pkg", {"time": {}, "maintainers": [{"name": "alice"}]})

    outcome = gate.assess_vacancy(1)
    assert outcome == "CONTINUITY_PRESENT"


def test_qualifying_governance_commit_yields_continuity(contract_module, gate):
    setup_standard_council(contract_module, gate)
    gate.freeze_council()

    mock_policy_page(contract_module)
    gov_commits = [
        {
            "sha": "3" * 40,
            "commit": {
                "author": {"name": "Alice Dev", "date": "2026-07-15T12:00:00Z"},
                "message": "docs: update GOVERNANCE.md succession rules",
            },
            "author": {"login": "alice"},
        }
    ]
    mock_github_activity(contract_module, "alice", gov_commits)
    mock_npm_package(contract_module, "test-pkg", {"time": {}, "maintainers": [{"name": "alice"}]})

    outcome = gate.assess_vacancy(1)
    assert outcome == "CONTINUITY_PRESENT"


def test_unrelated_commit_does_not_qualify(contract_module, gate):
    setup_standard_council(contract_module, gate)
    gate.freeze_council()

    mock_policy_page(contract_module)
    # A generic unrelated commit (e.g. minor typo fix in README) does not count as qualifying governance/merge/release activity
    unrelated_commits = [
        {
            "sha": "4" * 40,
            "commit": {
                "author": {"name": "Alice Dev", "date": "2026-07-15T12:00:00Z"},
                "message": "fix: fix typo in README",
            },
            "author": {"login": "alice"},
        }
    ]
    mock_github_activity(contract_module, "alice", unrelated_commits)
    mock_npm_package(contract_module, "test-pkg", {"time": {}, "maintainers": [{"name": "alice"}]})

    outcome = gate.assess_vacancy(1)
    assert outcome == "VACANCY_THRESHOLD_MET"
    assert gate.get_role(1)["authority_state"] == "SUCCESSION_OPEN"


def test_author_display_name_substring_does_not_qualify(contract_module, gate):
    setup_standard_council(contract_module, gate)
    gate.freeze_council()

    mock_policy_page(contract_module)
    # Login is "charlie" but author display name contains "alice" (e.g. "Malice")
    malicious_commits = [
        {
            "sha": "5" * 40,
            "commit": {
                "author": {"name": "Malice Alice Cooper", "date": "2026-07-15T12:00:00Z"},
                "message": "release: v1.0.0",
            },
            "author": {"login": "charlie"},
        }
    ]
    mock_github_activity(contract_module, "alice", malicious_commits)
    mock_npm_package(contract_module, "test-pkg", {"time": {}, "maintainers": [{"name": "alice"}]})

    # Exact login "alice" was not author -> zero activity -> vacancy threshold met
    outcome = gate.assess_vacancy(1)
    assert outcome == "VACANCY_THRESHOLD_MET"


def test_out_of_window_commit_does_not_qualify(contract_module, gate):
    setup_standard_council(contract_module, gate)
    gate.freeze_council()

    mock_policy_page(contract_module)
    # Commit is older than 90 days (e.g. March 2026 when now is Aug 25 2026)
    old_commits = [
        {
            "sha": "6" * 40,
            "commit": {
                "author": {"name": "Alice Dev", "date": "2026-03-01T12:00:00Z"},
                "message": "release: v0.9.0",
            },
            "author": {"login": "alice"},
        }
    ]
    mock_github_activity(contract_module, "alice", old_commits)
    mock_npm_package(contract_module, "test-pkg", {"time": {}, "maintainers": [{"name": "alice"}]})

    outcome = gate.assess_vacancy(1)
    assert outcome == "VACANCY_THRESHOLD_MET"


def test_unattributed_npm_release_does_not_create_qualifying_activity(contract_module, gate):
    setup_standard_council(contract_module, gate)
    gate.freeze_council()

    mock_policy_page(contract_module)
    mock_github_activity(contract_module, "alice", [])

    # npm has a release in the window, but _npmUser is "charlie", not "alice"
    npm_data = {
        "time": {
            "1.2.0": "2026-07-20T12:00:00Z",
        },
        "versions": {
            "1.2.0": {
                "_npmUser": {"name": "charlie"},
            }
        },
        "maintainers": [{"name": "alice"}, {"name": "charlie"}],
    }
    mock_npm_package(contract_module, "test-pkg", npm_data)

    outcome = gate.assess_vacancy(1)
    assert outcome == "VACANCY_THRESHOLD_MET"


def test_attributed_npm_release_qualifies(contract_module, gate):
    setup_standard_council(contract_module, gate)
    gate.freeze_council()

    mock_policy_page(contract_module)
    mock_github_activity(contract_module, "alice", [])

    # npm release in window explicitly published by "alice"
    npm_data = {
        "time": {
            "1.2.0": "2026-07-20T12:00:00Z",
        },
        "versions": {
            "1.2.0": {
                "_npmUser": {"name": "alice"},
            }
        },
        "maintainers": [{"name": "alice"}],
    }
    mock_npm_package(contract_module, "test-pkg", npm_data)

    outcome = gate.assess_vacancy(1)
    assert outcome == "CONTINUITY_PRESENT"


def test_truncated_30_records_fails_safe_unresolved(contract_module, gate):
    setup_standard_council(contract_module, gate)
    gate.freeze_council()

    mock_policy_page(contract_module)

    # 30 non-qualifying commits all inside recent 30 days. Earliest commit is 2026-08-01 (inside 90-day window).
    # Since 30 items returned and didn't reach before window start, pagination is truncated!
    truncated_commits = [
        {
            "sha": f"{i:040x}",
            "commit": {
                "author": {"name": "Alice Dev", "date": "2026-08-01T12:00:00Z"},
                "message": "fix: minor tweak",
            },
            "author": {"login": "alice"},
        }
        for i in range(1, 31)
    ]
    mock_github_activity(contract_module, "alice", truncated_commits)
    mock_npm_package(contract_module, "test-pkg", {"time": {}, "maintainers": [{"name": "alice"}]})

    outcome = gate.assess_vacancy(1)
    assert outcome == "UNRESOLVED"
    assert gate.get_role(1)["authority_state"] == "HOLD"


# =====================================================================
# 5. CONSEQUENTIAL CONSENSUS & VALIDATOR DISAGREEMENT
# =====================================================================

def test_consensus_leader_vacancy_vs_validator_continuity_disagrees_no_mutation(contract_module, gate):
    setup_standard_council(contract_module, gate)
    gate.freeze_council()

    mock_policy_page(contract_module)
    # Qualifying commit present
    merge_commits = [
        {
            "sha": "1" * 40,
            "commit": {
                "author": {"name": "Alice Dev", "date": "2026-07-10T12:00:00Z"},
                "message": "Merge pull request #1",
            },
            "author": {"login": "alice"},
        }
    ]
    mock_github_activity(contract_module, "alice", merge_commits)
    mock_npm_package(contract_module, "test-pkg", {"time": {}, "maintainers": [{"name": "alice"}]})

    # If leader attempts to claim VACANCY_THRESHOLD_MET while evidence shows CONTINUITY_PRESENT,
    # the validator re-derives CONTINUITY_PRESENT and rejects!
    def fraudulent_leader():
        res = contract_module.gl.nondet.default_result
        return {
            "policy_digest": SAMPLE_DIGEST,
            "role_id": 1,
            "github_username": "alice",
            "window_start": "2026-05-27T12:00:00+00:00",
            "window_end": "2026-08-25T12:00:00+00:00",
            "github_policy_status": "SUFFICIENT",
            "github_activity_status": "ZERO_ACTIVITY",
            "npm_status": "NO_CONFLICT",
            "notice_status": "PRESENT",
            "qualifying_activity_ids": [],
            "qualifying_activity_timestamps": [],
            "qualifying_activity_count": 0,
            "outcome": "VACANCY_THRESHOLD_MET",
            "reason": "Fraudulent claim",
            "fingerprint": "fake_fingerprint",
        }

    # Intercept run_nondet_unsafe with fraudulent leader
    orig_run = contract_module.gl.vm.run_nondet_unsafe
    try:
        contract_module.gl.vm.run_nondet_unsafe = lambda leader_fn, validator_fn: orig_run(fraudulent_leader, validator_fn)

        with pytest.raises(Exception, match="VALIDATOR_CONSENSUS_DISAGREEMENT"):
            gate.assess_vacancy(1)

        # Pre/post state equality: Role 1 state is still INCUMBENT with epoch 1 and no ballot!
        r1 = gate.get_role(1)
        assert r1["authority_state"] == "INCUMBENT"
        assert r1["role_epoch"] == 1
        assert gate.get_council()["has_active_ballot"] is False
    finally:
        contract_module.gl.vm.run_nondet_unsafe = orig_run


def test_validator_rejects_same_activity_id_with_changed_timestamp(contract_module, gate):
    setup_standard_council(contract_module, gate)
    gate.freeze_council()

    mock_policy_page(contract_module)
    first_commits = [
        {
            "sha": "1" * 40,
            "commit": {
                "author": {"name": "Alice Dev", "date": "2026-07-10T12:00:00Z"},
                "message": "Merge pull request #1",
            },
            "author": {"login": "alice"},
        }
    ]
    second_commits = [
        {
            "sha": "1" * 40,
            "commit": {
                "author": {"name": "Alice Dev", "date": "2026-07-11T12:00:00Z"},
                "message": "Merge pull request #1",
            },
            "author": {"login": "alice"},
        }
    ]
    mock_github_activity(contract_module, "alice", first_commits)
    mock_npm_package(contract_module, "test-pkg", {"time": {}, "maintainers": [{"name": "alice"}]})

    semantic_result = {
        "status": "VALID",
        "absence_days": 90,
        "notice_mode": "PUBLIC_SUCCESSION_NOTICE",
        "qualifying_actions": ["MERGED_PR"],
    }
    contract_module.gl.nondet.results = [semantic_result, semantic_result]

    orig_run = contract_module.gl.vm.run_nondet_unsafe

    def run_with_changed_timestamp(leader_fn, validator_fn):
        result = leader_fn()
        mock_github_activity(contract_module, "alice", second_commits)
        valid = validator_fn(contract_module.gl.vm.Return(result))
        if not valid:
            raise contract_module.gl.vm.UserError("VALIDATOR_CONSENSUS_DISAGREEMENT")
        return result

    try:
        contract_module.gl.vm.run_nondet_unsafe = run_with_changed_timestamp
        with pytest.raises(Exception, match="VALIDATOR_CONSENSUS_DISAGREEMENT"):
            gate.assess_vacancy(1)
    finally:
        contract_module.gl.vm.run_nondet_unsafe = orig_run

    assert gate.get_role(1)["authority_state"] == "INCUMBENT"
    assert gate.get_role(1)["role_epoch"] == 1
    assert gate.get_council()["has_active_ballot"] is False


def test_policy_semantic_llm_failure_yields_unresolved_no_succession(contract_module, gate):
    setup_standard_council(contract_module, gate)
    gate.freeze_council()

    mock_policy_page(contract_module)
    mock_github_activity(contract_module, "alice", [])
    mock_npm_package(contract_module, "test-pkg", {"time": {}, "maintainers": [{"name": "alice"}]})

    # Policy semantics are consequential and require the GenLayer interpreter;
    # an unavailable interpreter must fail closed without opening succession.
    prompt_calls = []

    def faulty_exec_prompt(prompt, response_format=None):
        prompt_calls.append(prompt)
        raise RuntimeError("LLM inference timeout")

    contract_module.gl.nondet.exec_prompt = faulty_exec_prompt

    outcome = gate.assess_vacancy(1)
    assert outcome == "UNRESOLVED"
    assert gate.get_role(1)["authority_state"] == "HOLD"
    assert len(prompt_calls) == 2
    assert gate.get_council()["has_active_ballot"] is False


@pytest.mark.parametrize("bad_days", [90.9, "90"])
def test_policy_interpretation_rejects_non_integer_absence_days(contract_module, gate, bad_days):
    setup_standard_council(contract_module, gate)
    gate.freeze_council()
    mock_policy_page(contract_module)
    mock_github_activity(contract_module, "alice", [])
    mock_npm_package(contract_module, "test-pkg", {"time": {}, "maintainers": [{"name": "alice"}]})
    semantic_result = {
        "status": "VALID",
        "absence_days": bad_days,
        "notice_mode": "PUBLIC_SUCCESSION_NOTICE",
        "qualifying_actions": ["MERGED_PR"],
    }
    contract_module.gl.nondet.results = [semantic_result, semantic_result]

    assert gate.assess_vacancy(1) == "UNRESOLVED"
    assert gate.get_role(1)["authority_state"] == "HOLD"
    assert gate.get_current_assessment(1)["policy_semantics_status"] == "UNRESOLVED"
    assert gate.get_council()["has_active_ballot"] is False


def test_npm_release_requires_configured_package(contract_module):
    gate = create_fresh_gate(contract_module)
    set_caller(contract_module, ADMIN)
    set_time(contract_module, "2026-08-25T12:00:00+00:00")
    gate.create_council("n-npm-required", "test-org", "test-repo", "", SAMPLE_COMMIT, "GOVERNANCE.md", SAMPLE_DIGEST, 1)
    gate.add_role(1, contract_module.Address(INCUMBENT_1), "alice", [contract_module.Address(BACKUP_1_1)])
    gate.add_voter(contract_module.Address(VOTER_1))
    gate.freeze_council()
    mock_policy_page(contract_module)
    mock_github_activity(contract_module, "alice", [])
    semantic_result = {
        "status": "VALID",
        "absence_days": 90,
        "notice_mode": "PUBLIC_SUCCESSION_NOTICE",
        "qualifying_actions": ["NPM_RELEASE"],
    }
    contract_module.gl.nondet.results = [semantic_result, semantic_result]

    assert gate.assess_vacancy(1) == "UNRESOLVED"
    assert gate.get_current_assessment(1)["npm_status"] == "UNAVAILABLE"
    assert gate.get_council()["has_active_ballot"] is False


def test_policy_prompt_requires_explicit_package_publication_duty_for_npm_release(contract_module):
    prompt = contract_module._build_policy_semantics_prompt(
        "The release manager is responsible for publishing artifacts under the npm namespace."
    )
    assert "explicitly assigns a role-holder or release manager responsibility" in prompt
    assert "generic release, deployment, or registry mention" in prompt


def test_incomplete_npm_metadata_fails_safe(contract_module, gate):
    setup_standard_council(contract_module, gate)
    gate.freeze_council()
    mock_policy_page(contract_module)
    mock_github_activity(contract_module, "alice", [])
    mock_npm_package(
        contract_module,
        "test-pkg",
        {"time": {}, "maintainers": [{"name": "alice"}]},
        complete=False,
    )
    semantic_result = {
        "status": "VALID",
        "absence_days": 90,
        "notice_mode": "PUBLIC_SUCCESSION_NOTICE",
        "qualifying_actions": ["NPM_RELEASE"],
    }
    contract_module.gl.nondet.results = [semantic_result, semantic_result]

    assert gate.assess_vacancy(1) == "UNRESOLVED"
    assert gate.get_current_assessment(1)["npm_status"] == "UNAVAILABLE"
    assert gate.get_council()["has_active_ballot"] is False


def test_npm_release_missing_publisher_metadata_fails_safe(contract_module, gate):
    setup_standard_council(contract_module, gate)
    gate.freeze_council()
    mock_policy_page(contract_module)
    mock_github_activity(contract_module, "alice", [])
    mock_npm_package(
        contract_module,
        "test-pkg",
        {
            "time": {"1.2.0": "2026-07-20T12:00:00Z"},
            "versions": {"1.2.0": {}},
            "maintainers": [{"name": "alice"}],
        },
    )
    semantic_result = {
        "status": "VALID",
        "absence_days": 90,
        "notice_mode": "PUBLIC_SUCCESSION_NOTICE",
        "qualifying_actions": ["NPM_RELEASE"],
    }
    contract_module.gl.nondet.results = [semantic_result, semantic_result]

    assert gate.assess_vacancy(1) == "UNRESOLVED"
    assert gate.get_current_assessment(1)["npm_status"] == "UNAVAILABLE"
    assert gate.get_council()["has_active_ballot"] is False


def test_policy_semantics_change_whether_same_merge_activity_qualifies(contract_module, gate):
    release_only_policy = "Public succession notice is required after 90 days. Qualifying activity: releases only."
    release_only_digest = hashlib.sha256(release_only_policy.encode("utf-8")).hexdigest()
    gate = create_fresh_gate(contract_module)
    set_caller(contract_module, ADMIN)
    set_time(contract_module, "2026-08-25T12:00:00+00:00")
    gate.create_council("n-release-only", "test-org", "test-repo", "test-pkg", SAMPLE_COMMIT, "GOVERNANCE.md", release_only_digest, 1)
    gate.add_role(1, contract_module.Address(INCUMBENT_1), "alice", [contract_module.Address(BACKUP_1_1)])
    gate.add_voter(contract_module.Address(VOTER_1))
    gate.freeze_council()
    mock_policy_page(contract_module, body=release_only_policy)
    mock_github_activity(contract_module, "alice", [{
        "sha": "1" * 40,
        "commit": {"author": {"date": "2026-07-10T12:00:00Z"}, "message": "Merge pull request #1"},
        "author": {"login": "alice"},
    }])
    mock_npm_package(contract_module, "test-pkg", {"time": {}, "maintainers": [{"name": "alice"}]})
    semantic_result = {
        "status": "VALID",
        "absence_days": 90,
        "notice_mode": "PUBLIC_SUCCESSION_NOTICE",
        "qualifying_actions": ["RELEASE"],
    }
    contract_module.gl.nondet.results = [semantic_result, semantic_result]

    assert gate.assess_vacancy(1) == "VACANCY_THRESHOLD_MET"
    assert gate.get_current_assessment(1)["qualifying_actions"] == ["RELEASE"]
    assert gate.get_current_assessment(1)["qualifying_activity_count"] == 0


def test_policy_semantic_disagreement_rejects_without_mutation(contract_module, gate):
    setup_standard_council(contract_module, gate)
    gate.freeze_council()
    mock_policy_page(contract_module)
    mock_github_activity(contract_module, "alice", [])
    mock_npm_package(contract_module, "test-pkg", {"time": {}, "maintainers": [{"name": "alice"}]})
    contract_module.gl.nondet.results = [
        {
            "status": "VALID",
            "absence_days": 90,
            "notice_mode": "PUBLIC_SUCCESSION_NOTICE",
            "qualifying_actions": ["RELEASE"],
        },
        {
            "status": "VALID",
            "absence_days": 90,
            "notice_mode": "PUBLIC_SUCCESSION_NOTICE",
            "qualifying_actions": ["MERGED_PR"],
        },
    ]

    with pytest.raises(Exception, match="VALIDATOR_CONSENSUS_DISAGREEMENT"):
        gate.assess_vacancy(1)
    assert gate.get_role(1)["authority_state"] == "INCUMBENT"
    assert gate.get_council()["has_active_ballot"] is False


def test_unsupported_policy_window_fails_safe(contract_module, gate):
    unsupported_policy = "Public succession notice is required after 60 days. Qualifying activity: merged PR."
    unsupported_digest = hashlib.sha256(unsupported_policy.encode("utf-8")).hexdigest()
    gate = create_fresh_gate(contract_module)
    set_caller(contract_module, ADMIN)
    set_time(contract_module, "2026-08-25T12:00:00+00:00")
    gate.create_council("n-unsupported-window", "test-org", "test-repo", "test-pkg", SAMPLE_COMMIT, "GOVERNANCE.md", unsupported_digest, 1)
    gate.add_role(1, contract_module.Address(INCUMBENT_1), "alice", [contract_module.Address(BACKUP_1_1)])
    gate.add_voter(contract_module.Address(VOTER_1))
    gate.freeze_council()
    mock_policy_page(contract_module, body=unsupported_policy)
    mock_github_activity(contract_module, "alice", [])
    mock_npm_package(contract_module, "test-pkg", {"time": {}, "maintainers": [{"name": "alice"}]})
    semantic_result = {
        "status": "VALID",
        "absence_days": 60,
        "notice_mode": "PUBLIC_SUCCESSION_NOTICE",
        "qualifying_actions": ["MERGED_PR"],
    }
    contract_module.gl.nondet.results = [semantic_result, semantic_result]

    assert gate.assess_vacancy(1) == "POLICY_NOT_SATISFIED"
    assert gate.get_role(1)["authority_state"] == "HOLD"


def test_policy_prompt_bounds_long_governance_text(contract_module):
    long_policy = (
        "Governance Policy: public succession notice is required after 90 days. "
        "Qualifying activity includes merged pull requests and governance commits. "
        + ("Operational detail. " * 4000)
    )
    long_digest = hashlib.sha256(long_policy.encode("utf-8")).hexdigest()
    gate = create_fresh_gate(contract_module)
    set_caller(contract_module, ADMIN)
    set_time(contract_module, "2026-08-25T12:00:00+00:00")
    gate.create_council("n-long-policy", "test-org", "test-repo", "", SAMPLE_COMMIT, "GOVERNANCE.md", long_digest, 1)
    gate.add_role(1, contract_module.Address(INCUMBENT_1), "alice", [contract_module.Address(BACKUP_1_1)])
    gate.add_voter(contract_module.Address(VOTER_1))
    gate.freeze_council()
    mock_policy_page(contract_module, body=long_policy)
    mock_github_activity(contract_module, "alice", [])
    semantic_result = {
        "status": "VALID",
        "absence_days": 90,
        "notice_mode": "PUBLIC_SUCCESSION_NOTICE",
        "qualifying_actions": ["GOVERNANCE_COMMIT", "MERGED_PR"],
    }
    contract_module.gl.nondet.results = [semantic_result, semantic_result]

    assert gate.assess_vacancy(1) == "VACANCY_THRESHOLD_MET"
    assert len(contract_module.gl.nondet.prompts) == 2
    assert contract_module.gl.nondet.prompts[0] == contract_module.gl.nondet.prompts[1]
    assert len(contract_module.gl.nondet.prompts[0]) < 20000


def test_policy_semantics_accepts_live_shaped_public_issue_clause(contract_module, gate):
    melkor_shaped_policy = (
        "After 90 days with no maintainer activity, any contributor may open a "
        "public issue titled Maintainer inactivity. Inactivity means no merges. "
        "Governance commits and release management are qualifying activity."
    )
    policy_digest = hashlib.sha256(melkor_shaped_policy.encode("utf-8")).hexdigest()
    gate = create_fresh_gate(contract_module)
    set_caller(contract_module, ADMIN)
    set_time(contract_module, "2026-08-25T12:00:00+00:00")
    gate.create_council("n-public-issue", "test-org", "test-repo", "", SAMPLE_COMMIT, "GOVERNANCE.md", policy_digest, 1)
    gate.add_role(1, contract_module.Address(INCUMBENT_1), "alice", [contract_module.Address(BACKUP_1_1)])
    gate.add_voter(contract_module.Address(VOTER_1))
    gate.freeze_council()
    mock_policy_page(contract_module, body=melkor_shaped_policy)
    mock_github_activity(contract_module, "alice", [])
    semantic_result = {
        "status": "VALID",
        "absence_days": 90,
        "notice_mode": "PUBLIC_INACTIVITY_ISSUE",
        "qualifying_actions": ["GOVERNANCE_COMMIT", "MERGED_PR", "RELEASE"],
    }
    contract_module.gl.nondet.results = [semantic_result, semantic_result]

    assert gate.assess_vacancy(1) == "VACANCY_THRESHOLD_MET"
    rec = gate.get_current_assessment(1)
    assert rec["notice_status"] == "PRESENT"
    assert rec["qualifying_actions"] == ["GOVERNANCE_COMMIT", "MERGED_PR", "RELEASE"]


def test_policy_interpretation_rejects_negated_public_notice_clause(contract_module, gate):
    policy = (
        "After 90 days, merged pull requests are qualifying activity. "
        "A public succession notice is not required."
    )
    policy_digest = hashlib.sha256(policy.encode("utf-8")).hexdigest()
    # Rebuild the fixture with the policy digest/body bound to this exact text.
    gate = create_fresh_gate(contract_module)
    set_caller(contract_module, ADMIN)
    set_time(contract_module, "2026-08-25T12:00:00+00:00")
    gate.create_council("n-negated-notice", "test-org", "test-repo", "", SAMPLE_COMMIT, "GOVERNANCE.md", policy_digest, 1)
    gate.add_role(1, contract_module.Address(INCUMBENT_1), "alice", [contract_module.Address(BACKUP_1_1)])
    gate.add_voter(contract_module.Address(VOTER_1))
    gate.freeze_council()
    mock_policy_page(contract_module, body=policy)
    mock_github_activity(contract_module, "alice", [])
    semantic_result = {
        "status": "UNSUPPORTED",
        "absence_days": 90,
        "notice_mode": "NONE",
        "qualifying_actions": ["MERGED_PR"],
    }
    contract_module.gl.nondet.results = [semantic_result, semantic_result]

    assert gate.assess_vacancy(1) == "POLICY_NOT_SATISFIED"
    assert gate.get_current_assessment(1)["notice_status"] == "ABSENT"


# =====================================================================
# 6. RELEASE INTENT & EPOCH INVALIDATION (Regressions)
# =====================================================================

def test_release_epoch_invalidation_after_succession(contract_module, gate):
    setup_standard_council(contract_module, gate, quorum=2)
    gate.freeze_council()

    # 1. Create release intent
    gate.create_release_intent(SAMPLE_RELEASE_DIGEST, "Release v1.0.0")

    # 2. Both active roles approve at epoch 1 -> Reaches APPROVED
    set_caller(contract_module, INCUMBENT_1)
    gate.approve_release_intent(SAMPLE_RELEASE_DIGEST)
    set_caller(contract_module, INCUMBENT_2)
    gate.approve_release_intent(SAMPLE_RELEASE_DIGEST)

    intent = gate.get_release_intent(SAMPLE_RELEASE_DIGEST)
    assert intent["status"] == "APPROVED"
    assert intent["approved_role_count"] == 2

    # 3. Role 1 is succeeded: epoch increments to 2
    mock_policy_page(contract_module)
    mock_github_activity(contract_module, "alice", [])
    mock_npm_package(contract_module, "test-pkg", {"time": {}, "maintainers": [{"name": "alice"}]})
    gate.assess_vacancy(1)
    set_caller(contract_module, VOTER_1)
    gate.cast_vote(1, "YES")
    set_caller(contract_module, VOTER_2)
    gate.cast_vote(1, "YES")
    set_caller(contract_module, BACKUP_1_1)
    gate.accept_succession(1)

    assert gate.get_role(1)["role_epoch"] == 2

    # 4. View must now report EXPIRED (not APPROVED) because snapshot epoch is stale!
    stale_intent = gate.get_release_intent(SAMPLE_RELEASE_DIGEST)
    assert stale_intent["status"] == "EXPIRED"
    assert stale_intent["approved_role_count"] == 0

    # 5. Finalize must return EXPIRED
    final_status = gate.finalize_release_intent(SAMPLE_RELEASE_DIGEST)
    assert final_status == "EXPIRED"

    # 6. Successor cannot approve the stale release intent
    set_caller(contract_module, BACKUP_1_1)
    with pytest.raises(Exception, match="RELEASE_INTENT_EXPIRED|ROLE_EPOCH_MISMATCH_WITH_RELEASE_SNAPSHOT"):
        gate.approve_release_intent(SAMPLE_RELEASE_DIGEST)


# =====================================================================
# 7. CROSS-EPOCH ASSESSMENT HISTORY TESTS
# =====================================================================

def test_cross_epoch_assessment_history_preserved_and_paginated(contract_module, gate):
    setup_standard_council(contract_module, gate, quorum=2)
    gate.freeze_council()

    # 1. Assessment in Epoch 1 (503 failure -> HOLD)
    mock_policy_page(contract_module)
    mock_github_activity(contract_module, "alice", [], status=503)
    mock_npm_package(contract_module, "test-pkg", {"time": {}, "maintainers": []})
    gate.assess_vacancy(1)

    # 2. Retry assessment in Epoch 1 -> VACANCY
    mock_github_activity(contract_module, "alice", [], status=200)
    mock_npm_package(contract_module, "test-pkg", {"time": {}, "maintainers": [{"name": "alice"}]})
    gate.retry_unresolved(1)

    # 3. Complete succession -> Epoch becomes 2
    set_caller(contract_module, VOTER_1)
    gate.cast_vote(1, "YES")
    set_caller(contract_module, VOTER_2)
    gate.cast_vote(1, "YES")
    set_caller(contract_module, BACKUP_1_1)
    gate.accept_succession(1)
    assert gate.get_role(1)["role_epoch"] == 2

    # 4. Assessment in Epoch 2 -> CONTINUITY
    mock_github_activity(contract_module, "alice", [{"sha": "a"*40, "commit": {"author": {"name": "Alice", "date": "2026-08-01T12:00:00Z"}, "message": "Merge pull request #9"}, "author": {"login": "alice"}}])
    gate.assess_vacancy(1)

    # 5. Retrieve history: all 3 attempts across both epochs must be present!
    hist = gate.get_assessment_history(1, 0, 10)
    assert len(hist) == 3
    assert hist[0]["epoch"] == 1
    assert hist[0]["attempt"] == 1
    assert hist[0]["outcome"] == "UNRESOLVED"

    assert hist[1]["epoch"] == 1
    assert hist[1]["attempt"] == 2
    assert hist[1]["outcome"] == "VACANCY_THRESHOLD_MET"

    assert hist[2]["epoch"] == 2
    assert hist[2]["attempt"] == 3
    assert hist[2]["outcome"] == "CONTINUITY_PRESENT"


# =====================================================================
# 8. STANDARD CORE GOVERNANCE & LIFECYCLE TESTS
# =====================================================================

def test_create_council_success_and_views(contract_module, gate):
    set_caller(contract_module, ADMIN)
    set_time(contract_module, "2026-08-25T12:00:00Z")
    gate.create_council(
        client_nonce="nonce-001",
        owner="org",
        repo="repo",
        npm_package="@scope/pkg",
        policy_commit=SAMPLE_COMMIT,
        policy_path="docs/policy.md",
        digest=SAMPLE_DIGEST,
        quorum=3,
    )
    c = gate.get_council()
    assert c["initialized"] is True
    assert c["admin"] == ADMIN
    assert c["owner"] == "org"
    assert c["repo"] == "repo"
    assert c["npm_package"] == "@scope/pkg"
    assert c["policy_commit"] == SAMPLE_COMMIT
    assert c["digest"] == SAMPLE_DIGEST
    assert c["quorum"] == 3
    assert c["state"] == "DRAFT"


def test_create_council_replay_nonce_rejected(contract_module, gate):
    set_caller(contract_module, ADMIN)
    set_time(contract_module, "2026-08-25T12:00:00Z")
    gate.create_council("nonce-dup", "org", "repo", "", SAMPLE_COMMIT, "p.md", SAMPLE_DIGEST, 1)

    with pytest.raises(Exception, match="COUNCIL_ALREADY_INITIALIZED"):
        gate.create_council("nonce-dup", "org", "repo", "", SAMPLE_COMMIT, "p.md", SAMPLE_DIGEST, 1)


def test_add_role_caps_and_duplicates(contract_module, gate):
    set_caller(contract_module, ADMIN)
    set_time(contract_module, "2026-08-25T12:00:00Z")
    gate.create_council("n1", "org", "repo", "", SAMPLE_COMMIT, "p.md", SAMPLE_DIGEST, 1)
    for i in range(1, 6):
        gate.add_role(i, contract_module.Address(f"0x{i:040x}"), f"user{i}", [contract_module.Address(f"0x{i+10:040x}")])

    assert gate.get_roles_count() == 5

    # Max roles exceeded
    with pytest.raises(Exception, match="MAX_ROLES_EXCEEDED|INVALID_ROLE_ID"):
        gate.add_role(6, contract_module.Address("0x9999999999999999999999999999999999999999"), "user6", [contract_module.Address("0x8888888888888888888888888888888888888888")])


def test_freeze_council_immutability(contract_module, gate):
    setup_standard_council(contract_module, gate)
    gate.freeze_council()
    assert gate.get_council()["state"] == "ACTIVE"

    with pytest.raises(Exception, match="COUNCIL_NOT_DRAFT"):
        gate.add_role(3, contract_module.Address(STRANGER), "charlie", [contract_module.Address(BACKUP_1_3)])


def test_acknowledge_and_contest_role(contract_module, gate):
    setup_standard_council(contract_module, gate)
    gate.freeze_council()

    set_caller(contract_module, INCUMBENT_1)
    gate.acknowledge_role(1, contest=True, reason="Reviewing commit records")
    assert gate.get_role(1)["contested"] is True
    assert gate.get_role(1)["contest_reason"] == "Reviewing commit records"


def test_ballot_resolution_rejection_and_expiry(contract_module, gate):
    setup_standard_council(contract_module, gate, quorum=2)
    gate.freeze_council()
    mock_policy_page(contract_module)
    mock_github_activity(contract_module, "alice", [])
    mock_npm_package(contract_module, "test-pkg", {"time": {}, "maintainers": [{"name": "alice"}]})
    gate.assess_vacancy(1)

    # 3 voters vote NO -> REJECTED
    set_caller(contract_module, VOTER_1)
    gate.cast_vote(1, "NO")
    set_caller(contract_module, VOTER_2)
    gate.cast_vote(1, "NO")
    set_caller(contract_module, VOTER_3)
    gate.cast_vote(1, "NO")

    b = gate.get_current_ballot(1)
    assert b["status"] == "REJECTED"
    assert gate.get_role(1)["authority_state"] == "INCUMBENT"


def test_candidate_declines_succession(contract_module, gate):
    setup_standard_council(contract_module, gate, quorum=2)
    gate.freeze_council()
    mock_policy_page(contract_module)
    mock_github_activity(contract_module, "alice", [])
    mock_npm_package(contract_module, "test-pkg", {"time": {}, "maintainers": [{"name": "alice"}]})
    gate.assess_vacancy(1)

    # Candidate declines
    set_caller(contract_module, BACKUP_1_1)
    gate.decline_succession(1)

    assert gate.get_current_ballot(1)["status"] == "DECLINED"
    assert gate.get_role(1)["authority_state"] == "INCUMBENT"


def test_contract_upgrade(contract_module, gate):
    assert gate.get_upgraders() == [ADMIN]

    set_caller(contract_module, STRANGER)
    with pytest.raises(Exception, match="UNAUTHORIZED_UPGRADER"):
        gate.upgrade(b"new_code")

    set_caller(contract_module, ADMIN)
    gate.upgrade(b"new_code")
    assert bytes(contract_module.gl._root_state.code.get().value) == b"new_code"
    assert gate.get_code_hash() == hashlib.sha256(b"new_code").hexdigest()
