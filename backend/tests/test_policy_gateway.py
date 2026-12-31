import datetime
import unittest
from types import SimpleNamespace

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from starlette.datastructures import Headers

import backend.main as main_mod
import backend.policy as policy_mod
import backend.security as sec
from backend.auth import hash_password
from backend.database import Base, get_db
from backend.models import Admin, Alert, Attempt, Attacker, Challenge, Defender, Defense, Moderator


class PolicyGatewayTestCase(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.engine = create_engine(
            "sqlite:///:memory:",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(bind=cls.engine)
        cls.TestingSessionLocal = sessionmaker(
            autocommit=False,
            autoflush=False,
            bind=cls.engine,
        )
        cls._orig_session_local = main_mod.SessionLocal
        main_mod.SessionLocal = cls.TestingSessionLocal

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
        main_mod.SessionLocal = cls._orig_session_local
        cls.engine.dispose()

    def setUp(self):
        Base.metadata.drop_all(bind=self.engine)
        Base.metadata.create_all(bind=self.engine)
        with sec._jail_lock:
            sec._ip_strikes.clear()
            sec._jailed_ips.clear()
        with sec._rate_limit_lock:
            sec._rate_buckets.clear()
        with sec._revocation_lock:
            sec._revoked_jtis.clear()
            sec._refresh_families.clear()

        with self.TestingSessionLocal() as db:
            now = datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None)
            pw = hash_password("CyberForge#2026!")

            self.admin = Admin(
                username="root_admin",
                email="root@cyberforge.local",
                password=pw,
                created_at=now,
            )
            db.add(self.admin)
            db.flush()

            self.mod_a = Moderator(
                admin_id=self.admin.admin_id,
                username="mod_alpha",
                email="mod_a@cyberforge.local",
                password=pw,
                created_at=now,
            )
            self.mod_b = Moderator(
                admin_id=self.admin.admin_id,
                username="mod_beta",
                email="mod_b@cyberforge.local",
                password=pw,
                created_at=now,
            )
            db.add_all([self.mod_a, self.mod_b])
            db.flush()

            self.att_a = Attacker(
                moderator_id=self.mod_a.moderator_id,
                username="att_alpha",
                email="att_a@cyberforge.local",
                password=pw,
                created_at=now,
            )
            self.att_b = Attacker(
                moderator_id=self.mod_b.moderator_id,
                username="att_beta",
                email="att_b@cyberforge.local",
                password=pw,
                created_at=now,
            )
            self.att_unassigned = Attacker(
                moderator_id=None,
                username="att_selfreg",
                email="att_self@cyberforge.local",
                password=pw,
                created_at=now,
            )
            self.def_a = Defender(
                moderator_id=self.mod_a.moderator_id,
                username="def_alpha",
                email="def_a@cyberforge.local",
                password=pw,
                created_at=now,
            )
            db.add_all([self.att_a, self.att_b, self.att_unassigned, self.def_a])
            db.flush()

            self.ch_a = Challenge(
                moderator_id=self.mod_a.moderator_id,
                title="Mod A SQLi",
                vulnerability_type="SQLi",
                difficulty="Medium",
                dvwa_page_ref="vulnerabilities/sqli/",
                reference_payload="' OR '1'='1",
            )
            self.ch_b = Challenge(
                moderator_id=self.mod_b.moderator_id,
                title="Mod B XSS",
                vulnerability_type="XSS",
                difficulty="Easy",
                dvwa_page_ref="vulnerabilities/xss_r/",
                reference_payload="<script>alert(1)</script>",
            )
            self.ch_unassigned = Challenge(
                moderator_id=None,
                title="Shared LFI",
                vulnerability_type="LFI",
                difficulty="Medium",
                dvwa_page_ref="vulnerabilities/fi/?page=",
                reference_payload="../../../../../etc/passwd",
            )
            db.add_all([self.ch_a, self.ch_b, self.ch_unassigned])
            db.flush()

            db.add_all(
                [
                    Attempt(
                        attacker_id=self.att_a.attacker_id,
                        challenge_id=self.ch_a.challenge_id,
                        payload_used="' OR '1'='1",
                        status="success",
                        timestamp=now,
                        score_earned=100,
                    ),
                    Attempt(
                        attacker_id=self.att_b.attacker_id,
                        challenge_id=self.ch_b.challenge_id,
                        payload_used="<script>alert(1)</script>",
                        status="success",
                        timestamp=now,
                        score_earned=50,
                    ),
                    Alert(
                        challenge_id=self.ch_a.challenge_id,
                        alert_type="DEFENSE_APPLIED",
                        message="Mod A challenge hardened",
                        timestamp=now,
                    ),
                    Alert(
                        challenge_id=self.ch_b.challenge_id,
                        alert_type="DEFENSE_APPLIED",
                        message="Mod B secret challenge alert",
                        timestamp=now,
                    ),
                    Alert(
                        challenge_id=None,
                        alert_type="GOVERNANCE_AUDIT",
                        message="Admin audit secret event",
                        timestamp=now,
                    ),
                    Alert(
                        challenge_id=None,
                        alert_type="RECON_BLOCKED",
                        message="Blocked recon probe /.env from 198.51.100.77",
                        timestamp=now,
                    ),
                ]
            )
            db.commit()
            for obj in (
                self.admin,
                self.mod_a,
                self.mod_b,
                self.att_a,
                self.att_b,
                self.att_unassigned,
                self.def_a,
                self.ch_a,
                self.ch_b,
                self.ch_unassigned,
            ):
                db.refresh(obj)

        self.client = TestClient(main_mod.app)

    def _plane_headers(self, plane: str, sig_override: str | None = None) -> dict:
        sig = sig_override if sig_override is not None else sec.compute_plane_signature(plane)
        return {
            "X-CyberForge-Plane": plane,
            "X-CyberForge-Gateway-Sig": sig,
        }

    def _origin_for_plane(self, plane: str) -> str:
        return "http://127.0.0.1:8443" if plane == "ops" else "http://127.0.0.1:8080"

    def _login(self, username: str, plane: str, client_ip: str | None = None) -> tuple[TestClient, dict]:
        c = TestClient(main_mod.app)
        headers = {
            **self._plane_headers(plane),
            "Origin": self._origin_for_plane(plane),
            "Sec-Fetch-Site": "same-origin",
        }
        if client_ip:
            headers["X-Real-IP"] = client_ip
        res = c.post(
            "/api/auth/login",
            json={"username_or_email": username, "password": "CyberForge#2026!"},
            headers=headers,
        )
        return c, res.json() if res.status_code == 200 else {"status_code": res.status_code, "body": res.json()}

    def test_auth_me_silent_missing_vs_forged_token_strikes(self):
        pub_headers = {**self._plane_headers("public"), "X-Real-IP": "10.20.30.40"}
        for _ in range(25):
            r = self.client.get("/api/auth/me", headers=pub_headers)
            self.assertEqual(r.status_code, 401)

        with sec._jail_lock:
            self.assertEqual(len(sec._ip_strikes.get("10.20.30.40", [])), 0)
            self.assertNotIn("10.20.30.40", sec._jailed_ips)

        bad_headers = {
            **self._plane_headers("public"),
            "X-Real-IP": "10.20.30.41",
            "Authorization": "Bearer eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0.eyJzdWIiOiIxIn0.",
        }
        for _ in range(20):
            r = self.client.get("/api/auth/me", headers=bad_headers)
            self.assertIn(r.status_code, (401, 429))

        blocked = self.client.get("/api/auth/me", headers=bad_headers)
        self.assertEqual(blocked.status_code, 429)

    def test_cross_plane_cors_fetch_metadata_and_corp(self):
        # P0-1: Public Origin on Ops plane is rejected for GET, OPTIONS, and POST with zero ACAO header
        ops_preflight = self.client.options(
            "/api/moderators",
            headers={
                **self._plane_headers("ops"),
                "Origin": "http://127.0.0.1:8080",
                "Access-Control-Request-Method": "GET",
            },
        )
        self.assertEqual(ops_preflight.status_code, 403)
        self.assertNotIn("access-control-allow-origin", ops_preflight.headers)

        ops_get_from_pub = self.client.get(
            "/api/moderators",
            headers={
                **self._plane_headers("ops"),
                "Origin": "http://127.0.0.1:8080",
                "Sec-Fetch-Site": "same-site",
            },
        )
        self.assertEqual(ops_get_from_pub.status_code, 403)
        self.assertNotIn("access-control-allow-origin", ops_get_from_pub.headers)
        self.assertEqual(ops_get_from_pub.headers.get("cross-origin-resource-policy"), "same-origin")

        # Valid same-plane Origin receives ACAO + CORP: same-origin
        valid_pub_preflight = self.client.options(
            "/api/challenges",
            headers={
                **self._plane_headers("public"),
                "Origin": "http://127.0.0.1:8080",
                "Sec-Fetch-Site": "same-origin",
            },
        )
        self.assertEqual(valid_pub_preflight.status_code, 204)
        self.assertEqual(valid_pub_preflight.headers.get("access-control-allow-origin"), "http://127.0.0.1:8080")
        self.assertEqual(valid_pub_preflight.headers.get("cross-origin-resource-policy"), "same-origin")

    def test_namespaced_cookies_cross_plane_isolation_and_dead_cookie_cleanup(self):
        # P0-2 & P1-3 & P1-5
        self.assertNotEqual(sec._EPHEMERAL_JWT_SECRET, sec._EPHEMERAL_GATEWAY_SECRET)

        admin_client, admin_login = self._login("root_admin", "ops")
        self.assertIsNone(admin_login.get("access_token"))
        self.assertIn("cyberforge_ops_session", admin_client.cookies)
        self.assertIn("cyberforge_ops_csrf", admin_client.cookies)
        self.assertNotIn("cyberforge_pub_session", admin_client.cookies)

        # Simulate a browser on :8080 (same host 127.0.0.1) carrying Admin's ops cookies:
        # Public /api/auth/me must ignore ops cookies (return 401), AND Public /api/auth/refresh
        # must NOT revoke Admin's live ops session even if someone replays the ops refresh value!
        ops_refresh_val = admin_client.cookies.get("cyberforge_ops_refresh")
        pub_browser = TestClient(main_mod.app)
        pub_browser.cookies.set("cyberforge_ops_session", admin_client.cookies.get("cyberforge_ops_session"))
        pub_browser.cookies.set("cyberforge_ops_refresh", ops_refresh_val, path="/api/auth")
        pub_browser.cookies.set("cyberforge_ops_csrf", admin_login["csrf_token"])

        me_pub = pub_browser.get("/api/auth/me", headers=self._plane_headers("public"))
        self.assertEqual(me_pub.status_code, 401)

        # Replay ops refresh token as if it were in pub_refresh cookie -> rejected 401, pub cookies cleared,
        # and Admin's ops session STILL works!
        pub_browser.cookies.set("cyberforge_pub_refresh", ops_refresh_val, path="/api/auth")
        pub_browser.cookies.set("cyberforge_pub_csrf", "dead-csrf")
        ref_pub = pub_browser.post(
            "/api/auth/refresh",
            headers={
                **self._plane_headers("public"),
                "Origin": "http://127.0.0.1:8080",
                "Sec-Fetch-Site": "same-origin",
                "X-CyberForge-CSRF": "dead-csrf",
            },
        )
        self.assertEqual(ref_pub.status_code, 401)
        set_cookie_str = " | ".join(ref_pub.headers.get_list("set-cookie"))
        self.assertIn("cyberforge_pub_session=", set_cookie_str)
        self.assertIn("cyberforge_pub_refresh=", set_cookie_str)
        self.assertIn("cyberforge_pub_csrf=", set_cookie_str)

        # Admin's ops session remains completely intact and usable!
        still_alive = admin_client.get("/api/auth/me", headers=self._plane_headers("ops"))
        self.assertEqual(still_alive.status_code, 200)
        self.assertEqual(still_alive.json()["user"]["username"], "root_admin")

    def test_gateway_plane_auth_csrf_bearer_and_anti_spoof(self):
        # Spoofed ops header without valid sig -> admin login fails with uniform 401
        spoofed = self.client.post(
            "/api/auth/login",
            json={"username_or_email": "root_admin", "password": "CyberForge#2026!"},
            headers={
                "X-CyberForge-Plane": "ops",
                "X-CyberForge-Gateway-Sig": "deadbeef" * 8,
                "Origin": "http://127.0.0.1:8080",
                "Sec-Fetch-Site": "same-origin",
            },
        )
        self.assertEqual(spoofed.status_code, 401)
        self.assertEqual(spoofed.json()["detail"], "Invalid username/email or password")

        # Public plane rejects admin login identically
        pub_admin = self.client.post(
            "/api/auth/login",
            json={"username_or_email": "root_admin", "password": "CyberForge#2026!"},
            headers={
                **self._plane_headers("public"),
                "Origin": "http://127.0.0.1:8080",
                "Sec-Fetch-Site": "same-origin",
            },
        )
        self.assertEqual(pub_admin.status_code, 401)

        # Ops plane rejects attacker login and rejects registration with 403
        ops_att = self.client.post(
            "/api/auth/login",
            json={"username_or_email": "att_alpha", "password": "CyberForge#2026!"},
            headers={
                **self._plane_headers("ops"),
                "Origin": "http://127.0.0.1:8443",
                "Sec-Fetch-Site": "same-origin",
            },
        )
        self.assertEqual(ops_att.status_code, 401)

        ops_reg = self.client.post(
            "/api/auth/register",
            json={
                "username": "sneaky_ops",
                "email": "sneaky@cyberforge.io",
                "password": "ValidPassword#2026",
                "role": "attacker",
                "age": 21,
                "accepted_terms": True,
            },
            headers={
                **self._plane_headers("ops"),
                "Origin": "http://127.0.0.1:8443",
                "Sec-Fetch-Site": "same-origin",
            },
        )
        self.assertEqual(ops_reg.status_code, 403)

        # P0-6: Missing Origin + missing Sec-Fetch-Site rejected even with valid gateway sig
        missing_origin = self.client.post(
            "/api/auth/login",
            json={"username_or_email": "att_alpha", "password": "CyberForge#2026!"},
            headers=self._plane_headers("public"),
        )
        self.assertEqual(missing_origin.status_code, 403)

        # P0-6: Missing Origin WITH valid gateway sig AND explicit Sec-Fetch-Site: same-origin succeeds
        same_origin_proxy = self.client.post(
            "/api/auth/login",
            json={"username_or_email": "att_alpha", "password": "CyberForge#2026!"},
            headers={**self._plane_headers("public"), "Sec-Fetch-Site": "same-origin"},
        )
        self.assertEqual(same_origin_proxy.status_code, 200)
        self.assertIsNone(same_origin_proxy.json().get("access_token"))

        # P0-6: Dummy Bearer header cannot bypass CSRF on /api/auth/logout or cookie-backed mutations
        att_client, att_login = self._login("att_alpha", "public")
        bearer_logout = att_client.post(
            "/api/auth/logout",
            headers={
                **self._plane_headers("public"),
                "Origin": "http://127.0.0.1:8080",
                "Sec-Fetch-Site": "same-origin",
                "Authorization": "Bearer dummy-token",
            },
        )
        self.assertEqual(bearer_logout.status_code, 403)
        # Verify attacker's refresh session was NOT revoked by that blocked logout
        refresh_ok = att_client.post(
            "/api/auth/refresh",
            headers={
                **self._plane_headers("public"),
                "Origin": "http://127.0.0.1:8080",
                "Sec-Fetch-Site": "same-origin",
                "X-CyberForge-CSRF": att_login["csrf_token"],
            },
        )
        self.assertEqual(refresh_ok.status_code, 200)

    def test_register_rejects_missing_or_false_terms(self):
        pub_headers = {
            **self._plane_headers("public"),
            "Origin": "http://127.0.0.1:8080",
            "Sec-Fetch-Site": "same-origin",
        }
        with self.TestingSessionLocal() as db:
            before_count = db.query(Attacker).count()

        omitted = self.client.post(
            "/api/auth/register",
            json={
                "username": "no_terms_user",
                "email": "noterms@cyberforge.io",
                "password": "ValidPassword#2026",
                "role": "attacker",
                "age": 21,
            },
            headers=pub_headers,
        )
        self.assertEqual(omitted.status_code, 422)

        declined = self.client.post(
            "/api/auth/register",
            json={
                "username": "false_terms_user",
                "email": "falseterms@cyberforge.io",
                "password": "ValidPassword#2026",
                "role": "attacker",
                "age": 21,
                "accepted_terms": False,
            },
            headers=pub_headers,
        )
        self.assertEqual(declined.status_code, 422)

        with self.TestingSessionLocal() as db:
            self.assertEqual(db.query(Attacker).count(), before_count)

    def test_register_accepts_terms_and_logs_governance_audit(self):
        pub_headers = {
            **self._plane_headers("public"),
            "Origin": "http://127.0.0.1:8080",
            "Sec-Fetch-Site": "same-origin",
        }
        res = self.client.post(
            "/api/auth/register",
            json={
                "username": "terms_ok_user",
                "email": "termsok@cyberforge.io",
                "password": "ValidPassword#2026",
                "role": "attacker",
                "age": 21,
                "accepted_terms": True,
            },
            headers=pub_headers,
        )
        self.assertEqual(res.status_code, 201)
        created_id = res.json()["user"]["id"]
        self.assertEqual(res.json()["user"]["age"], 21)

        with self.TestingSessionLocal() as db:
            audit_row = (
                db.query(Alert)
                .filter(
                    Alert.alert_type == "GOVERNANCE_AUDIT",
                    Alert.message.like(f"%[TERMS_ACCEPTED] user_id={created_id}%"),
                )
                .first()
            )
            self.assertIsNotNone(audit_row)
            self.assertIn("policy_version=2026-12-demo-v2", audit_row.message)
            self.assertIn("role=attacker", audit_row.message)
            self.assertNotIn("age=", audit_row.message)

    def test_register_age_validation_matrix_and_admin_brackets(self):
        pub_headers = {
            **self._plane_headers("public"),
            "Origin": "http://127.0.0.1:8080",
            "Sec-Fetch-Site": "same-origin",
        }
        for idx, bad_age in enumerate((12, 121, "21", True, 21.5, None)):
            resp = self.client.post(
                "/api/auth/register",
                json={
                    "username": f"bad_age_{idx}",
                    "email": f"badage{idx}@cyberforge.dev",
                    "password": "ValidPassword#2026",
                    "role": "attacker",
                    "age": bad_age,
                    "accepted_terms": True,
                },
                headers={**pub_headers, "X-Real-IP": f"10.88.1.{idx + 1}"},
            )
            self.assertEqual(resp.status_code, 422, f"Expected 422 for bad age={bad_age!r}")

        bucket_samples = [
            (13, "attacker"),
            (17, "defender"),
            (18, "attacker"),
            (24, "defender"),
            (25, "attacker"),
            (34, "defender"),
            (35, "attacker"),
        ]
        last_client = None
        for idx, (valid_age, role) in enumerate(bucket_samples):
            c = TestClient(main_mod.app)
            resp = c.post(
                "/api/auth/register",
                json={
                    "username": f"cohort_u_{idx}",
                    "email": f"cohort{idx}@cyberforge.dev",
                    "password": "ValidPassword#2026",
                    "role": role,
                    "age": valid_age,
                    "accepted_terms": True,
                },
                headers={**pub_headers, "X-Real-IP": f"10.88.2.{idx + 1}"},
            )
            self.assertEqual(resp.status_code, 201, f"Failed valid age={valid_age}: {resp.text}")
            self.assertEqual(resp.json()["user"]["age"], valid_age)
            last_client = c

        me_res = last_client.get("/api/auth/me", headers=pub_headers)
        self.assertEqual(me_res.status_code, 200)
        self.assertEqual(me_res.json()["user"]["age"], 35)

        # Admin sees aggregated brackets ONLY; moderator & list/dossier routes never leak raw age.
        admin_client, _ = self._login("root_admin", "ops", "10.88.3.1")
        ops_hdr = self._plane_headers("ops")
        stats = admin_client.get("/api/admin/stats", headers=ops_hdr).json()
        self.assertEqual(stats["age_brackets"]["13-17"], 2)
        self.assertEqual(stats["age_brackets"]["18-24"], 2)
        self.assertEqual(stats["age_brackets"]["25-34"], 2)
        self.assertEqual(stats["age_brackets"]["35+"], 1)
        self.assertGreaterEqual(stats["age_brackets"]["unspecified"], 3)

        for path in ("/api/attackers", "/api/defenders"):
            rows = admin_client.get(path, headers=ops_hdr).json()
            self.assertTrue(all("age" not in r for r in rows), f"Raw age leaked on {path}")
        dossier = admin_client.get(f"/api/moderators/{self.mod_a.moderator_id}/dossier", headers=ops_hdr).json()
        for key in ("assigned_attackers", "assigned_defenders", "unassigned_attackers", "unassigned_defenders"):
            self.assertTrue(all("age" not in r for r in dossier[key]), f"Raw age leaked in dossier.{key}")

    def test_trusted_gateway_ip_anti_spoofing(self):
        untrusted_req = SimpleNamespace(
            headers=Headers({"x-real-ip": "8.8.8.8", "x-forwarded-for": "8.8.4.4"}),
            client=SimpleNamespace(host="198.51.100.12"),
        )
        self.assertEqual(sec.get_client_ip(untrusted_req), "198.51.100.12")

        trusted_req = SimpleNamespace(
            headers=Headers({
                "x-cyberforge-plane": "ops",
                "x-cyberforge-gateway-sig": sec.compute_plane_signature("ops"),
                "x-forwarded-for": "1.1.1.1, 203.0.113.99",
            }),
            client=SimpleNamespace(host="172.18.0.5"),
        )
        self.assertEqual(sec.get_client_ip(trusted_req), "203.0.113.99")

    def test_rbac_abac_and_rebac_enforcement(self):
        # P0-3: Defender /api/alerts hides GOVERNANCE_AUDIT and RECON_BLOCKED
        def_client, _ = self._login("def_alpha", "public")
        def_alerts = def_client.get("/api/alerts", headers=self._plane_headers("public"))
        self.assertEqual(def_alerts.status_code, 200)
        def_alert_types = {a["alert_type"] for a in def_alerts.json()}
        self.assertNotIn("GOVERNANCE_AUDIT", def_alert_types)
        self.assertNotIn("RECON_BLOCKED", def_alert_types)
        self.assertIn("DEFENSE_APPLIED", def_alert_types)

        att_client, att_login = self._login("att_alpha", "public")
        self.assertEqual(att_login["plane"], "public")
        self.assertIn("attempt:submit", att_login["capabilities"])

        self.assertEqual(
            att_client.get("/api/admin/stats", headers=self._plane_headers("ops", "bad")).status_code,
            403,
        )
        self.assertEqual(
            att_client.get(
                f"/api/attempts?attacker_id={self.att_b.attacker_id}",
                headers=self._plane_headers("public"),
            ).status_code,
            403,
        )
        ch_list = att_client.get("/api/challenges", headers=self._plane_headers("public")).json()
        self.assertTrue(all(ch["reference_payload"] is None for ch in ch_list))

        # Signed ops session for Moderator A
        mod_a_client, mod_a_login = self._login("mod_alpha", "ops")
        self.assertEqual(mod_a_login["plane"], "ops")
        mod_a_csrf = mod_a_login["csrf_token"]

        self.assertEqual(
            mod_a_client.get("/api/admin/stats", headers=self._plane_headers("ops")).status_code,
            403,
        )
        self.assertEqual(
            mod_a_client.get("/api/moderators", headers=self._plane_headers("ops")).status_code,
            403,
        )
        # Plane isolation rejects ops cookie on public plane (401); public attacker gets 403;
        # and direct policy.authorize ABAC rejects ops-only action on public plane (403).
        self.assertEqual(
            mod_a_client.get("/api/activity", headers=self._plane_headers("public")).status_code,
            401,
        )
        self.assertEqual(
            att_client.get("/api/activity", headers=self._plane_headers("public")).status_code,
            403,
        )
        pub_req = SimpleNamespace(
            headers=Headers(self._plane_headers("public")),
            client=SimpleNamespace(host="127.0.0.1"),
        )
        mod_actor = sec.AuthenticatedUser(
            id=self.mod_a.moderator_id,
            role="moderator",
            username=self.mod_a.username,
            email=self.mod_a.email,
            created_at=self.mod_a.created_at,
            jti="test-jti",
            exp=9999999999.0,
            plane="ops",
        )
        with self.assertRaises(main_mod.HTTPException) as ctx_abac:
            policy_mod.authorize(mod_actor, policy_mod.Action.ACTIVITY_READ, pub_req)
        self.assertEqual(ctx_abac.exception.status_code, 403)

        # P0-4: Moderator A /api/tracks and /api/challenges exclude Mod B
        mod_tracks = mod_a_client.get("/api/tracks", headers=self._plane_headers("ops")).json()
        track_ch_ids = {ch["challenge_id"] for tr in mod_tracks for ch in tr["challenges"]}
        self.assertIn(self.ch_a.challenge_id, track_ch_ids)
        self.assertIn(self.ch_unassigned.challenge_id, track_ch_ids)
        self.assertNotIn(self.ch_b.challenge_id, track_ch_ids)

        # P0-4: Moderator A /api/activity & /api/alerts exclude Mod B + GOVERNANCE_AUDIT + RECON_BLOCKED
        mod_alerts = mod_a_client.get("/api/alerts", headers=self._plane_headers("ops")).json()
        self.assertTrue(all(a["challenge_id"] != self.ch_b.challenge_id for a in mod_alerts))
        self.assertTrue(all(a["alert_type"] not in {"GOVERNANCE_AUDIT", "RECON_BLOCKED"} for a in mod_alerts))

        mod_activity = mod_a_client.get("/api/activity", headers=self._plane_headers("ops")).json()
        self.assertTrue(all(item["challenge_id"] != self.ch_b.challenge_id for item in mod_activity))
        self.assertTrue(all(item["status"] not in {"GOVERNANCE_AUDIT", "RECON_BLOCKED"} for item in mod_activity))

        self.assertEqual(
            mod_a_client.get(
                f"/api/activity?challenge_id={self.ch_b.challenge_id}",
                headers=self._plane_headers("ops"),
            ).status_code,
            403,
        )

        # P1-4: Moderator A cannot update/delete unassigned shared canonical challenges or self-registered trainees
        self.assertEqual(
            mod_a_client.put(
                f"/api/challenges/{self.ch_unassigned.challenge_id}",
                json={"title": "Mod A Claimed"},
                headers={
                    **self._plane_headers("ops"),
                    "Origin": "http://127.0.0.1:8443",
                    "Sec-Fetch-Site": "same-origin",
                    "X-CyberForge-CSRF": mod_a_csrf,
                },
            ).status_code,
            403,
        )
        self.assertEqual(
            mod_a_client.delete(
                f"/api/attackers/{self.att_unassigned.attacker_id}",
                headers={
                    **self._plane_headers("ops"),
                    "Origin": "http://127.0.0.1:8443",
                    "Sec-Fetch-Site": "same-origin",
                    "X-CyberForge-CSRF": mod_a_csrf,
                },
            ).status_code,
            403,
        )

        # ReBAC: Moderator A denied updating or deleting Moderator B's challenge & operator
        self.assertEqual(
            mod_a_client.put(
                f"/api/challenges/{self.ch_b.challenge_id}",
                json={"title": "Hijacked"},
                headers={
                    **self._plane_headers("ops"),
                    "Origin": "http://127.0.0.1:8443",
                    "Sec-Fetch-Site": "same-origin",
                    "X-CyberForge-CSRF": mod_a_csrf,
                },
            ).status_code,
            403,
        )
        self.assertEqual(
            mod_a_client.delete(
                f"/api/attackers/{self.att_b.attacker_id}",
                headers={
                    **self._plane_headers("ops"),
                    "Origin": "http://127.0.0.1:8443",
                    "Sec-Fetch-Site": "same-origin",
                    "X-CyberForge-CSRF": mod_a_csrf,
                },
            ).status_code,
            403,
        )

        # Admin has root override + export with nonexistent challenge_id=999999 returns 404 (not 500!)
        admin_client, admin_login = self._login("root_admin", "ops", client_ip="10.99.0.4")
        admin_csrf = admin_login["csrf_token"]
        admin_headers = {**self._plane_headers("ops"), "X-Real-IP": "10.99.0.4"}
        bad_export = admin_client.get(
            "/api/reports/export?challenge_id=999999",
            headers=admin_headers,
        )
        self.assertEqual(bad_export.status_code, 404)

        export_res = admin_client.get("/api/reports/export", headers=admin_headers)
        self.assertEqual(export_res.status_code, 200)

        del_res = admin_client.delete(
            f"/api/challenges/{self.ch_b.challenge_id}",
            headers={
                **admin_headers,
                "Origin": "http://127.0.0.1:8443",
                "Sec-Fetch-Site": "same-origin",
                "X-CyberForge-CSRF": admin_csrf,
            },
        )
        self.assertEqual(del_res.status_code, 200)

        with self.TestingSessionLocal() as db:
            audits = (
                db.query(Alert)
                .filter(Alert.alert_type == "GOVERNANCE_AUDIT")
                .order_by(Alert.alert_id.asc())
                .all()
            )
            messages = [a.message for a in audits]
            self.assertTrue(any("activity:export" in m for m in messages))
            self.assertTrue(any("challenge:delete" in m for m in messages))

    def test_milestone_1_seven_security_fixes(self):
        import threading
        from unittest.mock import patch
        import backend.dvwa as dvwa_mod

        # Fix 2: Public-plane failed login noise cannot lock out Admin on Ops plane
        for i in range(7):
            self.client.post(
                "/api/auth/login",
                json={"username_or_email": "root_admin", "password": f"WrongPass#{i}!"},
                headers={
                    **self._plane_headers("public"),
                    "Origin": "http://127.0.0.1:8080",
                    "Sec-Fetch-Site": "same-origin",
                    "X-Real-IP": f"10.55.0.{i + 1}",
                },
            )
        ops_ok, ops_data = self._login("root_admin", "ops", client_ip="10.55.1.1")
        self.assertEqual(ops_data.get("status"), "success")

        # Fix 3: /health/dvwa caches for 8s; only Admin on ops plane bypasses cache with ?force=1
        dvwa_mod.clear_dvwa_health_cache()
        probe_calls = [0]

        def fake_probe(base_url, timeout):
            probe_calls[0] += 1
            return {"status": "ok", "reachable": True, "initialized": True, "base_url": base_url}

        with patch.object(dvwa_mod, "_probe_dvwa_health_live", side_effect=fake_probe):
            h1 = self.client.get("/health/dvwa", headers={**self._plane_headers("public"), "X-Real-IP": "10.56.0.1"})
            h2 = self.client.get("/health/dvwa?force=1", headers={**self._plane_headers("public"), "X-Real-IP": "10.56.0.2"})
            h3 = ops_ok.get("/health/dvwa?force=1", headers={**self._plane_headers("ops"), "X-Real-IP": "10.56.0.3"})
            self.assertEqual(h1.status_code, 200)
            self.assertFalse(h1.json()["cached"])
            self.assertTrue(h2.json()["cached"])
            self.assertFalse(h3.json()["cached"])
            self.assertEqual(probe_calls[0], 2)

        # Fix 4: Split 429 copy + Retry-After header + bounded upload overwrite name
        self.assertEqual(dvwa_mod._bound_upload_storage_name("my_random_shell_123.php"), "cf_probe.php")
        self.assertEqual(dvwa_mod._bound_upload_storage_name("polyglot_999.php.jpg"), "cf_probe.php.jpg")
        user_sem = dvwa_mod._USER_DVWA_SEMS.setdefault("attacker:999", threading.BoundedSemaphore(1))
        user_sem.acquire()
        try:
            with patch.dict("os.environ", {}):
                with self.assertRaises(main_mod.HTTPException) as exc_slot:
                    with dvwa_mod.acquire_dvwa_slot("attacker:999"):
                        pass
                self.assertEqual(exc_slot.exception.status_code, 429)
                self.assertIn("Retry-After", exc_slot.exception.headers)
                self.assertIn("your account", exc_slot.exception.detail)
        finally:
            user_sem.release()

        # Fix 5: Bounded dict pruning caps
        with sec._rate_limit_lock:
            for k in range(sec._MAX_IN_MEMORY_ENTRIES + 5):
                sec._rate_buckets[("test", f"k{k}")] = __import__("collections").deque([0.0])
        sec.check_rate_limit("test", "fresh_key", limit=5, window_seconds=60)
        with sec._rate_limit_lock:
            self.assertLessEqual(len(sec._rate_buckets), sec._MAX_IN_MEMORY_ENTRIES)

        # Fix 6: Multi-cohort learner ReBAC + unassigned self-registered visibility + SOC-phrased Defender alerts
        att_a_client, att_a_login = self._login("att_alpha", "public", client_ip="10.57.0.1")
        att_a_ch_ids = {ch["challenge_id"] for ch in att_a_client.get("/api/challenges", headers=self._plane_headers("public")).json()}
        self.assertIn(self.ch_a.challenge_id, att_a_ch_ids)
        self.assertIn(self.ch_unassigned.challenge_id, att_a_ch_ids)
        self.assertNotIn(self.ch_b.challenge_id, att_a_ch_ids)
        self.assertEqual(att_a_client.get(f"/api/challenges/{self.ch_b.challenge_id}/source", headers=self._plane_headers("public")).status_code, 403)

        att_free_client, _ = self._login("att_selfreg", "public", client_ip="10.57.0.3")
        att_free_ch_ids = {ch["challenge_id"] for ch in att_free_client.get("/api/challenges", headers=self._plane_headers("public")).json()}
        self.assertIn(self.ch_unassigned.challenge_id, att_free_ch_ids)
        self.assertNotIn(self.ch_b.challenge_id, att_free_ch_ids)
        self.assertEqual(att_free_client.get(f"/api/challenges/{self.ch_b.challenge_id}/source", headers=self._plane_headers("public")).status_code, 403)

        with self.TestingSessionLocal() as db:
            import datetime
            db.add(
                Alert(
                    challenge_id=self.ch_a.challenge_id,
                    alert_type="EXPLOIT_ATTEMPT",
                    message=f"Attacker 'att_alpha' launched medium payload on '{self.ch_a.title}' (Status: success)",
                    timestamp=datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None),
                )
            )
            db.commit()
        def_a_client, _ = self._login("def_alpha", "public", client_ip="10.57.0.2")
        def_alerts = def_a_client.get("/api/alerts", headers=self._plane_headers("public")).json()
        self.assertTrue(all(a["challenge_id"] != self.ch_b.challenge_id for a in def_alerts))
        self.assertFalse(any("att_alpha" in a["message"] for a in def_alerts))
        self.assertFalse(any("REDACTED" in a["message"] for a in def_alerts))

        # Fix 7: Logout when JS CSRF cookie absent succeeds ONLY with same-origin + valid Origin; custom "1'='1" fallback removed
        custom_ch = Challenge(
            moderator_id=None,
            title="Custom Vector",
            vulnerability_type="Other",
            difficulty="Medium",
            dvwa_page_ref="vulnerabilities/sqli/",
            reference_payload="EXACT_ONLY_TOKEN",
        )
        self.assertFalse(main_mod._evaluate_attempt_payload(custom_ch, "' OR '1'='1"))
        self.assertTrue(main_mod._evaluate_attempt_payload(custom_ch, "EXACT_ONLY_TOKEN"))

        att_a_client.cookies.delete("cyberforge_pub_csrf", path="/")
        safe_logout = att_a_client.post(
            "/api/auth/logout",
            headers={
                **self._plane_headers("public"),
                "Origin": "http://127.0.0.1:8080",
                "Sec-Fetch-Site": "same-origin",
            },
        )
        self.assertEqual(safe_logout.status_code, 200)

        # Fix 8 (Bar-Raiser P1): Cross-moderator student PII isolation on shared canonical challenges
        with self.TestingSessionLocal() as db:
            import datetime
            db.add(
                Alert(
                    challenge_id=self.ch_unassigned.challenge_id,
                    alert_type="EXPLOIT_ATTEMPT",
                    message=f"Attacker 'att_beta' launched low payload on '{self.ch_unassigned.title}' (Status: success)",
                    timestamp=datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None),
                )
            )
            db.commit()
        mod_a_client, _ = self._login("mod_alpha", "ops", client_ip="10.58.0.1")
        mod_b_client, _ = self._login("mod_beta", "ops", client_ip="10.58.0.2")
        mod_a_alerts = mod_a_client.get("/api/alerts", headers={**self._plane_headers("ops"), "X-Real-IP": "10.58.0.1"}).json()
        mod_a_activity = mod_a_client.get("/api/activity", headers={**self._plane_headers("ops"), "X-Real-IP": "10.58.0.1"}).json()
        mod_a_csv = mod_a_client.get("/api/reports/export", headers={**self._plane_headers("ops"), "X-Real-IP": "10.58.0.1"}).text
        mod_b_alerts = mod_b_client.get("/api/alerts", headers={**self._plane_headers("ops"), "X-Real-IP": "10.58.0.2"}).json()
        self.assertFalse(any("att_beta" in a["message"] for a in mod_a_alerts))
        self.assertFalse(any("att_beta" in a["subtitle"] for a in mod_a_activity))
        self.assertNotIn("att_beta", mod_a_csv)
        self.assertTrue(any("att_beta" in a["message"] for a in mod_b_alerts))

        # Fix 9 (Bar-Raiser P1): Shared-NAT /health/dvwa isolation between public & ops planes
        dvwa_mod.clear_dvwa_health_cache()
        nat_ip = "10.59.0.10"
        with patch.object(dvwa_mod, "_probe_dvwa_health_live", side_effect=fake_probe):
            for _ in range(65):
                pub_h = self.client.get("/health/dvwa", headers={**self._plane_headers("public"), "X-Real-IP": nat_ip})
                self.assertEqual(pub_h.status_code, 200)
            ops_h = ops_ok.get("/health/dvwa?force=1", headers={**self._plane_headers("ops"), "X-Real-IP": nat_ip})
            self.assertEqual(ops_h.status_code, 200)

    def test_refresh_concurrency_leeway_and_reuse_revocation(self):
        import time as _time

        ip_leeway = "10.77.0.1"
        c1, login_data = self._login("att_alpha", "public", client_ip=ip_leeway)
        self.assertIsInstance(login_data.get("access_expires_at"), int)
        self.assertTrue(login_data.get("persistent"))

        r0_cookie = c1.cookies.get("cyberforge_pub_refresh")
        csrf0 = login_data["csrf_token"]
        pub_headers = {
            **self._plane_headers("public"),
            "Origin": "http://127.0.0.1:8080",
            "Sec-Fetch-Site": "same-origin",
            "X-Real-IP": ip_leeway,
        }

        # First refresh rotates r0 -> r1
        ref1 = c1.post("/api/auth/refresh", headers={**pub_headers, "X-CyberForge-CSRF": csrf0})
        self.assertEqual(ref1.status_code, 200)
        ref1_data = ref1.json()
        r1_cookie = c1.cookies.get("cyberforge_pub_refresh")
        self.assertNotEqual(r1_cookie, r0_cookie)
        self.assertIsInstance(ref1_data.get("access_expires_at"), int)
        self.assertTrue(ref1_data.get("persistent"))

        # Concurrent tab replays r0 within 5s leeway -> idempotent r1 tokens, 0 strikes
        for _ in range(2):
            tab2 = TestClient(main_mod.app)
            tab2.cookies.set("cyberforge_pub_refresh", r0_cookie, domain="testserver.local", path="/api/auth")
            tab2.cookies.set("cyberforge_pub_csrf", csrf0, domain="testserver.local", path="/")
            grace_res = tab2.post("/api/auth/refresh", headers={**pub_headers, "X-CyberForge-CSRF": csrf0})
            self.assertEqual(grace_res.status_code, 200)
            self.assertEqual(grace_res.json()["csrf_token"], ref1_data["csrf_token"])
            self.assertEqual(grace_res.json()["access_expires_at"], ref1_data["access_expires_at"])
            self.assertEqual(tab2.cookies.get("cyberforge_pub_refresh"), r1_cookie)

        with sec._jail_lock:
            self.assertEqual(len(sec._ip_strikes.get(ip_leeway, [])), 0)

        # Session r1 remains valid
        self.assertEqual(c1.get("/api/auth/me", headers=pub_headers).status_code, 200)

        # 3rd grace attempt (>2 grace uses) revokes entire family + records weight-2 strike
        fam1 = sec.decode_jwt(r0_cookie, expected_type="refresh", expected_plane="public")["fam"]
        tab_excess = TestClient(main_mod.app)
        tab_excess.cookies.set("cyberforge_pub_refresh", r0_cookie, domain="testserver.local", path="/api/auth")
        tab_excess.cookies.set("cyberforge_pub_csrf", csrf0, domain="testserver.local", path="/")
        excess_res = tab_excess.post("/api/auth/refresh", headers={**pub_headers, "X-CyberForge-CSRF": csrf0})
        self.assertEqual(excess_res.status_code, 401)
        self.assertIn("token reuse", excess_res.json()["detail"].lower())
        with sec._revocation_lock:
            self.assertIsNone(sec._refresh_families[fam1]["last_tokens"])
        with sec._jail_lock:
            self.assertTrue(any(w >= 2 for _, w in sec._ip_strikes.get(ip_leeway, [])))
        self.assertEqual(c1.get("/api/auth/me", headers=pub_headers).status_code, 401)

        # Replay of prev_jti after >5s revokes family + weight-2 strike
        ip_expired = "10.77.0.2"
        c2, l2 = self._login("att_alpha", "public", client_ip=ip_expired)
        r2_0 = c2.cookies.get("cyberforge_pub_refresh")
        c2_headers = {**pub_headers, "X-Real-IP": ip_expired}
        ref2 = c2.post("/api/auth/refresh", headers={**c2_headers, "X-CyberForge-CSRF": l2["csrf_token"]})
        self.assertEqual(ref2.status_code, 200)
        fam2 = sec.decode_jwt(r2_0, expected_type="refresh", expected_plane="public")["fam"]
        with sec._revocation_lock:
            sec._refresh_families[fam2]["rotated_at"] -= 10.0

        stale_tab = TestClient(main_mod.app)
        stale_tab.cookies.set("cyberforge_pub_refresh", r2_0, domain="testserver.local", path="/api/auth")
        stale_tab.cookies.set("cyberforge_pub_csrf", l2["csrf_token"], domain="testserver.local", path="/")
        stale_res = stale_tab.post("/api/auth/refresh", headers={**c2_headers, "X-CyberForge-CSRF": l2["csrf_token"]})
        self.assertEqual(stale_res.status_code, 401)
        with sec._jail_lock:
            self.assertTrue(any(w >= 2 for _, w in sec._ip_strikes.get(ip_expired, [])))
        self.assertEqual(c2.get("/api/auth/me", headers=c2_headers).status_code, 401)

        # Replay of prev_jti after explicit logout returns 401 (0 grace after logout)
        ip_logout = "10.77.0.3"
        c3, l3 = self._login("att_alpha", "public", client_ip=ip_logout)
        r3_0 = c3.cookies.get("cyberforge_pub_refresh")
        c3_headers = {**pub_headers, "X-Real-IP": ip_logout}
        ref3 = c3.post("/api/auth/refresh", headers={**c3_headers, "X-CyberForge-CSRF": l3["csrf_token"]})
        self.assertEqual(ref3.status_code, 200)
        fam3 = sec.decode_jwt(r3_0, expected_type="refresh", expected_plane="public")["fam"]
        logout_res = c3.post("/api/auth/logout", headers={**c3_headers, "X-CyberForge-CSRF": ref3.json()["csrf_token"]})
        self.assertEqual(logout_res.status_code, 200)
        with sec._revocation_lock:
            self.assertIsNone(sec._refresh_families[fam3]["last_tokens"])
        after_logout = TestClient(main_mod.app)
        after_logout.cookies.set("cyberforge_pub_refresh", r3_0, domain="testserver.local", path="/api/auth")
        after_logout.cookies.set("cyberforge_pub_csrf", l3["csrf_token"], domain="testserver.local", path="/")
        self.assertEqual(
            after_logout.post("/api/auth/refresh", headers={**c3_headers, "X-CyberForge-CSRF": l3["csrf_token"]}).status_code,
            401,
        )

        # Replay of older used_jtis (beyond single-step prev_jti) revokes family immediately
        ip_older = "10.77.0.4"
        c4, l4 = self._login("att_alpha", "public", client_ip=ip_older)
        r4_0 = c4.cookies.get("cyberforge_pub_refresh")
        c4_headers = {**pub_headers, "X-Real-IP": ip_older}
        ref4_1 = c4.post("/api/auth/refresh", headers={**c4_headers, "X-CyberForge-CSRF": l4["csrf_token"]})
        self.assertEqual(ref4_1.status_code, 200)
        ref4_2 = c4.post("/api/auth/refresh", headers={**c4_headers, "X-CyberForge-CSRF": ref4_1.json()["csrf_token"]})
        self.assertEqual(ref4_2.status_code, 200)
        old_tab = TestClient(main_mod.app)
        old_tab.cookies.set("cyberforge_pub_refresh", r4_0, domain="testserver.local", path="/api/auth")
        old_tab.cookies.set("cyberforge_pub_csrf", l4["csrf_token"], domain="testserver.local", path="/")
        old_res = old_tab.post("/api/auth/refresh", headers={**c4_headers, "X-CyberForge-CSRF": l4["csrf_token"]})
        self.assertEqual(old_res.status_code, 401)
        with sec._jail_lock:
            self.assertTrue(any(w >= 2 for _, w in sec._ip_strikes.get(ip_older, [])))
        self.assertEqual(c4.get("/api/auth/me", headers=c4_headers).status_code, 401)
        self.assertGreater(_time.time(), 0.0)

    def test_remember_me_session_cookies_ops_ttl_and_no_store_headers(self):
        import time as _time

        # Public login with remember_me=False omits Max-Age across login & refresh
        pub_client = TestClient(main_mod.app)
        pub_headers = {
            **self._plane_headers("public"),
            "Origin": "http://127.0.0.1:8080",
            "Sec-Fetch-Site": "same-origin",
            "X-Real-IP": "10.78.0.1",
        }
        login_res = pub_client.post(
            "/api/auth/login",
            json={"username_or_email": "att_alpha", "password": "CyberForge#2026!", "remember_me": False},
            headers=pub_headers,
        )
        self.assertEqual(login_res.status_code, 200)
        login_body = login_res.json()
        self.assertFalse(login_body["persistent"])
        self.assertGreater(login_body["access_expires_at"], int(_time.time()))
        self.assertEqual(login_res.headers.get("cache-control"), "no-store")
        self.assertEqual(login_res.headers.get("pragma"), "no-cache")
        for sc in login_res.headers.get_list("set-cookie"):
            self.assertNotIn("max-age=", sc.lower())

        me_res = pub_client.get("/api/auth/me", headers=pub_headers)
        self.assertEqual(me_res.status_code, 200)
        self.assertFalse(me_res.json()["persistent"])
        self.assertGreater(me_res.json()["access_expires_at"], int(_time.time()))
        self.assertEqual(me_res.headers.get("cache-control"), "no-store")
        self.assertEqual(me_res.headers.get("pragma"), "no-cache")

        ref_res = pub_client.post(
            "/api/auth/refresh",
            headers={**pub_headers, "X-CyberForge-CSRF": login_body["csrf_token"]},
        )
        self.assertEqual(ref_res.status_code, 200)
        ref_body = ref_res.json()
        self.assertFalse(ref_body["persistent"])
        self.assertGreater(ref_body["access_expires_at"], int(_time.time()))
        self.assertEqual(ref_res.headers.get("cache-control"), "no-store")
        for sc in ref_res.headers.get_list("set-cookie"):
            self.assertNotIn("max-age=", sc.lower())

        # Authenticated non-auth /api/* endpoints also emit Cache-Control: no-store & Pragma: no-cache
        ch_res = pub_client.get("/api/challenges", headers=pub_headers)
        self.assertEqual(ch_res.status_code, 200)
        self.assertEqual(ch_res.headers.get("cache-control"), "no-store")
        self.assertEqual(ch_res.headers.get("pragma"), "no-cache")

        # Ops login/refresh enforces persistent=True and caps refresh Max-Age at 43200 (12h)
        ops_client = TestClient(main_mod.app)
        ops_headers = {
            **self._plane_headers("ops"),
            "Origin": "http://127.0.0.1:8443",
            "Sec-Fetch-Site": "same-origin",
            "X-Real-IP": "10.78.0.2",
        }
        ops_login = ops_client.post(
            "/api/auth/login",
            json={"username_or_email": "root_admin", "password": "CyberForge#2026!", "remember_me": False},
            headers=ops_headers,
        )
        self.assertEqual(ops_login.status_code, 200)
        ops_body = ops_login.json()
        self.assertTrue(ops_body["persistent"])
        self.assertGreater(ops_body["access_expires_at"], int(_time.time()))
        ops_refresh_cookies = [
            sc for sc in ops_login.headers.get_list("set-cookie") if sc.startswith("cyberforge_ops_refresh=")
        ]
        self.assertEqual(len(ops_refresh_cookies), 1)
        self.assertIn("max-age=43200", ops_refresh_cookies[0].lower())

        ops_ref = ops_client.post(
            "/api/auth/refresh",
            headers={**ops_headers, "X-CyberForge-CSRF": ops_body["csrf_token"]},
        )
        self.assertEqual(ops_ref.status_code, 200)
        self.assertTrue(ops_ref.json()["persistent"])
        ops_ref_cookies = [
            sc for sc in ops_ref.headers.get_list("set-cookie") if sc.startswith("cyberforge_ops_refresh=")
        ]
        self.assertEqual(len(ops_ref_cookies), 1)
        self.assertIn("max-age=43200", ops_ref_cookies[0].lower())

    def test_role_course_routes_allowlist_auth_cross_role_and_anti_spoiler(self):
        from backend.curriculum import get_role_courses_catalog
        from backend.tutor_engine import clear_pedagogy_state

        clear_pedagogy_state()
        for role in ("attacker", "defender"):
            routes = policy_mod.ALLOWED_ROUTES_BY_ROLE[role]
            for expected in ("/dashboard", "/courses", "/courses/:courseId"):
                self.assertIn(expected, routes)
        for role in ("moderator", "admin"):
            self.assertNotIn("/dashboard", policy_mod.ALLOWED_ROUTES_BY_ROLE[role])
            self.assertNotIn("/courses/:courseId", policy_mod.ALLOWED_ROUTES_BY_ROLE[role])

        pub = self._plane_headers("public")
        unauth = TestClient(main_mod.app)
        self.assertEqual(unauth.get("/api/curriculum/courses", headers=pub).status_code, 401)
        self.assertEqual(unauth.get("/api/curriculum/courses/a01_sqli", headers=pub).status_code, 401)
        # Unauthenticated POST is rejected by the CSRF/auth edge before grading (never 200).
        self.assertIn(
            unauth.post("/api/curriculum/courses/a01_sqli/exam", json={"answers": {}}, headers=pub).status_code,
            (401, 403),
        )

        att_client, att_login = self._login("att_alpha", "public", "10.61.0.1")
        def_client, def_login = self._login("def_alpha", "public", "10.61.0.2")
        self.assertIn("csrf_token", att_login)
        self.assertIn("csrf_token", def_login)

        def hdr(login):
            return {
                **pub,
                "Origin": "http://127.0.0.1:8080",
                "Sec-Fetch-Site": "same-origin",
                "X-CyberForge-CSRF": login["csrf_token"],
            }

        # Course list: role scoped, enriched, no answer keys.
        listing = att_client.get("/api/curriculum/courses", headers=pub)
        self.assertEqual(listing.status_code, 200)
        body = listing.json()
        self.assertTrue(body["courses"])
        self.assertTrue(all(c["role_scope"] == "attacker" for c in body["courses"]))
        for key in ("total_courses", "live_courses", "completed_courses", "completed_labs", "total_labs",
                    "passed_exams", "fading_courses", "next_course_id"):
            self.assertIn(key, body["summary"])
        self.assertEqual(body["summary"]["next_course_id"], "a00_foundations")
        raw = listing.text
        self.assertNotIn("correct_id", raw)
        self.assertNotIn("reference_payload", raw)
        sqli_row = next(c for c in body["courses"] if c["course_id"] == "a01_sqli")
        self.assertEqual(sqli_row["course_code"], "A01")
        self.assertEqual([lab["module_key"] for lab in sqli_row["linked_labs"]], ["sqli"])
        self.assertEqual(sqli_row["linked_labs"][0]["route_path"], f"/studio/{self.ch_a.challenge_id}?course=a01_sqli")
        self.assertTrue(sqli_row["linked_labs"][0]["completed"])
        self.assertEqual(sqli_row["completed_labs"], 1)
        self.assertFalse(sqli_row["exam_passed"])
        self.assertFalse(sqli_row["completed"])

        # Cross-role and ops-role denial.
        self.assertEqual(att_client.get("/api/curriculum/courses/d01_soc_injection", headers=pub).status_code, 403)
        self.assertEqual(def_client.get("/api/curriculum/courses/a01_sqli", headers=pub).status_code, 403)
        self.assertEqual(
            att_client.post(
                "/api/curriculum/courses/d01_soc_injection/exam", json={"answers": {}}, headers=hdr(att_login)
            ).status_code,
            403,
        )
        self.assertEqual(att_client.get("/api/curriculum/courses/no_such_course", headers=pub).status_code, 404)
        for username in ("mod_alpha", "root_admin"):
            ops_client, _ = self._login(username, "ops", "10.61.0.9")
            ops = self._plane_headers("ops")
            self.assertEqual(ops_client.get("/api/curriculum/courses", headers=ops).status_code, 403)
            self.assertEqual(ops_client.get("/api/curriculum/courses/a01_sqli", headers=ops).status_code, 403)
            self.assertIn(ops_client.get("/api/curriculum/courses", headers=pub).status_code, (401, 403))

        # Detail strips answer keys and carries navigation.
        detail = att_client.get("/api/curriculum/courses/a01_sqli", headers=pub)
        self.assertEqual(detail.status_code, 200)
        self.assertNotIn("correct_id", detail.text)
        self.assertNotIn("explanation", detail.json()["mini_exam"]["questions"][0])
        d = detail.json()
        self.assertEqual(d["prev_course_id"], "a00_foundations")
        self.assertEqual(d["next_course_id"], "a02_exec")
        self.assertEqual(d["mini_exam"]["passed"], False)
        self.assertEqual(d["course_code"], "A01")

        # Removed Blind Mystery capstone & classify-mystery route return 404
        self.assertEqual(att_client.get("/api/curriculum/courses/a13_blind_capstone", headers=pub).status_code, 404)
        self.assertEqual(
            att_client.post(
                f"/api/challenges/{self.ch_a.challenge_id}/classify-mystery",
                json={"cwe_id": "CWE-89"},
                headers=hdr(att_login),
            ).status_code,
            404,
        )

        # Exam: extra fields rejected, oversize keys rejected, grading persists best result.
        h = hdr(att_login)
        self.assertEqual(
            att_client.post("/api/curriculum/courses/a01_sqli/exam", json={"answers": {}, "passed": True}, headers=h).status_code,
            422,
        )
        self.assertEqual(
            att_client.post("/api/curriculum/courses/a01_sqli/exam", json={"answers": {"x" * 65: "a"}}, headers=h).status_code,
            422,
        )
        miss = att_client.post("/api/curriculum/courses/a01_sqli/exam", json={"answers": {}}, headers=h)
        self.assertEqual(miss.status_code, 200)
        self.assertFalse(miss.json()["passed"])
        self.assertNotIn("correct_id", miss.text)

        course = next(c for c in get_role_courses_catalog().courses if c.course_id == "a01_sqli")
        answers = {q.id: q.correct_id for q in course.mini_exam.questions}
        hit = att_client.post("/api/curriculum/courses/a01_sqli/exam", json={"answers": answers}, headers=h)
        self.assertEqual(hit.status_code, 200)
        self.assertTrue(hit.json()["passed"])
        self.assertEqual(hit.json()["next_course_id"], "a02_exec")

        # A later miss never downgrades the recorded pass; lab + exam => course completed.
        att_client.post("/api/curriculum/courses/a01_sqli/exam", json={"answers": {}}, headers=h)
        row = next(c for c in att_client.get("/api/curriculum/courses", headers=pub).json()["courses"]
                   if c["course_id"] == "a01_sqli")
        self.assertTrue(row["exam_passed"])
        self.assertEqual(row["last_score"], len(answers))
        self.assertTrue(att_client.get("/api/curriculum/courses/a01_sqli", headers=pub).json()["mini_exam"]["passed"])
        # Passing state is per-user.
        def_row = def_client.get("/api/curriculum/courses", headers=pub).json()
        self.assertTrue(all(c["role_scope"] == "defender" and not c["exam_passed"] for c in def_row["courses"]))
        clear_pedagogy_state()

    def test_ops_v2_dossier_readiness_audit_and_double_join_rebac(self):
        import warnings
        import datetime

        self.assertIn("/admin/audit", policy_mod.ALLOWED_ROUTES_BY_ROLE["admin"])
        self.assertIn("/moderator/readiness", policy_mod.ALLOWED_ROUTES_BY_ROLE["moderator"])
        self.assertNotIn("/admin/audit", policy_mod.ALLOWED_ROUTES_BY_ROLE["moderator"])
        self.assertNotIn("/moderator/readiness", policy_mod.ALLOWED_ROUTES_BY_ROLE["admin"])

        admin_client, admin_login = self._login("root_admin", "ops", "10.65.0.1")
        mod_a_client, _ = self._login("mod_alpha", "ops", "10.65.0.2")
        att_client, _ = self._login("att_alpha", "public", "10.65.0.3")

        ops_hdr = {
            **self._plane_headers("ops"),
            "Origin": "http://127.0.0.1:8443",
            "Sec-Fetch-Site": "same-origin",
            "X-CyberForge-CSRF": admin_login["csrf_token"],
        }

        with warnings.catch_warnings(record=True) as caught:
            warnings.simplefilter("always", DeprecationWarning)
            created = admin_client.post(
                "/api/moderators",
                json={
                    "username": "mod_gamma",
                    "email": "mod_gamma@cyberforge.dev",
                    "password": "X9!ForgeValid#2026",
                },
                headers=ops_hdr,
            )
            self.assertEqual(created.status_code, 201)
            new_mod_id = created.json()["moderator_id"]

            updated = admin_client.put(
                f"/api/moderators/{new_mod_id}",
                json={"username": "mod_gamma_v2"},
                headers=ops_hdr,
            )
            self.assertEqual(updated.status_code, 200)

            reassigned = admin_client.put(
                f"/api/attackers/{self.att_unassigned.attacker_id}",
                json={"moderator_id": new_mod_id},
                headers=ops_hdr,
            )
            self.assertEqual(reassigned.status_code, 200)

        utcnow_warns = [w for w in caught if "utcnow" in str(w.message)]
        self.assertEqual(utcnow_warns, [], f"Unexpected utcnow warnings: {utcnow_warns}")

        dossier_res = admin_client.get(f"/api/moderators/{self.mod_a.moderator_id}/dossier", headers=ops_hdr)
        self.assertEqual(dossier_res.status_code, 200)
        dossier = dossier_res.json()
        self.assertEqual(dossier["moderator"]["username"], "mod_alpha")
        self.assertEqual(dossier["assigned_attackers_count"], 1)
        self.assertEqual(dossier["assigned_defenders_count"], 1)
        self.assertEqual(dossier["authored_challenges"][0]["target_engine"], "dvwa")

        # Non-admin & public plane denied on dossier.
        self.assertEqual(
            mod_a_client.get(f"/api/moderators/{self.mod_a.moderator_id}/dossier", headers=self._plane_headers("ops")).status_code,
            403,
        )
        self.assertEqual(
            att_client.get(f"/api/moderators/{self.mod_a.moderator_id}/dossier", headers=self._plane_headers("public")).status_code,
            403,
        )

        # Stats carry governance + unassigned counts; activity records moderator create/update & assignment.
        stats = admin_client.get("/api/admin/stats", headers=ops_hdr).json()
        self.assertGreaterEqual(stats["governance_audits_count"], 3)
        self.assertGreaterEqual(stats["recon_blocked_count"], 1)
        self.assertEqual(stats["unassigned_trainees_count"], 0)

        admin_activity = admin_client.get("/api/activity", headers=ops_hdr).json()
        gov_msgs = [item["subtitle"] for item in admin_activity if item["status"] == "GOVERNANCE_AUDIT"]
        self.assertTrue(any("Deployed moderator" in m and "mod_gamma" in m for m in gov_msgs))
        self.assertTrue(any("Updated moderator" in m and "mod_gamma_v2" in m for m in gov_msgs))
        self.assertTrue(any("Assigned attacker" in m and "att_selfreg" in m for m in gov_msgs))

        # Cohort readiness exposes target_engine + vulnerability_type.
        readiness = mod_a_client.get("/api/moderator/cohort-readiness", headers=self._plane_headers("ops")).json()
        self.assertTrue(all("target_engine" in row and "vulnerability_type" in row for row in readiness["challenges"]))

        # Double-join ReBAC guard: unassigned trainee attempt on Mod B private lab must NOT leak to Mod A.
        with self.TestingSessionLocal() as db:
            att_free_2 = Attacker(
                moderator_id=None,
                username="att_unassigned_probe",
                email="att_free_probe@cyberforge.local",
                password=hash_password("CyberForge#2026!"),
                created_at=datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None),
            )
            db.add(att_free_2)
            db.flush()
            db.add(
                Attempt(
                    attacker_id=att_free_2.attacker_id,
                    challenge_id=self.ch_b.challenge_id,
                    payload_used="[tier:low] <script>alert(9)</script>",
                    status="success",
                    timestamp=datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None),
                    score_earned=50,
                )
            )
            db.commit()
            free2_id = att_free_2.attacker_id

        mod_a_attempts = mod_a_client.get(
            f"/api/attempts?attacker_id={free2_id}",
            headers=self._plane_headers("ops"),
        )
        self.assertEqual(mod_a_attempts.status_code, 200)
        self.assertFalse(
            any(row["challenge_id"] == self.ch_b.challenge_id for row in mod_a_attempts.json()),
            "Moderator A must not observe unassigned trainee attempts on Moderator B private challenges",
        )

    def test_wave1_bcrypt_72byte_guard_and_non_enumerating_public_signup(self):
        from unittest.mock import patch
        import backend.auth as auth_mod

        # hash_password rejects >72 UTF-8 bytes without silent truncation or ValueError 500
        with self.assertRaises(ValueError):
            auth_mod.hash_password("é" * 40)  # 80 UTF-8 bytes

        # verify_password calls dummy_verify_password and returns False on >72 UTF-8 bytes
        with patch.object(auth_mod, "dummy_verify_password") as mock_dummy:
            ok = auth_mod.verify_password("é" * 40, hash_password("ValidPassword#2026"))
            self.assertFalse(ok)
            mock_dummy.assert_called_once()

        pub_headers = {
            **self._plane_headers("public"),
            "Origin": "http://127.0.0.1:8080",
            "Sec-Fetch-Site": "same-origin",
            "X-Real-IP": "10.90.0.5",
        }
        # >72B multibyte password rejected cleanly with 422 on signup
        r_long = self.client.post(
            "/api/auth/register",
            json={
                "username": "longpw_user",
                "email": "longpw@cyberforge.dev",
                "password": "é" * 40,
                "role": "attacker",
                "age": 22,
                "accepted_terms": True,
            },
            headers=pub_headers,
        )
        self.assertEqual(r_long.status_code, 422)

        # Duplicate public account returns uniform 409; colliding with Ops username does NOT shadow/leak Ops
        r_dup_pub = self.client.post(
            "/api/auth/register",
            json={
                "username": "att_alpha",
                "email": "fresh_att_alpha@cyberforge.dev",
                "password": "ValidPassword#2026",
                "role": "attacker",
                "age": 22,
                "accepted_terms": True,
            },
            headers=pub_headers,
        )
        self.assertEqual(r_dup_pub.status_code, 409)
        self.assertEqual(r_dup_pub.json()["detail"], "An account with those credentials already exists.")

        r_ops_name = self.client.post(
            "/api/auth/register",
            json={
                "username": "root_admin",
                "email": "shadow_check@cyberforge.dev",
                "password": "ValidPassword#2026",
                "role": "attacker",
                "age": 22,
                "accepted_terms": True,
            },
            headers={**pub_headers, "X-Real-IP": "10.90.0.6"},
        )
        # Public signup is scoped strictly to (Attacker, Defender) — zero Ops username enumeration!
        self.assertEqual(r_ops_name.status_code, 201)

    def test_activity_composite_title_and_subtitle_search(self):
        admin_client, _ = self._login("root_admin", "ops", "10.91.0.1")
        ops_hdr = self._plane_headers("ops")

        with self.TestingSessionLocal() as db:
            now = datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None)
            db.add(
                Defense(
                    defender_id=self.def_a.defender_id,
                    challenge_id=self.ch_a.challenge_id,
                    security_level_applied="high",
                    verified=False,
                    timestamp=now,
                    score_earned=25,
                )
            )
            db.commit()

        att_res = admin_client.get("/api/activity?search=sqli%20exploit", headers=ops_hdr)
        self.assertEqual(att_res.status_code, 200)
        att_items = att_res.json()
        self.assertTrue(
            any("SQLi Exploit Attempt" in item["title"] for item in att_items),
            att_items,
        )
        self.assertTrue(
            all(item["kind"] == "attempt" and "sqli exploit" in item["title"].lower() for item in att_items),
            att_items,
        )

        def_res = admin_client.get("/api/activity?search=set%20to%20high", headers=ops_hdr)
        self.assertEqual(def_res.status_code, 200)
        def_items = def_res.json()
        self.assertTrue(
            any("Security level set to high" in item["subtitle"] for item in def_items),
            def_items,
        )
        self.assertTrue(
            all(item["kind"] == "defense" and "set to high" in item["subtitle"].lower() for item in def_items),
            def_items,
        )

        # Short substring ("de") must still filter in SQL without dropping older rows,
        # and LIKE wildcards ("%" / "_") must be escaped literally.
        sub_res = admin_client.get("/api/activity?search=de&type=defense", headers=ops_hdr)
        self.assertEqual(sub_res.status_code, 200)
        self.assertTrue(any(item["kind"] == "defense" for item in sub_res.json()))
        pct_res = admin_client.get("/api/activity?search=%25", headers=ops_hdr)
        self.assertEqual(pct_res.status_code, 200)
        self.assertEqual(pct_res.json(), [])


if __name__ == "__main__":
    unittest.main()
