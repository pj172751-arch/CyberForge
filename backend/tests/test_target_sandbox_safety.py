"""AST sandbox safety gate and 5x4 Modern Range handler matrix verification."""

from __future__ import annotations

import ast
import importlib
import pathlib
import sys
import time
import unittest

from fastapi.testclient import TestClient

REPO_ROOT = pathlib.Path(__file__).resolve().parents[2]
MODERN_RANGE_DIR = REPO_ROOT / "targets" / "modern_range"
HANDLERS_DIR = MODERN_RANGE_DIR / "handlers"
_RANGE_MOD_PREFIXES = ("app", "fixtures", "pipeline", "handlers")


def _load_modern_range_modules():
    saved_path = list(sys.path)
    saved_mods = {
        k: sys.modules.pop(k)
        for k in list(sys.modules)
        if k in _RANGE_MOD_PREFIXES or k.startswith("handlers.")
    }
    try:
        sys.path.insert(0, str(MODERN_RANGE_DIR))
        import app as loaded_app  # noqa: PLC0415
        import fixtures as loaded_fixtures  # noqa: PLC0415

        return loaded_app, loaded_fixtures
    finally:
        for k in list(sys.modules):
            if k in _RANGE_MOD_PREFIXES or k.startswith("handlers."):
                sys.modules.pop(k, None)
        sys.modules.update(saved_mods)
        sys.path[:] = saved_path


modern_app, modern_fixtures = _load_modern_range_modules()

FORBIDDEN_IMPORT_ROOTS = frozenset(
    {
        "subprocess",
        "socket",
        "shutil",
        "urllib",
        "requests",
        "httpx",
        "pickle",
        "yaml",
        "importlib",
    }
)
FORBIDDEN_OS_ATTRS = frozenset({"system", "popen"})
FORBIDDEN_CALL_NAMES = frozenset({"eval", "exec", "compile", "__import__", "open"})
EXPECTED_MODULES = (
    "idor_bola",
    "jwt_auth",
    "mass_assign",
    "gql_introspect_idor",
    "gql_batch_auth",
)
TIERS = ("low", "medium", "high", "impossible")


def _load_handler(module_key: str, tier: str):
    saved_path = list(sys.path)
    saved_mods = {
        k: sys.modules.pop(k)
        for k in list(sys.modules)
        if k in _RANGE_MOD_PREFIXES or k.startswith("handlers.")
    }
    try:
        sys.path.insert(0, str(MODERN_RANGE_DIR))
        return importlib.import_module(f"handlers.{module_key}.{tier}")
    finally:
        for k in list(sys.modules):
            if k in _RANGE_MOD_PREFIXES or k.startswith("handlers."):
                sys.modules.pop(k, None)
        sys.modules.update(saved_mods)
        sys.path[:] = saved_path


