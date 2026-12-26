import inspect
import pathlib
import re
import unittest

import backend.main as main_mod
from backend.database import Base
from backend.policy import Action, OPS_ONLY_ACTIONS

from backend.tests.helpers import (
    bind_test_session,
    clear_security_state,
    create_test_engine,
    origin_for_plane,
    plane_headers,
    restore_test_session,
)

REPO_ROOT = pathlib.Path(__file__).resolve().parents[2]

EXPECTED_FROZEN_COLUMNS = {
    "admin": frozenset({"admin_id", "username", "email", "password", "created_at"}),
    "moderator": frozenset({"moderator_id", "admin_id", "username", "email", "password", "created_at"}),
    "attacker": frozenset({
        "attacker_id",
        "moderator_id",
        "username",
        "email",
        "password",
        "age",
        "accepted_terms_version",
        "accepted_terms_at",
        "created_at",
    }),
    "defender": frozenset({
        "defender_id",
        "moderator_id",
        "username",
        "email",
        "password",
        "age",
        "accepted_terms_version",
        "accepted_terms_at",
        "created_at",
    }),
    "challenges": frozenset({
        "challenge_id",
        "moderator_id",
        "title",
        "vulnerability_type",
        "difficulty",
        "dvwa_page_ref",
        "reference_payload",
    }),
    "attempts": frozenset({
        "attempt_id",
        "attacker_id",
        "challenge_id",
        "payload_used",
        "target_security_level",
        "status",
        "timestamp",
        "score_earned",
    }),
    "defenses": frozenset({
        "defense_id",
        "defender_id",
        "challenge_id",
        "security_level_applied",
        "verified",
        "timestamp",
        "score_earned",
    }),
    "alerts": frozenset({"alert_id", "challenge_id", "alert_type", "message", "timestamp"}),
}

EXPECTED_FROZEN_TABLES = frozenset(EXPECTED_FROZEN_COLUMNS.keys())

PUBLIC_AUTH_ALLOWLIST = frozenset(
    {
        ("POST", "/api/auth/login"),
        ("POST", "/api/auth/register"),
        ("POST", "/api/auth/refresh"),
        ("POST", "/api/auth/logout"),
    }
)

OPS_ROUTE_SPECS = [
    ("GET", "/api/admin/stats", None),
    ("GET", "/api/moderators", None),
    ("GET", "/api/moderators/1/dossier", None),
    ("POST", "/api/moderators", {"username": "probe_mod", "email": "probe_m@example.com", "password": "CyberForge#Probe99!"}),
    ("PUT", "/api/moderators/1", {"username": "probe_mod"}),
    ("DELETE", "/api/moderators/1", None),
    ("GET", "/api/attackers", None),
    ("POST", "/api/attackers", {"username": "probe_att", "email": "probe_a@example.com", "password": "CyberForge#Probe99!"}),
    ("PUT", "/api/attackers/1", {"username": "probe_att"}),
    ("DELETE", "/api/attackers/1", None),
    ("GET", "/api/defenders", None),
    ("POST", "/api/defenders", {"username": "probe_def", "email": "probe_d@example.com", "password": "CyberForge#Probe99!"}),
    ("PUT", "/api/defenders/1", {"username": "probe_def"}),
    ("DELETE", "/api/defenders/1", None),
    ("GET", "/api/activity", None),
    ("GET", "/api/reports/export", None),
    ("GET", "/api/moderator/cohort-readiness", None),
    (
        "POST",
        "/api/challenges",
        {
            "title": "Probe Challenge",
            "vulnerability_type": "SQLi",
            "difficulty": "Easy",
            "dvwa_page_ref": "vulnerabilities/sqli/",
            "reference_payload": "' OR '1'='1",
        },
    ),
    ("PUT", "/api/challenges/1", {"title": "Probe Challenge"}),
    ("DELETE", "/api/challenges/1", None),
]

EXPECTED_EDGE_OPS_PREFIXES = (
    "/api/admin/stats",
    "/api/moderators",
    "/api/moderator/cohort-readiness",
    "/api/attackers",
    "/api/defenders",
    "/api/activity",
    "/api/reports/export",
)


