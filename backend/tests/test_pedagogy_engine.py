import datetime
import json
import unittest
from types import SimpleNamespace
from unittest.mock import patch

import httpx
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

import backend.dvwa as dvwa_mod
import backend.main as main_mod
import backend.security as sec
import backend.tutor_engine as tutor_mod
from backend.auth import hash_password
from backend.database import Base, get_db
from backend.dvwa import DvwaCheckResult
from backend.models import Admin, Attempt, Attacker, Challenge, Defender, Moderator


CANONICAL_REFS = [
    ("SQLi Lab", "SQLi", "Easy", "vulnerabilities/sqli/", "' OR '1'='1"),
    ("Reflected XSS", "XSS", "Easy", "vulnerabilities/xss_r/", "<script>alert(1)</script>"),
    ("Stored XSS", "XSS", "Medium", "vulnerabilities/xss_s/", "<script>alert(1)</script>"),
    ("DOM XSS", "XSS", "Medium", "vulnerabilities/xss_d/", "<script>alert(1)</script>"),
    ("File Disclosure", "LFI", "Medium", "vulnerabilities/fi/?page=", "../../../../../etc/passwd"),
    ("Command Injection", "RCE", "Hard", "vulnerabilities/exec/", "127.0.0.1; id"),
    ("Blind SQLi", "SQLi (Blind)", "Hard", "vulnerabilities/sqli_blind/", "1' AND '1'='1"),
    ("File Upload", "Upload", "Hard", "vulnerabilities/upload/", "cf_probe.php"),
    ("Weak Session IDs", "Weak Session", "Medium", "vulnerabilities/weak_id/", "2"),
    ("CSRF Forgery", "CSRF", "Medium", "vulnerabilities/csrf/", "password_new=password&password_conf=password&Change=Change"),
    ("Brute Force", "Brute Force", "Easy", "vulnerabilities/brute/", "admin:password"),
    ("CSP Bypass", "CSP Bypass", "Hard", "vulnerabilities/csp/", "https://pastebin.com/raw/R570EE00"),
    ("CAPTCHA Skip", "CAPTCHA", "Medium", "vulnerabilities/captcha/", "step=2&password_new=password&password_conf=password&Change=Change"),
    ("JS Token Forge", "JavaScript", "Medium", "vulnerabilities/javascript/", "phrase=success&token=38581812b435834ebf84ebcc2c6424d6"),
]

SAMPLE_PHP_LOW = """<?php
if (isset($_GET['Submit'])) {
    $id = $_GET['id'];
    $query = "SELECT first_name, last_name FROM users WHERE user_id = '$id';";
    $result = mysqli_query($GLOBALS["___mysqli_ston"], $query);
}
?>"""

SAMPLE_PHP_MED = """<?php
if (isset($_POST['Submit'])) {
    $id = $_POST['id'];
    $id = mysqli_real_escape_string($GLOBALS["___mysqli_ston"], $id);
    $query = "SELECT first_name, last_name FROM users WHERE user_id = $id;";
    $result = mysqli_query($GLOBALS["___mysqli_ston"], $query);
}
?>"""

SAMPLE_PHP_IMP = """<?php
if (isset($_GET['Submit'])) {
    $id = $_GET['id'];
    if (is_numeric($id)) {
        $data = $db->prepare('SELECT first_name, last_name FROM users WHERE user_id = (:id) LIMIT 1;');
        $data->bindParam(':id', $id, PDO::PARAM_INT);
        $data->execute();
    }
}
?>"""