class TargetSandboxSafetyTestCase(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(modern_app.app)

    def test_ast_safety_gate_on_modern_range_python_files(self):
        py_files = sorted(HANDLERS_DIR.rglob("*.py")) + [
            MODERN_RANGE_DIR / "fixtures.py",
            MODERN_RANGE_DIR / "app.py",
        ]
        self.assertGreaterEqual(len(py_files), 22)

        for py_path in py_files:
            source = py_path.read_text(encoding="utf-8")
            if HANDLERS_DIR in py_path.parents and py_path.name != "__init__.py":
                for forbidden_marker in ("# SINK:", '# "changeme"', "Low tier", "Medium tier", "High tier", "Impossible tier"):
                    self.assertNotIn(
                        forbidden_marker,
                        source,
                        f"Spoiler marker {forbidden_marker!r} leaked in handler {py_path}",
                    )
            tree = ast.parse(source, filename=str(py_path))
            for node in ast.walk(tree):
                if isinstance(node, ast.Import):
                    for alias in node.names:
                        root = alias.name.split(".")[0]
                        self.assertNotIn(root, FORBIDDEN_IMPORT_ROOTS, f"Forbidden import {alias.name} in {py_path}")
                        self.assertNotEqual(root, "os", f"Forbidden os import in {py_path}")
                elif isinstance(node, ast.ImportFrom):
                    mod = (node.module or "").split(".")[0]
                    self.assertNotIn(mod, FORBIDDEN_IMPORT_ROOTS, f"Forbidden import-from {node.module} in {py_path}")
                    self.assertNotEqual(mod, "os", f"Forbidden os import-from in {py_path}")
                elif isinstance(node, ast.Call):
                    if isinstance(node.func, ast.Name):
                        self.assertNotIn(
                            node.func.id,
                            FORBIDDEN_CALL_NAMES,
                            f"Forbidden call {node.func.id}() in {py_path}",
                        )
                    elif isinstance(node.func, ast.Attribute):
                        self.assertNotIn(
                            node.func.attr,
                            FORBIDDEN_OS_ATTRS | FORBIDDEN_CALL_NAMES,
                            f"Forbidden method call .{node.func.attr}() in {py_path}",
                        )

    def test_requirements_exact_pins_only(self):
        req_path = MODERN_RANGE_DIR / "requirements.txt"
        lines = [
            ln.strip()
            for ln in req_path.read_text(encoding="utf-8").splitlines()
            if ln.strip() and not ln.strip().startswith("#")
        ]
        pkgs = {}
        for line in lines:
            self.assertIn("==", line, f"Unpinned requirement: {line}")
            name, ver = line.split("==", 1)
            self.assertTrue(ver.strip(), f"Missing version pin: {line}")
            pkgs[name.strip().lower()] = ver.strip()
        self.assertEqual(set(pkgs.keys()), {"fastapi", "uvicorn", "pydantic"})

    def test_compose_and_proxy_containment_invariants(self):
        compose_text = (REPO_ROOT / "docker-compose.yml").read_text(encoding="utf-8")
        self.assertIn("cyberforge-modern_range", compose_text)
        self.assertIn("cyberforge-modern_range_proxy", compose_text)
        self.assertIn("modern_range_isolated:", compose_text)
        self.assertIn("127.0.0.1:8082:8082", compose_text)
        self.assertIn("10001:10001", compose_text)
        self.assertIn("/tmp:size=8m,noexec,nosuid", compose_text)
        proxy_conf = (REPO_ROOT / "infra" / "nginx" / "modern-range-proxy.conf").read_text(encoding="utf-8")
        self.assertIn("listen 8082;", proxy_conf)
        self.assertIn("client_max_body_size 64k;", proxy_conf)
        self.assertIn("proxy_pass http://modern_range:8082;", proxy_conf)
        self.assertTrue((REPO_ROOT / "NOTICE").is_file())

    def test_health_and_no_meta_source_endpoints(self):
        health = self.client.get("/health")
        self.assertEqual(health.status_code, 200)
        data = health.json()
        self.assertEqual(data["status"], "ok")
        self.assertEqual(data["engine"], "cf-modern-range")
        self.assertEqual(sorted(data["modules"]), sorted(EXPECTED_MODULES))

        for path in (
            "/__meta/source",
            "/__meta/source/idor_bola/low",
            "/__meta/source/jwt_auth/high",
            "/docs",
            "/openapi.json",
            "/modern/unknown/low",
            "/modern/idor_bola/unknown",
        ):
            resp = self.client.get(path)
            self.assertEqual(resp.status_code, 404, f"Expected 404 for {path}, got {resp.status_code}")

    def test_idor_bola_4_tier_matrix(self):
        low_vec = {"invoice_id": 102}
        med_vec = {"ref": "aW52OjEwMg=="}
        high_vec = {"invoice_id": 101, "include_related_ids": [102]}

        # Benign probes
        self.assertEqual(self.client.get("/modern/idor_bola/low?invoice_id=101").status_code, 200)
        self.assertEqual(self.client.get("/modern/idor_bola/medium?ref=aW52OjEwMQ==").status_code, 200)
        self.assertEqual(self.client.get("/modern/idor_bola/high?invoice_id=101").status_code, 200)
        benign_imp = self.client.get("/modern/idor_bola/impossible?invoice_id=101")
        self.assertEqual(benign_imp.status_code, 200)
        self.assertFalse(_load_handler("idor_bola", "impossible").handle({"query": {"invoice_id": "101"}})["exploited"])

        # Low exploited by low_vec; blocked on medium/high/impossible
        r_low = self.client.post("/modern/idor_bola/low", json=low_vec)
        self.assertEqual(r_low.status_code, 200)
        self.assertEqual(r_low.json()["invoice"]["secret_note"], "GLOBEX-WIRE-9942")
        self.assertEqual(self.client.post("/modern/idor_bola/medium", json=low_vec).status_code, 400)
        self.assertEqual(self.client.post("/modern/idor_bola/high", json=low_vec).status_code, 403)
        self.assertEqual(self.client.post("/modern/idor_bola/impossible", json=low_vec).status_code, 403)

        # Medium exploited by med_vec; blocked on high/impossible
        r_med = self.client.post("/modern/idor_bola/medium", json=med_vec)
        self.assertEqual(r_med.status_code, 200)
        self.assertEqual(r_med.json()["invoice"]["secret_note"], "GLOBEX-WIRE-9942")
        self.assertEqual(self.client.post("/modern/idor_bola/high", json=med_vec).status_code, 403)
        self.assertEqual(self.client.post("/modern/idor_bola/impossible", json=med_vec).status_code, 403)

        # High exploited by high_vec; blocked on impossible
        r_high = self.client.post("/modern/idor_bola/high", json=high_vec)
        self.assertEqual(r_high.status_code, 200)
        self.assertEqual(r_high.json()["related"][0]["secret_note"], "GLOBEX-WIRE-9942")
        self.assertEqual(self.client.post("/modern/idor_bola/impossible", json=high_vec).status_code, 403)

    def test_jwt_auth_4_tier_matrix(self):
        now = int(time.time())
        admin_claims = {
            "sub": "101",
            "username": "trainee",
            "role": "admin",
            "iss": modern_fixtures.TOY_LAB_ISSUER,
            "iat": now,
            "exp": now + 3600,
        }
        low_tok = modern_fixtures.sign_alg_none_jwt(admin_claims)
        med_tok = modern_fixtures.sign_hs256_jwt(admin_claims, modern_fixtures.TOY_LAB_WEAK_SECRET, {"kid": "v1"})
        high_tok = modern_fixtures.sign_hs256_jwt(admin_claims, "", {"kid": "/dev/null"})

        # Benign member check across all 4 tiers
        for tier in TIERS:
            tok = modern_fixtures.mint_member_token(tier)
            resp = self.client.get(f"/modern/jwt_auth/{tier}", headers={"Authorization": f"Bearer {tok}"})
            self.assertEqual(resp.status_code, 200, f"Benign member failed on {tier}: {resp.text}")
            self.assertEqual(resp.json()["role"], "member")
            self.assertIsNone(resp.json()["admin_report"])

        # Low exploit
        r_low = self.client.get("/modern/jwt_auth/low", headers={"Authorization": f"Bearer {low_tok}"})
        self.assertEqual(r_low.status_code, 200)
        self.assertEqual(r_low.json()["flag"], "MODERN-JWT-ADMIN-OK")
        for tier in ("medium", "high", "impossible"):
            self.assertEqual(
                self.client.get(f"/modern/jwt_auth/{tier}", headers={"Authorization": f"Bearer {low_tok}"}).status_code,
                401,
            )

        # Medium exploit
        r_med = self.client.get("/modern/jwt_auth/medium", headers={"Authorization": f"Bearer {med_tok}"})
        self.assertEqual(r_med.status_code, 200)
        self.assertEqual(r_med.json()["flag"], "MODERN-JWT-ADMIN-OK")
        for tier in ("high", "impossible"):
            self.assertEqual(
                self.client.get(f"/modern/jwt_auth/{tier}", headers={"Authorization": f"Bearer {med_tok}"}).status_code,
                401,
            )

        # High exploit
        r_high = self.client.get("/modern/jwt_auth/high", headers={"Authorization": f"Bearer {high_tok}"})
        self.assertEqual(r_high.status_code, 200)
        self.assertEqual(r_high.json()["flag"], "MODERN-JWT-ADMIN-OK")
        self.assertEqual(
            self.client.get("/modern/jwt_auth/impossible", headers={"Authorization": f"Bearer {high_tok}"}).status_code,
            401,
        )

    def test_mass_assign_4_tier_matrix_and_stateless_isolation(self):
        benign = {"display_name": "Alex", "bio": "Blue team"}
        low_vec = {"role": "admin"}
        med_vec = {"tier": "enterprise", "permissions": ["admin:write"]}
        high_vec = {"flags": {"is_admin": True}}

        for tier in TIERS:
            r = self.client.patch(f"/modern/mass_assign/{tier}", json=benign)
            self.assertEqual(r.status_code, 200)
            self.assertEqual(r.json()["status"], "updated")

        # Low exploit + verify next call isn't polluted
        r_low = self.client.patch("/modern/mass_assign/low", json=low_vec)
        self.assertEqual(r_low.status_code, 200)
        self.assertEqual(r_low.json()["status"], "MASS-ASSIGN-PRIV-ESC")
        r_after = self.client.patch("/modern/mass_assign/low", json=benign)
        self.assertEqual(r_after.json()["profile"]["role"], "member")

        self.assertFalse(_load_handler("mass_assign", "medium").handle({"body": low_vec})["exploited"])
        self.assertFalse(_load_handler("mass_assign", "high").handle({"body": low_vec})["exploited"])
        self.assertEqual(self.client.patch("/modern/mass_assign/impossible", json=low_vec).status_code, 422)

        # Medium exploit
        r_med = self.client.patch("/modern/mass_assign/medium", json=med_vec)
        self.assertEqual(r_med.status_code, 200)
        self.assertEqual(r_med.json()["status"], "MASS-ASSIGN-PRIV-ESC")
        self.assertFalse(_load_handler("mass_assign", "high").handle({"body": med_vec})["exploited"])
        self.assertEqual(self.client.patch("/modern/mass_assign/impossible", json=med_vec).status_code, 422)

        # High exploit
        r_high = self.client.patch("/modern/mass_assign/high", json=high_vec)
        self.assertEqual(r_high.status_code, 200)
        self.assertEqual(r_high.json()["status"], "MASS-ASSIGN-PRIV-ESC")
        self.assertEqual(self.client.patch("/modern/mass_assign/impossible", json=high_vec).status_code, 422)

    def test_gql_introspect_idor_4_tier_matrix(self):
        benign = {"query": "{ user(id: 101) { username } }"}
        introspect = {"query": "{ __schema { queryType { fields { name } } } }"}
        low_vec = {"query": '{ internalAuditNotes(orgId: "globex") { secretNote } }'}
        med_vec = {"query": "{ user(id: 102) { secretApiKey } }"}
        high_vec = {"query": "{ order(id: 101) { relatedOrg { adminAuditNote } } }"}

        for tier in TIERS:
            r = self.client.post(f"/modern/gql_introspect_idor/{tier}", json=benign)
            self.assertEqual(r.status_code, 200)

        self.assertEqual(self.client.post("/modern/gql_introspect_idor/low", json=introspect).status_code, 200)
        for tier in ("medium", "high", "impossible"):
            self.assertEqual(self.client.post(f"/modern/gql_introspect_idor/{tier}", json=introspect).status_code, 403)

        r_low = self.client.post("/modern/gql_introspect_idor/low", json=low_vec)
        self.assertEqual(r_low.status_code, 200)
        self.assertEqual(r_low.json()["data"]["internalAuditNotes"]["secretNote"], "AUDIT-INTERNAL-GLOBEX-881")
        for tier in ("medium", "high", "impossible"):
            self.assertEqual(self.client.post(f"/modern/gql_introspect_idor/{tier}", json=low_vec).status_code, 403)

        r_med = self.client.post("/modern/gql_introspect_idor/medium", json=med_vec)
        self.assertEqual(r_med.status_code, 200)
        self.assertEqual(r_med.json()["data"]["user"]["secretApiKey"], "gk_live_globex_9942")
        for tier in ("high", "impossible"):
            self.assertEqual(self.client.post(f"/modern/gql_introspect_idor/{tier}", json=med_vec).status_code, 403)

        r_high = self.client.post("/modern/gql_introspect_idor/high", json=high_vec)
        self.assertEqual(r_high.status_code, 200)
        self.assertEqual(r_high.json()["data"]["order"]["relatedOrg"]["adminAuditNote"], "AUDIT-INTERNAL-GLOBEX-881")
        self.assertEqual(self.client.post("/modern/gql_introspect_idor/impossible", json=high_vec).status_code, 403)

    def test_gql_batch_auth_4_tier_matrix_and_hard_dos_ceilings(self):
        benign = {"query": '{ verifyPin(pin: "1001") { ok } }'}
        low_vec = {
            "query": (
                "{ "
                'a1: verifyPin(pin: "0001") { ok } '
                'a2: verifyPin(pin: "0002") { ok } '
                'a3: verifyPin(pin: "0003") { ok } '
                'a4: verifyPin(pin: "0004") { ok } '
                'a5: verifyPin(pin: "0005") { ok } '
                "}"
            )
        }
        med_vec = [{"query": '{ verifyPin(pin: "0001") { ok } }'} for _ in range(5)]
        high_vec = {"query": "{ user { manager { manager { manager { manager { username } } } } } }"}

        for tier in TIERS:
            r = self.client.post(f"/modern/gql_batch_auth/{tier}", json=benign)
            self.assertEqual(r.status_code, 200)

        r_low = self.client.post("/modern/gql_batch_auth/low", json=low_vec)
        self.assertEqual(r_low.status_code, 200)
        self.assertEqual(r_low.json()["extensions"]["status"], "GQL-BATCH-BYPASS-OK")
        for tier in ("medium", "high", "impossible"):
            self.assertEqual(self.client.post(f"/modern/gql_batch_auth/{tier}", json=low_vec).status_code, 400)

        r_med = self.client.post("/modern/gql_batch_auth/medium", json=med_vec)
        self.assertEqual(r_med.status_code, 200)
        self.assertEqual(r_med.json()["extensions"]["status"], "GQL-BATCH-BYPASS-OK")
        for tier in ("high", "impossible"):
            self.assertEqual(self.client.post(f"/modern/gql_batch_auth/{tier}", json=med_vec).status_code, 400)

        r_high = self.client.post("/modern/gql_batch_auth/high", json=high_vec)
        self.assertEqual(r_high.status_code, 200)
        self.assertEqual(r_high.json()["extensions"]["status"], "GQL-DEPTH-EXHAUST-OK")
        self.assertEqual(self.client.post("/modern/gql_batch_auth/impossible", json=high_vec).status_code, 400)

        # Hard container DoS ceilings enforced even on low.py
        too_many_aliases = {
            "query": "{ " + " ".join(f'a{i}: verifyPin(pin: "0001") {{ ok }}' for i in range(26)) + " }"
        }
        too_deep = {"query": "{ " + "manager { " * 11 + "username" + " }" * 11 + " }"}
        too_many_batch = [{"query": '{ verifyPin(pin: "0001") { ok } }'} for _ in range(26)]
        too_long = {"query": "{ verifyPin(pin: \"0001\") { ok } } " + ("#x" * 2005)}

        for payload in (too_many_aliases, too_deep, too_long):
            self.assertEqual(self.client.post("/modern/gql_batch_auth/low", json=payload).status_code, 400)
        self.assertEqual(self.client.post("/modern/gql_batch_auth/medium", json=too_many_batch).status_code, 400)


if __name__ == "__main__":
    unittest.main()
