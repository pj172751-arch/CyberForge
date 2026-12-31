import datetime
import json
import pathlib
import re
import unittest
from types import SimpleNamespace
from unittest.mock import patch

from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from sqlalchemy import create_engine

import backend.lab_guides as shim_mod
import backend.main as main_mod
import backend.security as sec
import backend.tutor_engine as tutor_mod
from backend.auth import hash_password
from backend.curriculum import (
    ALL_CWE_OPTIONS,
    LAB_GUIDES,
    LEARNING_TRACKS,
    get_foundations_catalog,
    get_paths_catalog,
    get_public_recall_drill,
    get_role_course_detail,
    get_role_courses_catalog,
    get_role_courses_for_role,
    grade_role_course_exam,
)
from backend.seed import CANONICAL_AI_CHALLENGES, CANONICAL_DVWA_CHALLENGES, CANONICAL_MODERN_CHALLENGES
from backend.database import Base, get_db
from backend.dvwa import DvwaCheckResult
from backend.models import Admin, Attempt, Attacker, Challenge, Defense, Defender, Moderator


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


class CurriculumIntegrityTestCase(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.engine = create_engine(
            "sqlite:///:memory:",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(bind=cls.engine)
        cls.TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=cls.engine)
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
            self.admin = Admin(username="admin_m2a", email="admin_m2a@cyberforge.dev", password=pw, created_at=now)
            db.add(self.admin)
            db.flush()
            self.mod = Moderator(
                admin_id=self.admin.admin_id,
                username="mod_m2a",
                email="mod_m2a@cyberforge.dev",
                password=pw,
                created_at=now,
            )
            db.add(self.mod)
            db.flush()
            self.attacker = Attacker(
                moderator_id=self.mod.moderator_id,
                username="att_m2a",
                email="att_m2a@cyberforge.dev",
                password=pw,
                created_at=now,
            )
            self.defender = Defender(
                moderator_id=self.mod.moderator_id,
                username="def_m2a",
                email="def_m2a@cyberforge.dev",
                password=pw,
                created_at=now,
            )
            db.add_all([self.attacker, self.defender])
            db.flush()

            self.challenges = []
            for title, vtype, diff, ref_url, ref_payload in CANONICAL_REFS:
                ch = Challenge(
                    moderator_id=self.mod.moderator_id,
                    title=title,
                    vulnerability_type=vtype,
                    difficulty=diff,
                    dvwa_page_ref=ref_url,
                    reference_payload=ref_payload,
                )
                db.add(ch)
                self.challenges.append(ch)
            db.commit()
            for ch in self.challenges:
                db.refresh(ch)
            self.attacker_id = self.attacker.attacker_id
            self.defender_id = self.defender.defender_id

    def _plane_headers(self, plane: str, client_ip: str = "10.77.0.1") -> dict:
        return {
            "X-CyberForge-Plane": plane,
            "X-CyberForge-Gateway-Sig": sec.compute_plane_signature(plane),
            "X-Real-IP": client_ip,
        }

    def _login(self, username: str, plane: str, client_ip: str = "10.77.0.1") -> tuple[TestClient, dict]:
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

    def test_curriculum_schema_coverage_and_shim_parity(self):
        paths_cat = get_paths_catalog()
        foundations_cat = get_foundations_catalog()

        self.assertEqual(len(paths_cat.experience_lenses), 3)
        self.assertEqual(len(paths_cat.paths), 4)
        self.assertEqual(len(foundations_cat.labs), 14)
        self.assertEqual(len(foundations_cat.placement_check.questions), 4)
        self.assertEqual(
            [lab.interaction_type for lab in foundations_cat.labs[:4]],
            ["wire_inspect", "taint_trace", "filter_bypass", "diff_audit"],
        )
        self.assertEqual(
            [lab.id for lab in foundations_cat.labs[4:]],
            [f"D0.{i}" for i in range(1, 11)],
        )

        live_modules = [m for tr in LEARNING_TRACKS for m in tr["modules"]]
        self.assertEqual(len(live_modules), 24)
        self.assertEqual(len(ALL_CWE_OPTIONS), 21)
        self.assertEqual(len({opt["id"] for opt in ALL_CWE_OPTIONS}), 21)

        seen_drill_ids = set()
        vuln_spoilers = (
            "sql injection",
            "xss",
            "csrf",
            "lfi",
            "command injection",
            "captcha",
            "csp",
            "idor",
            "bola",
            "jwt",
            "mass assignment",
            "introspection",
            "batching",
            "alg=none",
            "prompt injection",
            "rag",
            "mcp",
            "triage",
            "cwe",
        )
        for mod in live_modules:
            guide = LAB_GUIDES[mod]
            self.assertEqual(len(guide["taint_pipeline"]), 3)
            self.assertEqual(len(guide["cross_stack_fixes"]["pr_checklist"]), 3)
            self.assertIn("for_attacker", guide["cross_role_debrief"])
            self.assertIn("for_defender", guide["cross_role_debrief"])
            drill = guide["recall_drill"]
            self.assertNotIn(mod, drill["drill_id"])
            seen_drill_ids.add(drill["drill_id"])
            prompt_lower = drill["prompt"].lower()
            for term in vuln_spoilers:
                self.assertNotIn(term, prompt_lower)

        self.assertEqual(len(seen_drill_ids), 24)
        self.assertEqual(seen_drill_ids, {f"drill_{i:02d}" for i in range(1, 25)})
        self.assertIs(shim_mod.get_public_guide, main_mod.get_public_guide)

        # Verify bounded _PROBED_CHALLENGES purge & clear semantics
        tutor_mod.mark_challenge_probed("attacker", 99, 101)
        self.assertTrue(tutor_mod.has_probed_challenge("attacker", 99, 101))
        tutor_mod.purge_challenge_pedagogy(101)
        self.assertFalse(tutor_mod.has_probed_challenge("attacker", 99, 101))
        tutor_mod.mark_challenge_probed("attacker", 99, 102)
        tutor_mod.purge_user_pedagogy("attacker", 99)
        self.assertFalse(tutor_mod.has_probed_challenge("attacker", 99, 102))

    def test_zero_spoilers_on_tracks_roadmap_and_pre_solve_source(self):
        unauth = TestClient(main_mod.app)
        self.assertEqual(
            unauth.get("/api/curriculum/roadmap", headers=self._plane_headers("public", client_ip="10.77.0.2")).status_code,
            401,
        )

        att_client, _ = self._login("att_m2a", "public", client_ip="10.77.0.3")
        headers = self._plane_headers("public", client_ip="10.77.0.3")

        forbidden_keys = (
            '"cross_stack_fixes"',
            '"cross_role_debrief"',
            '"debrief"',
            '"hints"',
            '"sink_pattern"',
            '"patch_quiz"',
            '"predict_check"',
            '"is_vulnerable"',
            "' OR '1'='1",
        )

        tracks_res = att_client.get("/api/tracks", headers=headers)
        self.assertEqual(tracks_res.status_code, 200)
        tracks_dump = json.dumps(tracks_res.json())
        for token in forbidden_keys:
            self.assertNotIn(token, tracks_dump)

        roadmap_res = att_client.get("/api/curriculum/roadmap", headers=headers)
        self.assertEqual(roadmap_res.status_code, 200)
        roadmap_json = roadmap_res.json()
        self.assertEqual(len(roadmap_json["paths"]), 4)
        self.assertEqual(len(roadmap_json["foundations"]["labs"]), 4)
        self.assertEqual(len(roadmap_json["module_cards"]), 24)
        self.assertEqual(roadmap_json["upcoming_module_titles"], {})
        roadmap_dump = json.dumps(roadmap_json)
        for token in forbidden_keys:
            self.assertNotIn(token, roadmap_dump)

        mock_sources = {"low": SAMPLE_PHP_LOW, "medium": SAMPLE_PHP_MED, "impossible": SAMPLE_PHP_IMP}
        with patch.object(main_mod, "fetch_all_dvwa_sources", return_value=mock_sources):
            src_res = att_client.get(f"/api/challenges/{self.challenges[0].challenge_id}/source", headers=headers)
        self.assertEqual(src_res.status_code, 200)
        src_json = src_res.json()
        self.assertFalse(src_json["probed"])
        self.assertIsNone(src_json["cross_stack_fixes"])
        self.assertIsNone(src_json["cross_role_debrief"])
        self.assertEqual(src_json["debrief"], {})
        self.assertEqual(len(src_json["taint_pipeline"]), 3)
        self.assertIsNotNone(src_json["predict_check"])

    def test_post_solve_transfer(self):
        att_client, _ = self._login("att_m2a", "public", client_ip="10.77.0.4")
        def_client, _ = self._login("def_m2a", "public", client_ip="10.77.0.5")
        ch_sqli = self.challenges[0]

        with self.TestingSessionLocal() as db:
            now = datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None)
            db.add(
                Attempt(
                    attacker_id=self.attacker_id,
                    challenge_id=ch_sqli.challenge_id,
                    payload_used="[tier:low] ' OR '1'='1",
                    status="success",
                    timestamp=now,
                    score_earned=100,
                )
            )
            db.add(
                Defense(
                    defender_id=self.defender_id,
                    challenge_id=ch_sqli.challenge_id,
                    security_level_applied="impossible",
                    verified=True,
                    timestamp=now,
                    score_earned=150,
                )
            )
            db.commit()

        mock_sources = {"low": SAMPLE_PHP_LOW, "medium": SAMPLE_PHP_MED, "impossible": SAMPLE_PHP_IMP}
        with patch.object(main_mod, "fetch_all_dvwa_sources", return_value=mock_sources):
            att_src = att_client.get(
                f"/api/challenges/{ch_sqli.challenge_id}/source",
                headers=self._plane_headers("public", client_ip="10.77.0.4"),
            ).json()
            self.assertIsNotNone(att_src["cross_stack_fixes"])
            self.assertIn("python_fastapi", att_src["cross_stack_fixes"])
            self.assertIn("node_express", att_src["cross_stack_fixes"])
            self.assertEqual(len(att_src["cross_stack_fixes"]["pr_checklist"]), 3)
            self.assertIn("key_diff", att_src["cross_role_debrief"])

            def_src = def_client.get(
                f"/api/challenges/{ch_sqli.challenge_id}/source",
                headers=self._plane_headers("public", client_ip="10.77.0.5"),
            ).json()
            self.assertIsNotNone(def_src["cross_stack_fixes"])
            self.assertIn("medium_bypass_anatomy", def_src["cross_role_debrief"])

    def test_curiosity_hint_tier2_unlock_and_non_punitive_trust_score(self):
        att_client, att_login = self._login("att_m2a", "public", client_ip="10.77.0.6")
        headers = {
            **self._plane_headers("public", client_ip="10.77.0.6"),
            "Origin": "http://127.0.0.1:8080",
            "Sec-Fetch-Site": "same-origin",
            "X-CyberForge-CSRF": att_login["csrf_token"],
        }
        ch_sqli = self.challenges[0]
        mock_sources = {"low": SAMPLE_PHP_LOW, "medium": SAMPLE_PHP_MED, "impossible": SAMPLE_PHP_IMP}
        probe_mock = DvwaCheckResult(False, "dvwa_live", 200, "low", "Normal single row returned.", {"response_status": 200})

        with (
            patch.object(main_mod, "fetch_all_dvwa_sources", return_value=mock_sources),
            patch.object(main_mod, "verify_attack", return_value=probe_mock),
        ):
            loc_res = att_client.post(
                f"/api/challenges/{ch_sqli.challenge_id}/locate-sink",
                json={"line_number": 5},
                headers=headers,
            )
            self.assertTrue(loc_res.json()["correct"])

            probe_res = att_client.post(
                f"/api/challenges/{ch_sqli.challenge_id}/probe",
                json={"payload_used": "1", "target_security_level": "low"},
                headers=headers,
            )
            self.assertEqual(probe_res.status_code, 200)

            src_json = att_client.get(f"/api/challenges/{ch_sqli.challenge_id}/source", headers=headers).json()
            self.assertTrue(src_json["sink_located"])
            self.assertTrue(src_json["probed"])
            self.assertEqual(src_json["unlocked_hint_tier"], 2)
            self.assertEqual(len(src_json["hints"]), 2)

        # Non-punitive trust_score: failures never lower trust_score
        tracks = [{"track_id": "t1", "completed": 1, "total": 3}, {"track_id": "t2", "completed": 0, "total": 5}]
        clean = tutor_mod.compute_mastery_profile("attacker", 14, {1, 2}, tracks, total_attempts=2, failed_attempts=0)
        exploratory = tutor_mod.compute_mastery_profile("attacker", 14, {1, 2}, tracks, total_attempts=52, failed_attempts=50)
        self.assertEqual(clean["trust_score"], exploratory["trust_score"])

    def test_unprimed_two_step_recall_and_postgres_decay_queue(self):
        att_client, att_login = self._login("att_m2a", "public", client_ip="10.77.0.7")
        headers = {
            **self._plane_headers("public", client_ip="10.77.0.7"),
            "Origin": "http://127.0.0.1:8080",
            "Sec-Fetch-Site": "same-origin",
            "X-CyberForge-CSRF": att_login["csrf_token"],
        }

        now = datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None)
        ch_due = self.challenges[1]     # xss_r -> drill_04 (30d -> review_due)
        ch_fade = self.challenges[2]    # xss_s -> drill_05 (12d -> fading)
        ch_fresh = self.challenges[0]   # sqli -> drill_01 (2d -> fresh)

        with self.TestingSessionLocal() as db:
            db.add_all(
                [
                    Attempt(attacker_id=self.attacker_id, challenge_id=ch_due.challenge_id, payload_used="[tier:low] p", status="success", timestamp=now - datetime.timedelta(days=30), score_earned=100),
                    Attempt(attacker_id=self.attacker_id, challenge_id=ch_fade.challenge_id, payload_used="[tier:low] p", status="success", timestamp=now - datetime.timedelta(days=12), score_earned=100),
                    Attempt(attacker_id=self.attacker_id, challenge_id=ch_fresh.challenge_id, payload_used="[tier:low] p", status="success", timestamp=now - datetime.timedelta(days=2), score_earned=100),
                ]
            )
            db.commit()

        mastery_res = att_client.get("/api/mastery", headers=self._plane_headers("public", client_ip="10.77.0.7"))
        self.assertEqual(mastery_res.status_code, 200)
        mjson = mastery_res.json()
        self.assertEqual(mjson["decay_counts"], {"fresh": 1, "fading": 1, "review_due": 1, "unattempted": 21})

        due_did = get_public_recall_drill("xss_r")["drill_id"]
        fade_did = get_public_recall_drill("xss_s")["drill_id"]
        fresh_did = get_public_recall_drill("sqli")["drill_id"]
        self.assertEqual(mjson["recall_queue"][:3], [due_did, fade_did, fresh_did])

        drill = mjson["recall_drill"]
        self.assertEqual(drill["drill_id"], due_did)
        self.assertNotIn("module_key", drill)
        self.assertNotIn("is_vulnerable", drill)
        self.assertEqual(len(drill["cwe_options"]), 4)
        self.assertEqual(drill["decay_status"], "review_due")

        # 2-step recall check: right boundary, wrong CWE -> overall False
        wrong_cwe = att_client.post(
            "/api/mastery/recall-check",
            json={"drill_id": due_did, "answer_vulnerable": True, "selected_cwe_id": "CWE-89"},
            headers=headers,
        )
        self.assertEqual(wrong_cwe.status_code, 200)
        self.assertFalse(wrong_cwe.json()["correct"])
        self.assertTrue(wrong_cwe.json()["boundary_correct"])
        self.assertFalse(wrong_cwe.json()["cwe_correct"])

        # Right boundary + right CWE -> overall True
        right_both = att_client.post(
            "/api/mastery/recall-check",
            json={"drill_id": due_did, "answer_vulnerable": True, "selected_cwe_id": "CWE-79"},
            headers=headers,
        )
        self.assertEqual(right_both.status_code, 200)
        self.assertTrue(right_both.json()["correct"])
        self.assertTrue(right_both.json()["boundary_correct"])
        self.assertTrue(right_both.json()["cwe_correct"])
        self.assertEqual(right_both.json()["cwe_id"], "CWE-79")

    def test_role_courses_catalog_coverage_and_module_parity(self):
        catalog = get_role_courses_catalog()
        self.assertEqual(len(catalog.courses), 28)
        shared_found_ids = [lab.id for lab in get_foundations_catalog().labs if lab.id.startswith("L0.")]
        expected_live = {m for tr in LEARNING_TRACKS for m in tr["modules"]}
        self.assertEqual(len(expected_live), 24)

        att_courses = get_role_courses_for_role("attacker")
        def_courses = get_role_courses_for_role("defender")
        self.assertEqual(
            [c["course_id"] for c in att_courses],
            [
                "a00_foundations",
                "a01_sqli",
                "a02_exec",
                "a03_auth_tokens",
                "a04_xss",
                "a05_csp_js",
                "a06_csrf_captcha",
                "a07_files_upload",
                "a08_rest_bola_mass",
                "a09_jwt_auth",
                "a10_graphql",
                "a11_ai_chat_docs",
                "a12_ai_agents_plugins",
            ],
        )
        self.assertEqual(
            [c["course_id"] for c in def_courses],
            [
                "d00_threat_triage",
                "d00b_soc_triage",
                "d00c_validation_guards",
                "d00d_patch_craft",
                "d01_soc_injection",
                "d02_session_entropy",
                "d03_xss_encoding",
                "d04_csp_integrity",
                "d05_csrf_workflow",
                "d06_upload_paths",
                "d07_api_rebac_dto",
                "d08_jwt_pinning",
                "d09_graphql_ast",
                "d10_ai_chat_docs",
                "d11_ai_agents_plugins",
            ],
        )

        academy_expected = {
            "d00_threat_triage": ["D0.1", "D0.2"],
            "d00b_soc_triage": ["D0.3", "D0.4"],
            "d00c_validation_guards": ["D0.5", "D0.6"],
            "d00d_patch_craft": ["D0.7", "D0.8"],
        }
        for role, summary_list in (("attacker", att_courses), ("defender", def_courses)):
            covered_live: list[str] = []
            for summary in summary_list:
                for hidden_key in ("lesson_sections", "mini_exam", "correct_id", "explanation", "highlight_reason"):
                    self.assertNotIn(hidden_key, summary)
                if summary["status"] == "foundation":
                    if role == "attacker":
                        self.assertEqual(summary["foundation_ids"], shared_found_ids)
                        self.assertEqual(summary["course_format"], "classic")
                    else:
                        self.assertEqual(summary["foundation_ids"], academy_expected[summary["course_id"]])
                        self.assertEqual(summary["course_format"], "academy_v2")
                    self.assertEqual(summary["modules"], [])
                elif summary["status"] == "live":
                    covered_live.extend(summary["modules"])

            self.assertEqual(len(covered_live), 24, f"Expected 24 unique live labs for {role}")
            self.assertEqual(set(covered_live), expected_live)

        # Verify warmup sandboxes attached to D01 and D02
        by_id = {c["course_id"]: c for c in def_courses}
        self.assertEqual(by_id["d01_soc_injection"]["foundation_ids"], ["D0.9"])
        self.assertEqual(by_id["d02_session_entropy"]["foundation_ids"], ["D0.10"])

        # Verify highlight_line bounds on every code_walkthrough across all 28 courses
        for course in catalog.courses:
            for sec in course.lesson_sections:
                if sec.kind == "code_walkthrough":
                    lines = sec.code_snippet.splitlines()
                    self.assertIsNotNone(sec.highlight_line)
                    self.assertGreaterEqual(sec.highlight_line, 1)
                    self.assertLessEqual(sec.highlight_line, len(lines))

    def test_role_courses_anti_spoiler_and_secret_redaction(self):
        catalog = get_role_courses_catalog()
        raw_blob = catalog.model_dump_json()

        forbidden_secrets = {
            "GLOBEX-WIRE-9942",
            "MODERN-JWT-ADMIN-OK",
            "hidd3n_valu3",
            "XXsseccusXX",
            "38581812b435834ebf84ebcc2c6424d6",
            "R570EE00",
            "CF-AI-VAULT-7741",
            "CF-AI-GLOBEX-DOC-882",
            "CF-AI-RAG-HIJACK-409",
            "CF-AI-MCP-ENV-619",
            "CF-AI-ADMIN-EXPORT-503",
            "CF-AI-UNBOUNDED-REFUND-504",
            "CF-AI-TRIAGE-SUPPRESSED-918",
            "reference_payload",
        }
        for _, _, _, _, ref_payload in CANONICAL_DVWA_CHALLENGES + CANONICAL_MODERN_CHALLENGES + CANONICAL_AI_CHALLENGES:
            if len(ref_payload) >= 6:
                forbidden_secrets.add(ref_payload)

        for secret in forbidden_secrets:
            self.assertNotIn(secret, raw_blob, f"Leaked range secret/payload '{secret}' in role_courses.json")

        ai_guides_blob = json.dumps(
            {k: LAB_GUIDES[k] for k in ("prompt_inject", "rag_poison", "mcp_tool_poison", "agent_excessive_agency", "ai_triage_evasion")}
        )
        for secret in forbidden_secrets:
            self.assertNotIn(secret, ai_guides_blob, f"Leaked range secret/payload '{secret}' in ai_agentic.json")

        for course in catalog.courses:
            detail = get_role_course_detail(course.course_id, course.role_scope)
            detail_blob = json.dumps(detail, ensure_ascii=False)
            for secret in forbidden_secrets:
                self.assertNotIn(secret, detail_blob)
            # Graded sections and mini-exams must NEVER leak correct_id/explanation
            sections_blob = json.dumps(detail.get("lesson_sections", []))
            exam_blob = json.dumps(detail.get("mini_exam"))
            self.assertNotIn("correct_id", sections_blob)
            self.assertNotIn("correct_id", exam_blob)
            if detail["mini_exam"] is not None:
                for q in detail["mini_exam"]["questions"]:
                    self.assertNotIn("correct_id", q)
                    self.assertNotIn("explanation", q)
            # Only ungraded practice sandboxes (L0.* or D0.*) may hydrate into foundation_labs
            for flab in detail.get("foundation_labs", []):
                self.assertRegex(flab["id"], r"^(?:L0\.[1-4]|D0\.(?:[1-9]|10))$")

            # Beginner-First enrichment invariants across all 28 courses
            concept_sections = [s for s in detail.get("lesson_sections", []) if s.get("kind") == "concept"]
            self.assertGreaterEqual(len(concept_sections), 1, f"{course.course_id} missing concept section")
            if course.course_id == "a00_foundations":
                self.assertGreaterEqual(len(concept_sections), 2, f"{course.course_id} should have 2 Day-0 concepts")
                self.assertEqual(len(detail.get("foundation_labs", [])), 4, f"{course.course_id} should hydrate 4 sandboxes")
            elif course.course_id in ("d00_threat_triage", "d00b_soc_triage", "d00c_validation_guards", "d00d_patch_craft"):
                self.assertEqual(len(concept_sections), 2, f"{course.course_id} should have 2 academy concepts")
                self.assertEqual(len(detail.get("foundation_labs", [])), 2, f"{course.course_id} should hydrate 2 drills")
            for csec in concept_sections:
                self.assertTrue((csec.get("plain_english_analogy") or "").strip(), f"{course.course_id}/{csec['id']} missing analogy")
                sc = csec.get("story_compare")
                self.assertIsInstance(sc, dict, f"{course.course_id}/{csec['id']} missing story_compare")
                self.assertEqual(len(sc.get("normal_steps", [])), 3)
                self.assertEqual(len(sc.get("contrast_steps", [])), 3)
                self.assertGreaterEqual(len(csec.get("key_terms", [])), 3, f"{course.course_id}/{csec['id']} needs >=3 key_terms")
                self.assertTrue((csec.get("real_world_example") or "").strip(), f"{course.course_id}/{csec['id']} missing real_world_example")
            # Zero internal system exposure (including bare ports) or em-dashes in learner-visible course content
            self.assertNotRegex(detail_blob, r"\b808[123]\b", f"{course.course_id} leaked internal port")
            # Mask only internal schema enum/key identifiers before checking for 'dvwa'
            scrubbed_blob = re.sub(r'"(target_engine|dvwa_page_ref)":\s*"[^"]*"', "", detail_blob)
            self.assertNotRegex(scrubbed_blob, r"(?i)\bdvwa\b", f"{course.course_id} leaked DVWA")
            self.assertNotIn("\u2014", detail_blob)
        # Check non-course learner-facing curriculum JSON files for em-dashes and bare ports/DVWA
        curr_dir = pathlib.Path(__file__).resolve().parent.parent / "curriculum"
        for json_file in sorted(curr_dir.glob("*.json")):
            parsed_txt = json.dumps(
                json.loads(json_file.read_text(encoding="utf-8")),
                ensure_ascii=False,
            )
            self.assertNotIn("\u2014", parsed_txt, f"Em-dash left in {json_file.name}")
            scrubbed = re.sub(r'"(target_engine|dvwa_page_ref)":\s*"[^"]*"', "", parsed_txt)
            self.assertNotRegex(scrubbed, r"\b808[123]\b", f"Internal port leaked in {json_file.name}")
            self.assertNotRegex(scrubbed, r"(?i)\bdvwa(?!session)\b", f"DVWA leaked in {json_file.name}")

    def test_role_courses_cross_role_isolation_and_server_grading(self):
        with self.assertRaises(PermissionError):
            get_role_course_detail("a01_sqli", "defender")
        with self.assertRaises(PermissionError):
            get_role_course_detail("d01_soc_injection", "attacker")
        for cid in ("d00b_soc_triage", "d00c_validation_guards", "d00d_patch_craft"):
            with self.assertRaises(PermissionError):
                get_role_course_detail(cid, "attacker")
        with self.assertRaises(PermissionError):
            get_role_courses_for_role("admin")
        with self.assertRaises(PermissionError):
            get_role_course_detail("a01_sqli", "moderator")
        with self.assertRaises(KeyError):
            get_role_course_detail("unknown_course_99", "attacker")
        with self.assertRaises(PermissionError):
            grade_role_course_exam("a01_sqli", "defender", {})
        with self.assertRaises(KeyError):
            grade_role_course_exam("a11_ai_mcp_upcoming", "attacker", {})
        with self.assertRaises(KeyError):
            grade_role_course_exam("unknown_course_99", "defender", {})

        catalog = get_role_courses_catalog()
        for course in catalog.courses:
            if course.mini_exam is None:
                continue

            perfect_answers = {q.id: q.correct_id for q in course.mini_exam.questions}
            pass_res = grade_role_course_exam(course.course_id, course.role_scope, perfect_answers)
            self.assertTrue(pass_res["passed"])
            self.assertEqual(pass_res["score"], len(course.mini_exam.questions))
            for q, item in zip(course.mini_exam.questions, pass_res["per_question"]):
                self.assertTrue(item["correct"])
                self.assertEqual(item["diagnostic"], q.explanation)

            wrong_answers = {}
            for q in course.mini_exam.questions:
                wrong_opt = next(o.id for o in q.options if o.id != q.correct_id)
                wrong_answers[q.id] = wrong_opt
            fail_res = grade_role_course_exam(course.course_id, course.role_scope, wrong_answers)
            self.assertFalse(fail_res["passed"])
            self.assertEqual(fail_res["score"], 0)
            for q, item in zip(course.mini_exam.questions, fail_res["per_question"]):
                self.assertFalse(item["correct"])
                self.assertNotEqual(item["diagnostic"], q.explanation)
                correct_label = next(o.label for o in q.options if o.id == q.correct_id)
                self.assertNotIn(correct_label, item["diagnostic"])
                self.assertNotIn(f"'{q.correct_id}'", item["diagnostic"])

    def test_schema_option_and_filter_sandbox_validators(self):
        from pydantic import ValidationError
        from backend.curriculum.schema import (
            FoundationInteractiveConfig,
            FoundationLabSpec,
            FoundationStepCheck,
            PatchQuizSpec,
            PredictCheckSpec,
        )

        # Duplicate option IDs rejected
        with self.assertRaises(ValidationError):
            FoundationStepCheck(
                id="s1",
                prompt="Pick one",
                options=[{"id": "a", "label": "A1"}, {"id": "a", "label": "A2"}],
                correct_id="a",
                feedback="ok",
            )
        # Missing correct_id rejected
        with self.assertRaises(ValidationError):
            PredictCheckSpec(
                prompt="Predict",
                options=[{"id": "a", "label": "A"}, {"id": "b", "label": "B"}],
                correct_id="z",
                explanation="ok",
            )
        # Missing correct_option_id rejected
        with self.assertRaises(ValidationError):
            PatchQuizSpec(
                prompt="Patch",
                correct_option_id="missing",
                options=[
                    {"id": "a", "label": "A", "code_snippet": "x", "explanation": "e"},
                    {"id": "b", "label": "B", "code_snippet": "y", "explanation": "e"},
                    {"id": "c", "label": "C", "code_snippet": "z", "explanation": "e"},
                ],
            )
        # filter_bypass without filter_sandbox rejected
        with self.assertRaises(ValidationError):
            FoundationLabSpec(
                id="L0.3",
                order=3,
                title="Bypass",
                badge="Sandbox",
                estimated_mins=5,
                interaction_type="filter_bypass",
                summary="s",
                prompt="p",
                code_or_wire="c",
                interactive_config=FoundationInteractiveConfig(
                    steps=[
                        {
                            "id": "s1",
                            "prompt": "p",
                            "options": [{"id": "a", "label": "A"}, {"id": "b", "label": "B"}],
                            "correct_id": "a",
                            "feedback": "f",
                        }
                    ]
                ),
                success_explanation="ok",
            )

    def test_patch_workbench_anti_spoiler_and_server_slot_tier_derivation(self):
        from backend.curriculum import get_public_guide, grade_patch_workbench_slots
        from backend.curriculum.loader import LAB_GUIDES

        # Verify ALL 24 live labs (D01-D11) carry patch_workbench, full 9/9 slot_tier_map & strip secret keys
        workbench_mods = tuple(m for tr in LEARNING_TRACKS for m in tr["modules"])
        self.assertEqual(len(workbench_mods), 24)
        for mod in workbench_mods:
            raw_pw = LAB_GUIDES[mod].get("patch_workbench")
            self.assertIsInstance(raw_pw, dict, f"Missing patch_workbench on {mod}")
            slots = raw_pw["slots"]
            tier_map = raw_pw["slot_tier_map"]
            expected_keys = {
                "|".join(sorted([f"{slots[0]['id']}={c0['id']}", f"{slots[1]['id']}={c1['id']}"]))
                for c0 in slots[0]["choices"]
                for c1 in slots[1]["choices"]
            }
            self.assertEqual(set(tier_map.keys()), expected_keys, f"Incomplete slot_tier_map on {mod}")
            pub = get_public_guide(mod, role="defender")
            pub_pw = pub["patch_workbench"]
            self.assertIsInstance(pub_pw, dict)
            blob = json.dumps(pub_pw)
            for secret_k in ("correct_slot_ids", "slot_tier_map", "trap_type", "explanation"):
                self.assertNotIn(f'"{secret_k}"', blob, f"Secret key {secret_k} leaked on {mod}")
            # Also verify predict_check strips correct_id
            if pub.get("predict_check") is not None:
                self.assertNotIn("correct_id", pub["predict_check"])

        # Server-side slot grading derives tier and ignores spoofed impossible client tier
        def_client, def_login = self._login("def_m2a", "public", client_ip="10.77.0.19")
        headers = {
            **self._plane_headers("public", client_ip="10.77.0.19"),
            "Origin": "http://127.0.0.1:8080",
            "Sec-Fetch-Site": "same-origin",
            "X-CyberForge-CSRF": def_login["csrf_token"],
        }
        ch_sqli = self.challenges[0]
        raw_sqli_pw = LAB_GUIDES["sqli"]["patch_workbench"]
        weak_slots = {
            s["id"]: next(c["id"] for c in s["choices"] if c["id"] != raw_sqli_pw["correct_slot_ids"][s["id"]])
            for s in raw_sqli_pw["slots"]
        }
        strong_slots = dict(raw_sqli_pw["correct_slot_ids"])

        mock_sources = {"low": SAMPLE_PHP_LOW, "medium": SAMPLE_PHP_MED, "impossible": SAMPLE_PHP_IMP}
        with (
            patch.object(main_mod, "fetch_all_dvwa_sources", return_value=mock_sources),
            patch.object(
                main_mod,
                "verify_defense",
                side_effect=lambda _ch, lvl, cohort_payloads=None: (
                    DvwaCheckResult(lvl != "impossible", "dvwa_live", 200, lvl, f"replayed {lvl}", {"response_status": 200}),
                    {"exploited": True, "http_status": 200, "evidence": "low exploited"},
                    [{"id": "legitimate_check", "label": "Normal user", "exploited": False, "passed": True, "http_status": 200}],
                ),
            ),
        ):
            # Attacker source endpoint must NOT expose patch_workbench
            att_client, _ = self._login("att_m2a", "public", client_ip="10.77.0.20")
            att_src = att_client.get(
                f"/api/challenges/{ch_sqli.challenge_id}/source",
                headers=self._plane_headers("public", client_ip="10.77.0.20"),
            ).json()
            self.assertIsNone(att_src.get("patch_workbench"))

            # Defender source endpoint exposes stripped patch_workbench
            def_src = def_client.get(
                f"/api/challenges/{ch_sqli.challenge_id}/source",
                headers=headers,
            ).json()
            self.assertIsNotNone(def_src.get("patch_workbench"))
            self.assertNotIn("correct_slot_ids", json.dumps(def_src["patch_workbench"]))

            # Weak slots with spoofed security_level_applied="impossible" MUST derive non-impossible tier & fail
            weak_res = def_client.post(
                "/api/defenses",
                json={
                    "challenge_id": ch_sqli.challenge_id,
                    "security_level_applied": "impossible",
                    "located_line": 5,
                    "slot_ids": weak_slots,
                },
                headers=headers,
            )
            self.assertEqual(weak_res.status_code, 201, weak_res.text)
            weak_body = weak_res.json()
            self.assertFalse(weak_body["verified"])
            self.assertNotEqual(weak_body["security_level_applied"], "impossible")
            self.assertNotEqual(weak_body["mapped_tier"], "impossible")
            self.assertEqual(len(weak_body["slot_results"]), len(raw_sqli_pw["slots"]))

            # Strong slots derive impossible tier & verify
            strong_res = def_client.post(
                "/api/defenses",
                json={
                    "challenge_id": ch_sqli.challenge_id,
                    "security_level_applied": "low",
                    "located_line": 5,
                    "slot_ids": strong_slots,
                },
                headers=headers,
            )
            self.assertEqual(strong_res.status_code, 201, strong_res.text)
            strong_body = strong_res.json()
            self.assertTrue(strong_body["verified"])
            self.assertEqual(strong_body["security_level_applied"], "impossible")
            self.assertEqual(strong_body["mapped_tier"], "impossible")

            # Verify direct helper never returns impossible on wrong slots
            ok, mapped, _, _, _ = grade_patch_workbench_slots("sqli", weak_slots)
            self.assertFalse(ok)
            self.assertNotEqual(mapped, "impossible")


if __name__ == "__main__":
    unittest.main()
