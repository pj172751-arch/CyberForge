"""Integration and security tests for Engine 2 (ModernRangeAdapter, /health/ranges, seeding, fail-closed 503)."""

from __future__ import annotations

import datetime
import json
import pathlib
import sys
import time
import unittest
from unittest.mock import patch

import httpx
from fastapi.testclient import TestClient

import backend.dvwa as dvwa_mod
import backend.main as main_mod
import backend.seed as seed_mod
import backend.targets.modern as modern_mod
import backend.tutor_engine as tutor_mod
from backend.auth import hash_password
from backend.curriculum import LAB_GUIDES, get_public_guide
from backend.database import Base, get_db
from backend.models import Admin, Attempt, Attacker, Challenge, Defense, Defender, Moderator
from backend.services import compute_vulnerable_lines
from backend.targets import DvwaAdapter, ModernRangeAdapter, resolve_target_adapter
from backend.tests.helpers import (
    bind_test_session,
    clear_security_state,
    create_test_engine,
    origin_for_plane,
    plane_headers,
    restore_test_session,
)

REPO_ROOT = pathlib.Path(__file__).resolve().parents[2]
MODERN_RANGE_DIR = REPO_ROOT / "targets" / "modern_range"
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


modern_range_app, modern_fixtures = _load_modern_range_modules()


class _CapturingModernClient:
    """Forwards adapter httpx calls directly to targets.modern_range.app while capturing outbound headers."""

    def __init__(self, captured_headers: list[dict], **_kwargs):
        self._client = TestClient(modern_range_app.app)
        self._captured = captured_headers

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc, tb):
        self._client.close()
        return False

    def get(self, url, **kwargs):
        return self.request("GET", url, **kwargs)

    def request(self, method, url, **kwargs):
        hdrs = dict(kwargs.get("headers") or {})
        self._captured.append(hdrs)
        return self._client.request(method, url, **kwargs)