class RouteAuthAuditTestCase(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.engine = create_test_engine()
        cls.TestingSessionLocal, cls._orig_session_local = bind_test_session(cls.engine)

    @classmethod
    def tearDownClass(cls):
        restore_test_session(cls._orig_session_local)
        cls.engine.dispose()

    def setUp(self):
        clear_security_state()

    def test_frozen_8_table_schema_contract(self):
        self.assertEqual(set(Base.metadata.tables.keys()), EXPECTED_FROZEN_TABLES)
        for table_name, expected_cols in EXPECTED_FROZEN_COLUMNS.items():
            actual_cols = frozenset(Base.metadata.tables[table_name].columns.keys())
            self.assertEqual(
                actual_cols,
                expected_cols,
                f"Frozen schema drift detected in table '{table_name}'",
            )

    def test_every_api_route_has_auth_and_policy_guard(self):
        missing_auth = []
        missing_policy = []

        for route in main_mod.app.routes:
            path = getattr(route, "path", "")
            methods = set(getattr(route, "methods", set()) or set())
            if not path.startswith("/api/") or not methods:
                continue

            deps = [
                getattr(d.call, "__name__", "")
                for d in getattr(getattr(route, "dependant", None), "dependencies", [])
                if getattr(d, "call", None) is not None
            ]
            source = inspect.getsource(route.endpoint)

            for method in sorted(methods):
                if (method, path) in PUBLIC_AUTH_ALLOWLIST:
                    continue
                if "get_current_user" not in deps and "get_current_user_silent_missing" not in deps:
                    missing_auth.append(f"{method} {path} ({route.endpoint.__name__})")
                if path != "/api/auth/me" and "authorize(" not in source:
                    missing_policy.append(f"{method} {path} ({route.endpoint.__name__})")

        self.assertEqual(missing_auth, [], f"API routes missing get_current_user dependency: {missing_auth}")
        self.assertEqual(missing_policy, [], f"API routes missing policy.authorize() call: {missing_policy}")

    def test_role_course_routes_are_registered_and_guarded(self):
        expected = {
            ("GET", "/api/curriculum/courses"),
            ("GET", "/api/curriculum/courses/{course_id}"),
            ("POST", "/api/curriculum/courses/{course_id}/exam"),
        }
        found = set()
        for route in main_mod.app.routes:
            path = getattr(route, "path", "")
            for method in getattr(route, "methods", set()) or set():
                if (method, path) in expected:
                    found.add((method, path))
                    deps = [getattr(d.call, "__name__", "") for d in route.dependant.dependencies]
                    self.assertIn("get_current_user", deps)
                    source = inspect.getsource(route.endpoint)
                    self.assertIn("authorize(current_user, Action.TRACKS_READ, request)", source)
        self.assertEqual(found, expected)

    def test_edge_gateways_block_all_ops_api_prefixes_consistently(self):
        nginx_conf = (REPO_ROOT / "infra" / "nginx" / "gateway.conf.template").read_text(encoding="utf-8")
        vite_conf = (REPO_ROOT / "vite.config.js").read_text(encoding="utf-8")

        nginx_match = re.search(r"location\s+~\*\s+(\^/api/\([^\)]+\)\(/\|\$\))", nginx_conf)
        vite_match = re.search(r"const\s+blockedOpsApiRe\s*=\s*/(.+?)/i;", vite_conf)

        self.assertIsNotNone(nginx_match, "Could not locate Nginx public Ops-block regex")
        self.assertIsNotNone(vite_match, "Could not locate Vite public Ops-block regex")

        nginx_pattern = nginx_match.group(1)
        vite_pattern = vite_match.group(1).replace("\\/", "/")
        self.assertEqual(nginx_pattern, vite_pattern, "Nginx and Vite Ops-block regexes drifted")

        edge_re = re.compile(nginx_pattern, re.IGNORECASE)
        for sample_path in EXPECTED_EDGE_OPS_PREFIXES:
            self.assertRegex(sample_path, edge_re, f"Edge block regex missed Ops prefix: {sample_path}")

    def test_ops_policy_and_routes_fail_closed_on_public_plane(self):
        self.assertIn(Action.CHALLENGE_WRITE, OPS_ONLY_ACTIONS)
        self.assertIn(Action.ADMIN_STATS_READ, OPS_ONLY_ACTIONS)

        from fastapi.testclient import TestClient
        import datetime
        from backend.auth import hash_password
        from backend.models import Attacker

        with self.TestingSessionLocal() as db:
            att = Attacker(
                moderator_id=None,
                username="gate1_attacker",
                email="gate1_att@cyberforge.local",
                password=hash_password("CyberForge#2026!"),
                created_at=datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None),
            )
            db.add(att)
            db.commit()

        pub_client = TestClient(main_mod.app)
        login_res = pub_client.post(
            "/api/auth/login",
            json={"username_or_email": "gate1_attacker", "password": "CyberForge#2026!"},
            headers={
                **plane_headers("public"),
                "Origin": origin_for_plane("public"),
                "Sec-Fetch-Site": "same-origin",
            },
        )
        self.assertEqual(login_res.status_code, 200)
        csrf = login_res.json()["csrf_token"]

        for method, path, payload in OPS_ROUTE_SPECS:
            headers = {
                **plane_headers("public"),
                "Origin": origin_for_plane("public"),
                "Sec-Fetch-Site": "same-origin",
                "X-CyberForge-CSRF": csrf,
                "X-Real-IP": "10.99.0.1",
            }
            clear_security_state()
            resp = pub_client.request(method, path, json=payload, headers=headers)
            self.assertEqual(
                resp.status_code,
                403,
                f"Expected 403 for attacker on public plane calling {method} {path}, got {resp.status_code}",
            )
