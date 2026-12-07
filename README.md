# CyberForge // White-Box AppSec Range & Console

> **Semester 5 PROJECT-I (Diploma Submission - LJ Polytechnic)**  
> **Team:** Jeet (System & DFD/ER), Pooja (Frontend & UI), Dev (Backend & DB)

CyberForge is a dual-origin cybersecurity training and attack-defense verification platform built with React 19, Vite, Tailwind CSS, FastAPI, PostgreSQL 16, and a containerized Damn Vulnerable Web Application (DVWA) bridge inside Docker.

---

## Architecture & Dual-Origin Gateway

- **Public Learner Origin (`http://localhost:8080` -> `dist/public/`)**: Serves Attacker & Defender tracks, 3D Mission Hub, Lab Studio, HTTP Workbench, Blind Sink Locate, Mystery CWE Labs, 60s Active Recall Drills, and Profile/Settings. Edge Nginx blocks all `/api/admin*`, `/api/moderators*`, `/api/attackers*`, `/api/defenders*`, `/api/activity*`, and `/api/reports*` routes (`404`), and builds zero Admin/Moderator bundle symbols into `dist/public/`.
- **Operations Console Origin (`http://localhost:8443` -> `dist/ops/`)**: Serves the isolated Moderator and Admin operations consoles, Cohort Readiness & Medium-Blacklist Trap telemetry, challenge authoring, user governance, and DDE-safe CSV exports behind FastAPI's centralized RBAC/ABAC/ReBAC policy engine (`backend/policy.py`).
- **Range & Data Planes**: FastAPI control plane (`backend/` on `:8000`), PostgreSQL 16 (`cyberforge` on `app_internal`), and isolated DVWA + MariaDB 10.4 (`127.0.0.1:8081` on `range_isolated`).

---

## Core System Actors

1. **Admin**: Platform owner & system governance on `:8443`. Manages Moderator accounts (`moderator` table), audit feeds, and platform telemetry.
2. **Moderator**: Range instructor on `:8443`. Authors/maintains DVWA challenges, tracks Cohort Readiness & Medium-Blacklist Failures across cohorts, manages Attacker and Defender accounts, and exports activity logs.
3. **Attacker**: Red Team learner on `:8080`. Starts with `Module 00` Dojo, locates tainted PHP sinks blindly (`low.php` -> `medium.php`/`high.php` diffs), probes responses via the **HTTP Workbench** (methods, headers, cookies, multipart uploads) with a Socratic Diagnostic Tutor, classifies targets in **Mystery Mode**, and escalates exploits against live DVWA.
4. **Defender**: Blue Team learner on `:8080`. Completes strict **3-Gate Remediation** — `(1)` Blind PHP Sink Locate, `(2)` Mandatory Root-Cause Patch Audit Quiz (exposing AI-Copilot blacklist traps without spoiler leaks), and `(3)` Multi-Tier + Live Cohort Exploit Replay (`low_baseline`, `medium_bypass`, `high_evasion`, `cohort_live`).

---

## Database Schema (Strictly 8 Tables — `backend/models.py`)

- `admin` (`admin_id`, `username`, `email`, `password`, `created_at`)
- `moderator` (`moderator_id`, `admin_id`, `username`, `email`, `password`, `created_at`)
- `attacker` (`attacker_id`, `moderator_id`, `username`, `email`, `password`, `created_at`)
- `defender` (`defender_id`, `moderator_id`, `username`, `email`, `password`, `created_at`)
- `challenges` (`challenge_id`, `moderator_id`, `title`, `vulnerability_type`, `difficulty`, `dvwa_page_ref`, `reference_payload`)
- `attempts` (`attempt_id`, `attacker_id`, `challenge_id`, `payload_used`, `status`, `timestamp`, `score_earned`)
- `defenses` (`defense_id`, `defender_id`, `challenge_id`, `security_level_applied`, `verified`, `timestamp`, `score_earned`)
- `alerts` (`alert_id`, `challenge_id`, `alert_type`, `message`, `timestamp`)

---

## Development, Testing & Production Build

```bash
# 1. Start Docker stack (PostgreSQL, DVWA, MariaDB, Nginx edge gateway)
docker compose up -d

# 2. Run backend security & pedagogy unit suites
.\.venv\Scripts\python.exe -m unittest -v backend/tests/test_policy_gateway.py backend/tests/test_pedagogy_engine.py

# 3. Lint frontend source & build dual bundles (dist/public + dist/ops)
npm run lint
npm run build
```