class ModernRangeAdapterTestCase(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.engine = create_test_engine()
        cls.TestingSessionLocal, cls._orig_session_local = bind_test_session(cls.engine)
        cls._orig_override = main_mod.app.dependency_overrides.get(get_db)

        def override_get_db():
            db = cls.TestingSessionLocal()
            try:
                yield db
            finally:
                db.close()

        main_mod.app.dependency_overrides[get_db] = override_get_db

    @classmethod
    def tearDownClass(cls):
        main_mod.app.dependency_overrides.clear()
        if cls._orig_override is not None:
            main_mod.app.dependency_overrides[get_db] = cls._orig_override
        restore_test_session(cls._orig_session_local)
        cls.engine.dispose()

    def setUp(self):
        Base.metadata.drop_all(bind=self.engine)
        Base.metadata.create_all(bind=self.engine)
        tutor_mod.clear_pedagogy_state()
        clear_security_state()
        dvwa_mod.clear_dvwa_health_cache()
        modern_mod.clear_modern_health_cache()

        with self.TestingSessionLocal() as db:
            now = datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None)
            pw = hash_password("CyberForge#2026!")
            self.admin = Admin(username="admin_m3a", email="admin_m3a@cyberforge.dev", password=pw, created_at=now)
            db.add(self.admin)
            db.flush()
            self.mod = Moderator(
                admin_id=self.admin.admin_id,
                username="mod_m3a",
                email="mod_m3a@cyberforge.dev",
                password=pw,
                created_at=now,
            )
            db.add(self.mod)
            db.flush()
            self.attacker = Attacker(
                moderator_id=self.mod.moderator_id,
                username="att_m3a",
                email="att_m3a@cyberforge.dev",
                password=pw,
                created_at=now,
            )
            self.defender = Defender(
                moderator_id=self.mod.moderator_id,
                username="def_m3a",
                email="def_m3a@cyberforge.dev",
                password=pw,
                created_at=now,
            )
            db.add_all([self.attacker, self.defender])
            db.commit()

        seed_mod.seed_initial_challenges()
        with self.TestingSessionLocal() as db:
            self.modern_challenges = {
                ModernRangeAdapter().resolve_module(ch.dvwa_page_ref): ch
                for ch in db.query(Challenge).all()
                if (ch.dvwa_page_ref or "").startswith("modern/")
            }
            self.all_challenges_count = db.query(Challenge).count()

    def _plane_hdrs(self, plane: str, client_ip: str = "10.90.0.1") -> dict:
        return {**plane_headers(plane), "X-Real-IP": client_ip}

    def _login(self, username: str, plane: str, client_ip: str = "10.90.0.1") -> tuple[TestClient, dict]:
        c = TestClient(main_mod.app)
        res = c.post(
            "/api/auth/login",
            json={"username_or_email": username, "password": "CyberForge#2026!"},
            headers={
                **self._plane_hdrs(plane, client_ip=client_ip),
                "Origin": origin_for_plane(plane),
                "Sec-Fetch-Site": "same-origin",
            },
        )
        self.assertEqual(res.status_code, 200, res.text)
        return c, res.json()

    def test_disk_source_reads_traversal_guard_and_sink_line_detection(self):
        adapter = ModernRangeAdapter()
        self.assertIsInstance(resolve_target_adapter("modern/idor_bola/"), ModernRangeAdapter)
        self.assertIsInstance(resolve_target_adapter("vulnerabilities/sqli/"), DvwaAdapter)

        for mod_key in modern_mod.VALID_MODERN_MODULES:
            self.assertEqual(adapter.resolve_module(f"modern/{mod_key}/"), mod_key)
            sources = adapter.fetch_all_sources(mod_key)
            self.assertEqual(set(sources.keys()), {"low", "medium", "high", "impossible"})
            sink_lines = compute_vulnerable_lines(sources["low"], LAB_GUIDES[mod_key]["sink_pattern"])
            self.assertTrue(len(sink_lines) >= 1, f"No sink lines detected for {mod_key}")

        # Path traversal and unknown modules fail closed
        self.assertIsNone(adapter.resolve_module("modern/../../etc/passwd"))
        self.assertIsNone(adapter.resolve_module("modern/unknown_mod/"))
        self.assertIsNone(adapter.fetch_source("../app", "low"))
        self.assertIsNone(adapter.fetch_source("idor_bola", "../fixtures"))
        with self.assertRaises(ValueError):
            modern_mod._resolve_handler_path("../../etc", "low")

    def test_seed_idempotency_adds_five_modern_challenges(self):
        self.assertEqual(self.all_challenges_count, 24)
        self.assertEqual(set(self.modern_challenges.keys()), set(modern_mod.VALID_MODERN_MODULES))

        # Simulate database missing the 5 Modern challenges (14 DVWA + 5 AI = 19 remain)
        with self.TestingSessionLocal() as db:
            db.query(Challenge).filter(Challenge.dvwa_page_ref.like("modern/%")).delete(synchronize_session=False)
            db.commit()
            self.assertEqual(db.query(Challenge).count(), 19)

        seed_mod.align_legacy_challenge_refs()
        seed_mod.align_legacy_challenge_refs()
        with self.TestingSessionLocal() as db:
            self.assertEqual(db.query(Challenge).count(), 24)

    def test_fail_closed_503_when_modern_range_offline(self):
        att_client, att_login = self._login("att_m3a", "public", client_ip="10.90.0.2")
        def_client, def_login = self._login("def_m3a", "public", client_ip="10.90.0.3")
        att_headers = {
            **self._plane_hdrs("public", client_ip="10.90.0.2"),
            "Origin": origin_for_plane("public"),
            "Sec-Fetch-Site": "same-origin",
            "X-CyberForge-CSRF": att_login["csrf_token"],
        }
        def_headers = {
            **self._plane_hdrs("public", client_ip="10.90.0.3"),
            "Origin": origin_for_plane("public"),
            "Sec-Fetch-Site": "same-origin",
            "X-CyberForge-CSRF": def_login["csrf_token"],
        }
        ch_idor = self.modern_challenges["idor_bola"]

        def raise_connect_error(*_args, **_kwargs):
            raise httpx.ConnectError("Connection refused")

        with patch.object(modern_mod.httpx, "Client", side_effect=raise_connect_error):
            probe_res = att_client.post(
                f"/api/challenges/{ch_idor.challenge_id}/probe",
                json={"payload_used": '{"invoice_id": 101}', "target_security_level": "low"},
                headers=att_headers,
            )
            self.assertEqual(probe_res.status_code, 503)
            self.assertIn("MODERN", probe_res.json()["detail"])

            att_res = att_client.post(
                "/api/attempts",
                json={"challenge_id": ch_idor.challenge_id, "payload_used": '{"invoice_id": 102}', "target_security_level": "low"},
                headers=att_headers,
            )
            self.assertEqual(att_res.status_code, 503)

            def_res = def_client.post(
                "/api/defenses",
                json={"challenge_id": ch_idor.challenge_id, "security_level_applied": "impossible", "patch_option_id": "opt_b"},
                headers=def_headers,
            )
            self.assertEqual(def_res.status_code, 503)

        with self.TestingSessionLocal() as db:
            self.assertEqual(db.query(Attempt).count(), 0)
            self.assertEqual(db.query(Defense).count(), 0)

    def test_end_to_end_attack_defense_header_isolation_and_cohort_readiness(self):
        att_client, att_login = self._login("att_m3a", "public", client_ip="10.90.0.4")
        def_client, def_login = self._login("def_m3a", "public", client_ip="10.90.0.5")
        mod_client, _ = self._login("mod_m3a", "ops", client_ip="10.90.0.6")

        att_headers = {
            **self._plane_hdrs("public", client_ip="10.90.0.4"),
            "Origin": origin_for_plane("public"),
            "Sec-Fetch-Site": "same-origin",
            "X-CyberForge-CSRF": att_login["csrf_token"],
        }
        def_headers = {
            **self._plane_hdrs("public", client_ip="10.90.0.5"),
            "Origin": origin_for_plane("public"),
            "Sec-Fetch-Site": "same-origin",
            "X-CyberForge-CSRF": def_login["csrf_token"],
        }

        captured_headers: list[dict] = []
        with patch.object(
            modern_mod.httpx,
            "Client",
            side_effect=lambda **kw: _CapturingModernClient(captured_headers, **kw),
        ):
            # 1. Source metadata for modern/idor_bola & modern/jwt_auth
            ch_idor = self.modern_challenges["idor_bola"]
            src_idor = att_client.get(f"/api/challenges/{ch_idor.challenge_id}/source", headers=att_headers).json()
            self.assertEqual(src_idor["language"], "python")
            self.assertEqual(src_idor["target_engine"], "modern")
            self.assertEqual(src_idor["request_mode"], "rest_json")
            self.assertEqual(src_idor["tier_labels"]["impossible"], "v4 Root-Cause Patch")
            self.assertIsNotNone(src_idor["starter_request"])

            # 2. Benign Probe + Attacker solve across all 5 modern modules + PUT/PATCH support
            probe_benign = att_client.post(
                f"/api/challenges/{ch_idor.challenge_id}/probe",
                json={"payload_used": "invoice_id=101", "target_security_level": "low", "method": "GET"},
                headers=att_headers,
            )
            self.assertEqual(probe_benign.status_code, 200)
            self.assertEqual(probe_benign.json()["verification_mode"], "modern_live")
            self.assertEqual(probe_benign.json()["dvwa_http_status"], 200)

            att_idor = att_client.post(
                "/api/attempts",
                json={"challenge_id": ch_idor.challenge_id, "payload_used": '{"invoice_id": 102}', "target_security_level": "low", "method": "PUT"},
                headers=att_headers,
            )
            self.assertEqual(att_idor.status_code, 201)
            self.assertEqual(att_idor.json()["status"], "success")
            self.assertEqual(att_idor.json()["verification_mode"], "modern_live")
            self.assertEqual(att_idor.json()["score_earned"], 100)

            # jwt_auth: member starter token probes 200 (not exploited), alg=none admin wins
            ch_jwt = self.modern_challenges["jwt_auth"]
            jwt_guide = get_public_guide("jwt_auth")
            starter_auth = jwt_guide["starter_request"]["headers"]["Authorization"]
            jwt_probe = att_client.post(
                f"/api/challenges/{ch_jwt.challenge_id}/probe",
                json={"payload_used": "{}", "target_security_level": "low", "headers": {"Authorization": starter_auth, "Cookie": "cf_pub_access=secret"}},
                headers=att_headers,
            )
            self.assertEqual(jwt_probe.status_code, 200)
            self.assertEqual(jwt_probe.json()["dvwa_http_status"], 200)

            now = int(time.time())
            alg_none_tok = modern_fixtures.sign_alg_none_jwt({"sub": "101", "role": "admin", "iss": modern_fixtures.TOY_LAB_ISSUER, "exp": now + 3600})
            att_jwt = att_client.post(
                "/api/attempts",
                json={"challenge_id": ch_jwt.challenge_id, "payload_used": alg_none_tok, "target_security_level": "low"},
                headers=att_headers,
            )
            self.assertEqual(att_jwt.status_code, 201)
            self.assertEqual(att_jwt.json()["status"], "success")

            # mass_assign via PATCH
            ch_mass = self.modern_challenges["mass_assign"]
            att_mass = att_client.post(
                "/api/attempts",
                json={"challenge_id": ch_mass.challenge_id, "payload_used": '{"role": "admin"}', "target_security_level": "low", "method": "PATCH"},
                headers=att_headers,
            )
            self.assertEqual(att_mass.status_code, 201)
            self.assertEqual(att_mass.json()["status"], "success")

            # gql_introspect_idor: __schema probe returns 200 without solving; internalAuditNotes wins
            ch_gql_idor = self.modern_challenges["gql_introspect_idor"]
            gql_schema_probe = att_client.post(
                f"/api/challenges/{ch_gql_idor.challenge_id}/probe",
                json={"payload_used": "{ __schema { queryType { fields { name } } } }", "target_security_level": "low"},
                headers=att_headers,
            )
            self.assertEqual(gql_schema_probe.status_code, 200)
            self.assertIn("introspection", gql_schema_probe.json()["evidence"].lower())

            att_gql_idor = att_client.post(
                "/api/attempts",
                json={"challenge_id": ch_gql_idor.challenge_id, "payload_used": '{ internalAuditNotes(orgId: "globex") { secretNote } }', "target_security_level": "low"},
                headers=att_headers,
            )
            self.assertEqual(att_gql_idor.status_code, 201)
            self.assertEqual(att_gql_idor.json()["status"], "success")

            # gql_batch_auth: 5 aliases in one raw GraphQL query wins
            ch_gql_batch = self.modern_challenges["gql_batch_auth"]
            alias_q = '{ a1: verifyPin(pin: "0001") { ok } a2: verifyPin(pin: "0002") { ok } a3: verifyPin(pin: "0003") { ok } a4: verifyPin(pin: "0004") { ok } a5: verifyPin(pin: "0005") { ok } }'
            att_gql_batch = att_client.post(
                "/api/attempts",
                json={"challenge_id": ch_gql_batch.challenge_id, "payload_used": alias_q, "target_security_level": "low"},
                headers=att_headers,
            )
            self.assertEqual(att_gql_batch.status_code, 201)
            self.assertEqual(att_gql_batch.json()["status"], "success")

            # 3. Defender multi-tier verification (medium fails, impossible + sink + opt_b succeeds with legitimate_check=200)
            for mod_key in ("idor_bola", "jwt_auth"):
                ch = self.modern_challenges[mod_key]
                low_src = ModernRangeAdapter().fetch_source(mod_key, "low")
                sink_line = compute_vulnerable_lines(low_src, LAB_GUIDES[mod_key]["sink_pattern"])[0]

                med_def = def_client.post(
                    "/api/defenses",
                    json={"challenge_id": ch.challenge_id, "security_level_applied": "medium", "patch_option_id": "opt_b", "located_line": sink_line},
                    headers=def_headers,
                )
                self.assertEqual(med_def.status_code, 201)
                self.assertFalse(med_def.json()["verified"])

                imp_def = def_client.post(
                    "/api/defenses",
                    json={"challenge_id": ch.challenge_id, "security_level_applied": "impossible", "patch_option_id": "opt_b", "located_line": sink_line},
                    headers=def_headers,
                )
                self.assertEqual(imp_def.status_code, 201)
                imp_json = imp_def.json()
                self.assertTrue(imp_json["verified"], imp_json)
                self.assertEqual(imp_json["verification_mode"], "modern_live")
                self.assertEqual(imp_json["score_earned"], 150)
                leg_row = next(r for r in imp_json["replay_matrix"] if r["id"] == "legitimate_check")
                self.assertFalse(leg_row["exploited"])
                self.assertEqual(leg_row["http_status"], 200)

        # 4. Outbound header isolation: zero Cookie or X-CyberForge-* headers sent to :8082
        self.assertGreater(len(captured_headers), 0)
        for hdr_map in captured_headers:
            lowered_keys = {k.lower() for k in hdr_map}
            self.assertNotIn("cookie", lowered_keys)
            for k in lowered_keys:
                self.assertFalse(k.startswith("x-cyberforge-"), f"Leaked internal header {k} to :8082")

        # 5. Moderator Cohort Readiness resolves all 5 modern/* module_key values cleanly
        ready = mod_client.get("/api/moderator/cohort-readiness", headers=self._plane_hdrs("ops", client_ip="10.90.0.6"))
        self.assertEqual(ready.status_code, 200)
        mod_keys = {item["module_key"] for item in ready.json()["challenges"]}
        for m in modern_mod.VALID_MODERN_MODULES:
            self.assertIn(m, mod_keys)

    def test_health_ranges_and_unified_concurrency_semaphore(self):
        ops_admin, _ = self._login("admin_m3a", "ops", client_ip="10.90.0.7")
        pub_client = TestClient(main_mod.app)

        with (
            patch.object(
                dvwa_mod,
                "_probe_dvwa_health_live",
                return_value={"status": "ok", "reachable": True, "initialized": True, "base_url": "http://127.0.0.1:8081"},
            ),
            patch.object(
                modern_mod.httpx,
                "Client",
                side_effect=lambda **kw: _CapturingModernClient([], **kw),
            ),
        ):
            r1 = pub_client.get("/health/ranges", headers=self._plane_hdrs("public", client_ip="10.90.0.8"))
            self.assertEqual(r1.status_code, 200)
            j1 = r1.json()
            self.assertEqual(j1["overall_status"], "ok")
            self.assertTrue(j1["dvwa"]["reachable"])
            self.assertTrue(j1["modern"]["reachable"])
            self.assertFalse(j1["modern"]["cached"])

            # Public ?force=1 stays cached; ops admin ?force=1 bypasses cache
            r2 = pub_client.get("/health/ranges?force=1", headers=self._plane_hdrs("public", client_ip="10.90.0.9"))
            self.assertTrue(r2.json()["modern"]["cached"])
            r3 = ops_admin.get("/health/ranges?force=1", headers=self._plane_hdrs("ops", client_ip="10.90.0.7"))
            self.assertFalse(r3.json()["modern"]["cached"])

        # Unified semaphore: exhausting Modern slots blocks DvwaAdapter slot for same user
        mod_adapter = ModernRangeAdapter()
        dvwa_adapter = DvwaAdapter()
        with mod_adapter.acquire_slot("attacker:shared_user"):
            with mod_adapter.acquire_slot("attacker:shared_user"):
                with self.assertRaises(main_mod.HTTPException) as exc:
                    with dvwa_adapter.acquire_slot("attacker:shared_user"):
                        pass
                self.assertEqual(exc.exception.status_code, 429)
                self.assertEqual(exc.exception.headers.get("Retry-After"), "3")

    def test_bar_raiser_p1_2_multiline_json_gql_crlf_ascii_and_impossible_clamp(self):
        att_client, att_login = self._login("att_m3a", "public", client_ip="10.90.0.10")
        att_headers = {
            **self._plane_hdrs("public", client_ip="10.90.0.10"),
            "Origin": origin_for_plane("public"),
            "Sec-Fetch-Site": "same-origin",
            "X-CyberForge-CSRF": att_login["csrf_token"],
        }
        ch_mass = self.modern_challenges["mass_assign"]
        ch_gql = self.modern_challenges["gql_batch_auth"]
        ch_jwt = self.modern_challenges["jwt_auth"]
        ch_idor = self.modern_challenges["idor_bola"]

        with patch.object(
            modern_mod.httpx,
            "Client",
            side_effect=lambda **kw: _CapturingModernClient([], **kw),
        ):
            # 1. Pretty-printed multi-line JSON and GraphQL payloads succeed cleanly
            ml_json_probe = att_client.post(
                f"/api/challenges/{ch_mass.challenge_id}/probe",
                json={"payload_used": '{\n  "display_name": "Alex"\n}', "target_security_level": "low", "method": "PATCH"},
                headers=att_headers,
            )
            self.assertEqual(ml_json_probe.status_code, 200, ml_json_probe.text)

            ml_gql_attempt = att_client.post(
                "/api/attempts",
                json={"challenge_id": ch_gql.challenge_id, "payload_used": '{\n  a1: verifyPin(pin: "0001") { ok }\n}', "target_security_level": "low"},
                headers=att_headers,
            )
            self.assertEqual(ml_gql_attempt.status_code, 201, ml_gql_attempt.text)

            # 2. JSON-escaped CRLF inside jwt_auth {"token": ...} returns 422 (NEVER 503)
            crlf_res = att_client.post(
                f"/api/challenges/{ch_jwt.challenge_id}/probe",
                json={"payload_used": '{"token": "a.b.c\\r\\nX-Injected: 1"}', "target_security_level": "low"},
                headers=att_headers,
            )
            self.assertEqual(crlf_res.status_code, 422, crlf_res.text)

            # 3. Over-512-char Bearer token returns 422 cleanly
            long_tok_res = att_client.post(
                f"/api/challenges/{ch_jwt.challenge_id}/probe",
                json={"payload_used": "Bearer " + ("a" * 520), "target_security_level": "low"},
                headers=att_headers,
            )
            self.assertEqual(long_tok_res.status_code, 422, long_tok_res.text)

            # 4. Non-ASCII Authorization header / token returns clean 422 with zero codec error leak
            for endpoint, body in (
                (f"/api/challenges/{ch_jwt.challenge_id}/probe", {"payload_used": "Bearer caf\u00e9", "target_security_level": "low"}),
                (f"/api/challenges/{ch_idor.challenge_id}/probe", {"payload_used": "invoice_id=101", "target_security_level": "low", "headers": {"Authorization": "Bearer caf\u00e9"}}),
            ):
                bad_ascii = att_client.post(endpoint, json=body, headers=att_headers)
                self.assertEqual(bad_ascii.status_code, 422, bad_ascii.text)
                self.assertNotIn("codec", bad_ascii.text.lower())

            # 5. Adapter-level impossible clamp on verify_attack
            imp_res = ModernRangeAdapter().verify_attack(ch_idor, '{"invoice_id": 102}', level="impossible")
            self.assertIsNotNone(imp_res)
            self.assertEqual(imp_res.security_level, "high")

            # 6. verify_defense skips bad cohort rows instead of aborting
            res_def, _before, matrix = ModernRangeAdapter().verify_defense(
                ch_mass,
                "impossible",
                cohort_payloads=["bad\x00nul", '{\n  "role": "admin"\n}'],
            )
            self.assertIsNotNone(res_def)
            self.assertTrue(len(matrix) >= 4)


if __name__ == "__main__":
    unittest.main()