class PedagogyEngineTestCase(unittest.TestCase):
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
        tutor_mod.clear_pedagogy_state()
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
            self.admin = Admin(username="admin_ped", email="admin_ped@cyberforge.dev", password=pw, created_at=now)
            db.add(self.admin)
            db.flush()
            self.mod_a = Moderator(
                admin_id=self.admin.admin_id,
                username="mod_ped_a",
                email="mod_ped_a@cyberforge.dev",
                password=pw,
                created_at=now,
            )
            self.mod_b = Moderator(
                admin_id=self.admin.admin_id,
                username="mod_ped_b",
                email="mod_ped_b@cyberforge.dev",
                password=pw,
                created_at=now,
            )
            db.add_all([self.mod_a, self.mod_b])
            db.flush()

            self.attacker = Attacker(
                moderator_id=self.mod_a.moderator_id,
                username="att_ped",
                email="att_ped@cyberforge.dev",
                password=pw,
                created_at=now,
            )
            self.defender = Defender(
                moderator_id=self.mod_a.moderator_id,
                username="def_ped",
                email="def_ped@cyberforge.dev",
                password=pw,
                created_at=now,
            )
            db.add_all([self.attacker, self.defender])
            db.flush()

            self.challenges = []
            for idx, (title, vtype, diff, ref_url, ref_payload) in enumerate(CANONICAL_REFS):
                ch = Challenge(
                    moderator_id=None if idx > 0 else self.mod_a.moderator_id,
                    title=title,
                    vulnerability_type=vtype,
                    difficulty=diff,
                    dvwa_page_ref=ref_url,
                    reference_payload=ref_payload,
                )
                db.add(ch)
                self.challenges.append(ch)
            self.mod_b_challenge = Challenge(
                moderator_id=self.mod_b.moderator_id,
                title="Mod B Private SQLi",
                vulnerability_type="SQLi",
                difficulty="Medium",
                dvwa_page_ref="vulnerabilities/sqli/",
                reference_payload="' OR '1'='1",
            )
            db.add(self.mod_b_challenge)
            db.commit()
            for ch in self.challenges:
                db.refresh(ch)
            db.refresh(self.mod_b_challenge)

    def _plane_headers(self, plane: str, client_ip: str = "10.88.0.1") -> dict:
        return {
            "X-CyberForge-Plane": plane,
            "X-CyberForge-Gateway-Sig": sec.compute_plane_signature(plane),
            "X-Real-IP": client_ip,
        }

    def _login(self, username: str, plane: str, client_ip: str = "10.88.0.1") -> tuple[TestClient, dict]:
        c = TestClient(main_mod.app)
        origin = "http://127.0.0.1:8443" if plane == "ops" else "http://127.0.0.1:8080"
        res = c.post(
            "/api/auth/login",
            json={"username_or_email": username, "password": "CyberForge#2026!"},
            headers={
                **self._plane_headers(plane, client_ip=client_ip),
                "Origin": origin,
                "Sec-Fetch-Site": "same-origin",
            },
        )
        self.assertEqual(res.status_code, 200, res.text)
        return c, res.json()

    def test_zero_spoiler_leak_across_all_14_modules(self):
        att_client, _ = self._login("att_ped", "public", client_ip="10.88.0.10")
        pub_headers = self._plane_headers("public", client_ip="10.88.0.10")

        forbidden_spoilers = [
            "' OR '1'='1",
            "1 OR 1=1",
            "1' AND '1'='1",
            "127.0.0.1; id",
            "127.0.0.1 | id",
            "127.0.0.1|id",
            "<script>alert(1)</script>",
            "<sCrIpT>alert(1)</sCrIpT>",
            "<img src=x onerror=alert(1)>",
            "....//....//",
            "file:///etc/passwd",
            "TmV2ZXIgZ29pbmcgdG8gZ2l2ZSB5b3UgdXA=",
            "hidd3n_valu3",
            "38581812b435834ebf84ebcc2c6424d6",
            "XXsseccusXX",
            "ec7ef8687050b6fe803867ea696734c67b541dfafb286a0b1239f42ac5b0aa84",
        ]

        mock_sources = {"low": SAMPLE_PHP_LOW, "medium": SAMPLE_PHP_MED, "high": SAMPLE_PHP_MED, "impossible": SAMPLE_PHP_IMP}
        with patch.object(main_mod, "fetch_all_dvwa_sources", return_value=mock_sources):
            tracks = att_client.get("/api/tracks", headers=pub_headers)
            self.assertEqual(tracks.status_code, 200)
            tracks_dump = json.dumps(tracks.json())
            for token in forbidden_spoilers:
                self.assertNotIn(token, tracks_dump)

            for ch in self.challenges:
                res = att_client.get(f"/api/challenges/{ch.challenge_id}/source", headers=pub_headers)
                self.assertEqual(res.status_code, 200)
                body = res.json()
                serialized = json.dumps(body)
                for token in forbidden_spoilers:
                    self.assertNotIn(token, serialized, f"Spoiler '{token}' leaked on {ch.title}")
                self.assertFalse(body["sink_located"])
                self.assertEqual(body["vulnerable_lines"], [])
                self.assertIsNone(body["sink_pattern"])
                self.assertEqual(body["debrief"], {})
                self.assertIsNone(body["hardened_code"])
                self.assertNotIn("impossible", body["sources_by_tier"])
                self.assertEqual(body["unlocked_hint_tier"], 1)

    def test_blind_sink_locate_and_mystery_mode(self):
        att_client, att_login = self._login("att_ped", "public", client_ip="10.88.0.11")
        pub_headers = {
            **self._plane_headers("public", client_ip="10.88.0.11"),
            "Origin": "http://127.0.0.1:8080",
            "Sec-Fetch-Site": "same-origin",
            "X-CyberForge-CSRF": att_login["csrf_token"],
        }
        ch = self.challenges[0]
        mock_sources = {"low": SAMPLE_PHP_LOW, "medium": SAMPLE_PHP_MED, "impossible": SAMPLE_PHP_IMP}

        with patch.object(main_mod, "fetch_all_dvwa_sources", return_value=mock_sources):
            # Mystery mode redacts module_key & category
            mys = att_client.get(f"/api/challenges/{ch.challenge_id}/source?mystery=true", headers=pub_headers)
            self.assertEqual(mys.status_code, 200)
            mys_json = mys.json()
            self.assertIsNone(mys_json["module_key"])
            self.assertEqual(mys_json["owasp_category"], "Classified · Mystery Assessment")
            self.assertGreaterEqual(len(mys_json["cwe_options"]), 5)

            # Wrong sink line gives Socratic feedback without leaking target line
            wrong_line = att_client.post(
                f"/api/challenges/{ch.challenge_id}/locate-sink",
                json={"line_number": 2},
                headers=pub_headers,
            )
            self.assertEqual(wrong_line.status_code, 200)
            self.assertFalse(wrong_line.json()["correct"])
            self.assertEqual(wrong_line.json()["vulnerable_lines"], [])

            # Line 5 matches mysqli_query in SAMPLE_PHP_LOW
            right_line = att_client.post(
                f"/api/challenges/{ch.challenge_id}/locate-sink",
                json={"line_number": 5},
                headers=pub_headers,
            )
            self.assertEqual(right_line.status_code, 200)
            self.assertTrue(right_line.json()["correct"])
            self.assertTrue(right_line.json()["sink_located"])
            self.assertIn(5, right_line.json()["vulnerable_lines"])

            # Wrong Mystery CWE classification does not spoil correct CWE
            wrong_cwe = att_client.post(
                f"/api/challenges/{ch.challenge_id}/classify-mystery",
                json={"cwe_id": "CWE-79"},
                headers=pub_headers,
            )
            self.assertEqual(wrong_cwe.status_code, 200)
            self.assertFalse(wrong_cwe.json()["correct"])
            self.assertIsNone(wrong_cwe.json()["cwe_id"])

            right_cwe = att_client.post(
                f"/api/challenges/{ch.challenge_id}/classify-mystery",
                json={"cwe_id": "CWE-89"},
                headers=pub_headers,
            )
            self.assertEqual(right_cwe.status_code, 200)
            self.assertTrue(right_cwe.json()["correct"])
            self.assertEqual(right_cwe.json()["cwe_id"], "CWE-89")

    def test_defender_mandatory_gates_and_medium_blacklist_failure(self):
        def_client, def_login = self._login("def_ped", "public", client_ip="10.88.0.12")
        def_headers = {
            **self._plane_headers("public", client_ip="10.88.0.12"),
            "Origin": "http://127.0.0.1:8080",
            "Sec-Fetch-Site": "same-origin",
            "X-CyberForge-CSRF": def_login["csrf_token"],
        }
        ch = self.challenges[0]
        mock_sources = {"low": SAMPLE_PHP_LOW, "medium": SAMPLE_PHP_MED, "impossible": SAMPLE_PHP_IMP}

        # 1. Missing patch_option_id + unlocated sink must yield verified=False even on impossible
        blocked_after = DvwaCheckResult(False, "dvwa_live", 200, "impossible", "Blocked all vectors.")
        baseline_before = {"exploited": True, "http_status": 200, "evidence": "Vulnerable on low."}
        all_blocked_matrix = [
            {"id": "low_baseline", "label": "Low · String Quote Breakout", "exploited": False, "http_status": 200, "evidence": "Blocked"},
            {"id": "medium_bypass", "label": "Medium · Unquoted Numeric Tautology", "exploited": False, "http_status": 200, "evidence": "Blocked"},
        ]

        with (
            patch.object(main_mod, "fetch_all_dvwa_sources", return_value=mock_sources),
            patch.object(main_mod, "verify_defense", return_value=(blocked_after, baseline_before, all_blocked_matrix)),
        ):
            r_no_quiz = def_client.post(
                "/api/defenses",
                json={"challenge_id": ch.challenge_id, "security_level_applied": "impossible"},
                headers=def_headers,
            )
            self.assertEqual(r_no_quiz.status_code, 201)
            j_no_quiz = r_no_quiz.json()
            self.assertFalse(j_no_quiz["verified"])
            self.assertFalse(j_no_quiz["sink_located"])
            self.assertFalse(j_no_quiz["patch_correct"])

            # Wrong patch_option_id feedback must NOT say "Better approach:"
            r_wrong_quiz = def_client.post(
                "/api/defenses",
                json={"challenge_id": ch.challenge_id, "security_level_applied": "impossible", "patch_option_id": "opt_a", "located_line": 5},
                headers=def_headers,
            )
            self.assertEqual(r_wrong_quiz.status_code, 201)
            j_wrong = r_wrong_quiz.json()
            self.assertFalse(j_wrong["verified"])
            self.assertTrue(j_wrong["sink_located"])
            self.assertNotIn("Better approach", j_wrong["patch_feedback"])
            self.assertNotIn("Bind typed parameters", j_wrong["patch_feedback"])

        # 2. Broken medium blacklist (Low blocked, Medium bypass exploited) must yield verified=False!
        med_breached_after = DvwaCheckResult(True, "dvwa_live", 200, "medium", "Breached on 'medium' by Medium · Unquoted Numeric Tautology.")
        med_matrix = [
            {"id": "low_baseline", "label": "Low · String Quote Breakout", "exploited": False, "http_status": 200, "evidence": "Blocked"},
            {"id": "medium_bypass", "label": "Medium · Unquoted Numeric Tautology", "exploited": True, "http_status": 200, "evidence": "Dumped 5 rows"},
        ]
        with (
            patch.object(main_mod, "fetch_all_dvwa_sources", return_value=mock_sources),
            patch.object(main_mod, "verify_defense", return_value=(med_breached_after, baseline_before, med_matrix)),
        ):
            r_med = def_client.post(
                "/api/defenses",
                json={"challenge_id": ch.challenge_id, "security_level_applied": "medium", "patch_option_id": "opt_b"},
                headers=def_headers,
            )
            self.assertEqual(r_med.status_code, 201)
            self.assertFalse(r_med.json()["verified"])
            self.assertEqual(len(r_med.json()["replay_matrix"]), 2)

        # 3. Located sink + opt_b + impossible all-blocked -> verified=True (+150)
        with (
            patch.object(main_mod, "fetch_all_dvwa_sources", return_value=mock_sources),
            patch.object(main_mod, "verify_defense", return_value=(blocked_after, baseline_before, all_blocked_matrix)),
        ):
            r_ok = def_client.post(
                "/api/defenses",
                json={"challenge_id": ch.challenge_id, "security_level_applied": "impossible", "patch_option_id": "opt_b"},
                headers=def_headers,
            )
            self.assertEqual(r_ok.status_code, 201)
            j_ok = r_ok.json()
            self.assertTrue(j_ok["verified"])
            self.assertEqual(j_ok["score_earned"], 150)
            self.assertEqual(json.dumps(j_ok["replay_matrix"]).find("1 OR 1=1"), -1)

    def test_probe_crlf_guard_and_mastery_and_ops_cohort_readiness(self):
        att_client, att_login = self._login("att_ped", "public", client_ip="10.88.0.13")
        att_headers = {
            **self._plane_headers("public", client_ip="10.88.0.13"),
            "Origin": "http://127.0.0.1:8080",
            "Sec-Fetch-Site": "same-origin",
            "X-CyberForge-CSRF": att_login["csrf_token"],
        }
        ch = self.challenges[0]

        probe_mock = DvwaCheckResult(False, "dvwa_live", 200, "medium", "Escaped single quotes in medium.", {"response_status": 200})
        with patch.object(main_mod, "verify_attack", return_value=probe_mock):
            p_res = att_client.post(
                f"/api/challenges/{ch.challenge_id}/probe",
                json={"payload_used": "1' OR '1'='1", "target_security_level": "medium", "method": "POST"},
                headers=att_headers,
            )
            self.assertEqual(p_res.status_code, 200)
            p_json = p_res.json()
            self.assertEqual(p_json["dvwa_http_status"], 200)
            self.assertIn("headline", p_json["diagnostic"])

        # Probe must NOT persist any Attempt rows
        with self.TestingSessionLocal() as db:
            self.assertEqual(db.query(Attempt).count(), 0)

        # CRLF inside header override rejected 422
        bad_crlf = att_client.post(
            f"/api/challenges/{ch.challenge_id}/probe",
            json={"payload_used": "1", "target_security_level": "low", "headers": {"Referer": "http://x\r\nEvil: 1"}},
            headers=att_headers,
        )
        self.assertEqual(bad_crlf.status_code, 422)

        # Mastery & recall-check
        mastery = att_client.get("/api/mastery", headers=self._plane_headers("public", client_ip="10.88.0.13"))
        self.assertEqual(mastery.status_code, 200)
        self.assertEqual(mastery.json()["belt"], "White Belt")
        self.assertNotIn("is_vulnerable", mastery.json()["recall_drill"])

        recall = att_client.post(
            "/api/mastery/recall-check",
            json={"module_key": "sqli", "answer_vulnerable": True},
            headers=att_headers,
        )
        self.assertEqual(recall.status_code, 200)
        self.assertTrue(recall.json()["correct"])

        # Ops cohort readiness denied for attacker (403) and scoped for mod_a (excludes mod_b challenge)
        self.assertEqual(
            att_client.get("/api/moderator/cohort-readiness", headers=self._plane_headers("public", client_ip="10.88.0.13")).status_code,
            403,
        )
        mod_client, _ = self._login("mod_ped_a", "ops", client_ip="10.88.0.14")
        mod_ready = mod_client.get("/api/moderator/cohort-readiness", headers=self._plane_headers("ops", client_ip="10.88.0.14"))
        self.assertEqual(mod_ready.status_code, 200)
        ch_ids = {c["challenge_id"] for c in mod_ready.json()["challenges"]}
        self.assertIn(ch.challenge_id, ch_ids)
        self.assertNotIn(self.mod_b_challenge.challenge_id, ch_ids)

    def test_bar_raiser_p0_and_p1_regressions(self):
        att_client, att_login = self._login("att_ped", "public", client_ip="10.88.0.15")
        att_headers = {
            **self._plane_headers("public", client_ip="10.88.0.15"),
            "Origin": "http://127.0.0.1:8080",
            "Sec-Fetch-Site": "same-origin",
            "X-CyberForge-CSRF": att_login["csrf_token"],
        }
        ch_sqli = self.challenges[0]
        mock_sources = {"low": SAMPLE_PHP_LOW, "medium": SAMPLE_PHP_MED, "impossible": SAMPLE_PHP_IMP}

        # P0-1: Closed file_header enum & basename-only upload filename validation
        bad_hdr = att_client.post(
            f"/api/challenges/{ch_sqli.challenge_id}/probe",
            json={"payload_used": "cf.php", "file_header": "<?php system($_GET['c']); ?>"},
            headers=att_headers,
        )
        self.assertEqual(bad_hdr.status_code, 422)
        bad_fname = att_client.post(
            f"/api/challenges/{ch_sqli.challenge_id}/probe",
            json={"payload_used": "cf.php", "filename": "../../var/www/shell.php", "file_header": "gif89a"},
            headers=att_headers,
        )
        self.assertEqual(bad_fname.status_code, 422)

        # P0-2: _run_csrf keeps DVWA admin credential invariant even when non-default password submitted
        captured_csrf_params = {}

        def fake_csrf_get(path, params=None, headers=None, follow_redirects=False):
            captured_csrf_params.update(params or {})
            return SimpleNamespace(
                status_code=200,
                text="<pre>Password Changed.</pre>",
                headers=httpx.Headers({}),
                cookies={},
                request=SimpleNamespace(method="GET", url=f"http://dvwa{path}", headers={}),
            )

        csrf_res = dvwa_mod._run_csrf(
            SimpleNamespace(get=fake_csrf_get),
            "password_new=attackerNewPw123&password_conf=attackerNewPw123&Change=Change",
            "low",
        )
        self.assertTrue(csrf_res.matched)
        self.assertEqual(captured_csrf_params["password_new"], dvwa_mod._get_password())
        self.assertEqual(captured_csrf_params["password_conf"], dvwa_mod._get_password())

        # P0-3 + P1-11: _has_unescaped_xss rejects htmlspecialchars() & _run_csp blocks traversal + impossible JSONP
        self.assertFalse(dvwa_mod._has_unescaped_xss("Hello &lt;img src=x onerror=alert(1)&gt;"))
        self.assertTrue(dvwa_mod._has_unescaped_xss("Hello <img src=x onerror=alert(1)>"))

        class DummyCspClient:
            def get(self, path, params=None):
                return SimpleNamespace(
                    status_code=200,
                    text='<script src="source/impossible.js"></script>' if "jsonp" not in path else "alert(1);",
                    headers=httpx.Headers({"content-security-policy": "script-src 'self';"}),
                    cookies={},
                    request=SimpleNamespace(method="GET", url=f"http://dvwa{path}", headers={}),
                )

            def post(self, path, data=None):
                return SimpleNamespace(
                    status_code=200,
                    text='<script src="source/impossible.js"></script>',
                    headers=httpx.Headers({"content-security-policy": "script-src 'self';"}),
                    cookies={},
                    request=SimpleNamespace(method="POST", url=f"http://dvwa{path}", headers={}),
                )

        csp_imp = dvwa_mod._run_csp(DummyCspClient(), "source/jsonp.php?callback=alert", "impossible")
        self.assertFalse(csp_imp.matched)
        csp_trav = dvwa_mod._run_csp(DummyCspClient(), "../../etc/passwd?callback=alert", "high")
        self.assertFalse(csp_trav.matched)

        # P0-4: Cross-tenant Moderator A gets 403 on Moderator B challenge /classify-mystery
        mod_a_client, mod_a_login = self._login("mod_ped_a", "ops", client_ip="10.88.0.16")
        mod_a_headers = {
            **self._plane_headers("ops", client_ip="10.88.0.16"),
            "Origin": "http://127.0.0.1:8443",
            "Sec-Fetch-Site": "same-origin",
            "X-CyberForge-CSRF": mod_a_login["csrf_token"],
        }
        mod_b_cls = mod_a_client.post(
            f"/api/challenges/{self.mod_b_challenge.challenge_id}/classify-mystery",
            json={"cwe_id": "CWE-89"},
            headers=mod_a_headers,
        )
        self.assertEqual(mod_b_cls.status_code, 403)

        # P1-6 & P1-7: Mystery mode redacts track/hints/symptom/quiz; normal /source hides trap_type
        with patch.object(main_mod, "fetch_all_dvwa_sources", return_value=mock_sources):
            mys = att_client.get(f"/api/challenges/{ch_sqli.challenge_id}/source?mystery=true", headers=att_headers).json()
            self.assertEqual(mys["track_id"], "track_mystery")
            self.assertEqual(mys["incident_brief"].get("ai_copilot_note"), "")
            self.assertNotIn("MariaDB", mys["incident_brief"].get("symptom", ""))
            self.assertEqual(mys["patch_quiz"]["options"], [])

            def_client, def_login = self._login("def_ped", "public", client_ip="10.88.0.17")
            def_headers = {
                **self._plane_headers("public", client_ip="10.88.0.17"),
                "Origin": "http://127.0.0.1:8080",
                "Sec-Fetch-Site": "same-origin",
                "X-CyberForge-CSRF": def_login["csrf_token"],
            }
            def_src = def_client.get(f"/api/challenges/{ch_sqli.challenge_id}/source", headers=def_headers).json()
            for opt in def_src["patch_quiz"]["options"]:
                self.assertNotIn("trap_type", opt)

            # Submitting the AI-copilot trap returns patch_is_copilot_trap=True AFTER grading
            trap_opt = next(
                opt["id"]
                for opt in main_mod.get_public_guide("sqli")["patch_quiz"]["options"]
                if "escaping" in opt["label"].lower() or "real_escape" in opt["code_snippet"]
            )
            blocked_after = DvwaCheckResult(False, "dvwa_live", 200, "impossible", "Blocked.")
            baseline_before = {"exploited": True, "http_status": 200, "evidence": "Breached"}
            with patch.object(main_mod, "verify_defense", return_value=(blocked_after, baseline_before, [])):
                trap_res = def_client.post(
                    "/api/defenses",
                    json={"challenge_id": ch_sqli.challenge_id, "security_level_applied": "impossible", "patch_option_id": trap_opt, "located_line": 5},
                    headers=def_headers,
                )
                self.assertEqual(trap_res.status_code, 201)
                self.assertTrue(trap_res.json()["patch_is_copilot_trap"])

        # P1-8: Rate limiting on /classify-mystery, /locate-sink, and /recall-check
        statuses = [
            att_client.post(f"/api/challenges/{ch_sqli.challenge_id}/classify-mystery", json={"cwe_id": "CWE-79"}, headers=att_headers).status_code
            for _ in range(13)
        ]
        self.assertIn(429, statuses)

        # P1-9: "__DEFENSE_WEAK_ID_PROBE__" does not auto-win on public /api/attempts
        weak_ch = next(c for c in self.challenges if "weak_id" in (c.dvwa_page_ref or ""))
        with patch.object(dvwa_mod, "_create_dvwa_session") as mock_sess:
            mock_sess.return_value.__enter__.return_value = SimpleNamespace(
                get=lambda *a, **k: SimpleNamespace(status_code=200, text="", headers=httpx.Headers({}), cookies={}, request=SimpleNamespace(method="GET", url="http://dvwa/", headers={})),
                post=lambda *a, **k: SimpleNamespace(status_code=200, text="", headers=httpx.Headers({"set-cookie": "dvwaSession=5"}), cookies={"dvwaSession": "5"}, request=SimpleNamespace(method="POST", url="http://dvwa/", headers={})),
            )
            weak_pub = dvwa_mod.verify_attack(weak_ch, "__DEFENSE_WEAK_ID_PROBE__", "low")
            self.assertIsNotNone(weak_pub)
            self.assertFalse(weak_pub.matched)


if __name__ == "__main__":
    unittest.main()
