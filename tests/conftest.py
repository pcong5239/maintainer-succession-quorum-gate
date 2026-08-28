import importlib.util
import sys
import types
from pathlib import Path

import pytest


class GenericDict(dict):
    @classmethod
    def __class_getitem__(cls, _item):
        return cls


class GenericList(list):
    @classmethod
    def __class_getitem__(cls, _item):
        return cls


class Address(str):
    @property
    def as_hex(self):
        return str(self)


class Return:
    def __init__(self, calldata):
        self.calldata = calldata


class UserError(Exception):
    pass


class Decorator:
    def __call__(self, function):
        return function


class Public:
    write = Decorator()
    view = Decorator()


class WebResponse:
    def __init__(self, status: int, body: bytes | str | None):
        self.status = status
        self.body = body


class Web:
    def __init__(self):
        self.pages = {}
        self.calls = []

    def get(self, url: str) -> WebResponse:
        self.calls.append(("get", url))
        if url in self.pages:
            val = self.pages[url]
            if isinstance(val, Exception):
                raise val
            if isinstance(val, WebResponse):
                return val
            if isinstance(val, tuple) and len(val) == 2:
                return WebResponse(val[0], val[1])
            if isinstance(val, (dict, list)):
                import json
                return WebResponse(200, json.dumps(val))
            if isinstance(val, (bytes, bytearray)):
                return WebResponse(200, val)
            return WebResponse(200, str(val))
        return WebResponse(404, "Not Found")

    def render(self, url: str, mode="html") -> str:
        self.calls.append(("render", url, mode))
        if url in self.pages:
            val = self.pages[url]
            if isinstance(val, Exception):
                raise val
            return str(val)
        raise Exception(f"404 Not Found: {url}")


class Nondet:
    def __init__(self):
        self.web = Web()
        self.results = []
        self.prompts = []
        self.default_result = {
            "status": "VALID",
            "absence_days": 90,
            "notice_mode": "PUBLIC_SUCCESSION_NOTICE",
            "qualifying_actions": ["GOVERNANCE_COMMIT", "MERGED_PR", "NPM_RELEASE", "RELEASE"],
        }

    def exec_prompt(self, prompt, response_format=None):
        assert response_format == "json"
        self.prompts.append(prompt)
        if self.results:
            return dict(self.results.pop(0))
        lower = prompt.lower()
        if "contradictory and malformed" in lower:
            return {"status": "AMBIGUOUS", "absence_days": 0, "notice_mode": "AMBIGUOUS", "qualifying_actions": []}
        if "general readme" in lower:
            return {"status": "UNSUPPORTED", "absence_days": 0, "notice_mode": "NONE", "qualifying_actions": []}
        return dict(self.default_result)


class VM:
    Return = Return
    UserError = UserError

    @staticmethod
    def run_nondet_unsafe(leader_fn, validator_fn):
        result = leader_fn()
        valid = validator_fn(Return(result))
        if not valid:
            raise UserError("VALIDATOR_CONSENSUS_DISAGREEMENT")
        return result


class Contract:
    pass


def allow_storage(cls):
    return cls


class CodeSlot:
    def __init__(self, root, sender):
        self.root = root
        self.sender = sender
        self.value = bytearray(b"v1_code_bytes")

    def get(self):
        return self

    def __bytes__(self):
        return bytes(self.value)

    def _authorize(self):
        if self.sender() not in self.root.upgraders.get():
            raise UserError("UNAUTHORIZED_UPGRADER")

    def truncate(self):
        self._authorize()
        self.value.clear()

    def extend(self, value):
        self._authorize()
        self.value.extend(value)


class UpgraderSlot:
    def __init__(self):
        self.value = GenericList()

    def get(self):
        return self.value


class RootState:
    def __init__(self, sender):
        self.upgraders = UpgraderSlot()
        self.code = CodeSlot(self, sender)


@pytest.fixture()
def contract_module():
    genlayer = types.ModuleType("genlayer")
    gl = types.SimpleNamespace(
        Contract=Contract,
        public=Public(),
        vm=VM(),
        nondet=Nondet(),
        message=types.SimpleNamespace(
            sender_address=Address("0x1111111111111111111111111111111111111111")
        ),
        message_raw={"datetime": "2026-08-25T12:00:00+00:00"},
        u256=int,
        u32=int,
        u8=int,
    )
    root_state = RootState(lambda: gl.message.sender_address)
    gl.storage = types.SimpleNamespace(
        Root=types.SimpleNamespace(get=lambda: root_state)
    )
    gl._root_state = root_state
    genlayer.gl = gl
    genlayer.allow_storage = allow_storage
    genlayer.TreeMap = GenericDict
    genlayer.DynArray = GenericList
    genlayer.Address = Address
    genlayer.u256 = int
    genlayer.u32 = int
    genlayer.u8 = int
    genlayer.__all__ = ["gl", "allow_storage", "TreeMap", "DynArray", "Address", "u256", "u32", "u8"]
    sys.modules["genlayer"] = genlayer

    contract_path = (
        Path(__file__).parents[1] / "contracts" / "maintainer_succession_quorum_gate.py"
    )
    spec = importlib.util.spec_from_file_location("maintainer_succession_contract", contract_path)
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(module)
    yield module
    sys.modules.pop("maintainer_succession_contract", None)
    sys.modules.pop("genlayer", None)


@pytest.fixture()
def gate(contract_module):
    instance = contract_module.MaintainerSuccessionQuorumGate()
    instance.roles = GenericDict()
    instance.role_ids = GenericList()
    instance.voters = GenericList()
    instance.voter_map = GenericDict()
    instance.assessments = GenericDict()
    instance.assessment_counts = GenericDict()
    instance.role_assessment_keys = GenericDict()
    instance.latest_assessment_key = GenericDict()
    instance.ballots = GenericDict()
    instance.ballot_votes = GenericDict()
    instance.has_voted = GenericDict()
    instance.release_intents = GenericDict()
    instance.release_digests = GenericList()
    instance.release_approvals = GenericDict()
    instance.nonces = GenericDict()
    return instance
