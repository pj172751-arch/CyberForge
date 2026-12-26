# CyberForge — Chapter 4 Data Dictionary Changes & Ready-to-Paste Draft

> **Source Comparison:** Sem-5 Project Report PDF Chapter 4 (`4.1 Database Dictionary`, report pp. 19–24 / PDF pp. 27–32) vs. live **permanently re-frozen 8-table PostgreSQL schema v2** ([backend/models.py](backend/models.py)).
>
> **Table count:** Unchanged (**strictly 8 tables**, identical table names).

---

## Part 1 — Summary of All Changes vs. Chapter 4 PDF (Report pp. 19–24)

All changes fall into **3 categories**: new columns added, expanded column sizes/types for real-world PostgreSQL + `bcrypt` + JSON/GraphQL/MCP payloads, and new constraints/indexes.

### 1.1 New Columns Added (8 Total Across 4 Tables)

| Table | Column Added | Type & Constraints | Why It Was Added |
| :--- | :--- | :--- | :--- |
| **`moderator`** *(Table 2, p. 20)* | `admin_id` | `INTEGER`, `NULL`, Foreign Key -> `admin(admin_id)`, Indexed | Present as a relationship in your Ch-3 ER Diagram (p. 18), but missing from Table 2 in Ch-4. Tracks which Admin created/manages the Moderator. |
| **`attacker`** *(Table 3, p. 20)* | `age` | `INTEGER`, `NULL`, `CHECK (age IS NULL OR (age >= 13 AND age <= 120))` | Collected at signup (`13+` requirement); private to learner `/profile`, aggregated into anonymous age brackets for Admin stats only. |
| **`attacker`** | `accepted_terms_version` | `VARCHAR(40)`, `NULL` | Records which legal policy version (e.g., `2026-12-demo-v2`) the learner accepted at signup. |
| **`attacker`** | `accepted_terms_at` | `TIMESTAMP`, `NULL` | Records the UTC timestamp when the learner agreed to Terms / Privacy / Acceptable Use. |
| **`defender`** *(Table 4, p. 21)* | `age` | `INTEGER`, `NULL`, `CHECK (age IS NULL OR (age >= 13 AND age <= 120))` | Same as `attacker.age`. |
| **`defender`** | `accepted_terms_version` | `VARCHAR(40)`, `NULL` | Same as `attacker.accepted_terms_version`. |
| **`defender`** | `accepted_terms_at` | `TIMESTAMP`, `NULL` | Same as `attacker.accepted_terms_at`. |
| **`attempts`** *(Table 6, p. 23)* | `target_security_level` | `VARCHAR(20)`, `NOT NULL`, Default `'low'` | Stores which security tier (`low`, `medium`, `high`, `impossible`) the attacker targeted on that attempt. |

*(No columns were added or removed in `admin`, `challenges`, `defenses`, or `alerts`.)*

---

### 1.2 Data Type, Size & Nullability Changes (All 8 Tables)

PostgreSQL uses standard `INTEGER` (auto-increment sequence, not `Int(3)`/`Int(5)`) and `TIMESTAMP` (for `Datetime`). Beyond that, specific field sizes, defaults, and nullability changed as follows:

- **`admin`, `moderator`, `attacker`, `defender`:**
  - `username`: `Varchar(20)` -> **`VARCHAR(50)`**, `NOT NULL`, `UNIQUE`
  - `email`: `Varchar(30)` -> **`VARCHAR(120)`**, `NOT NULL`, `UNIQUE`
  - `password`: `Varchar(20)` -> **`VARCHAR(255)`**, `NOT NULL` *(required to store 60-character `bcrypt` hashes instead of plaintext)*
  - `created_at`: `Datetime` -> **`TIMESTAMP`**, `NOT NULL`, app default UTC (`_utc_now_naive()`)
  - `moderator_id` (on `attacker` and `defender`): Foreign Key is explicitly **`NULL` allowed** (for self-registered learners not yet assigned to a moderator)
- **`challenges` (Table 5, p. 22):**
  - `moderator_id`: Foreign Key is **`NULL` allowed** (`NULL` = shared canonical lab visible across cohorts)
  - `title`: `Varchar(50)` -> **`VARCHAR(100)`**
  - `vulnerability_type`: `Varchar(30)` -> **`VARCHAR(50)`**
  - `difficulty`: `Varchar(10)` -> **`VARCHAR(20)`**, Default `'Medium'`
  - `dvwa_page_ref`: `Varchar(50)` -> **`VARCHAR(100)`** *(now stores paths across all 3 engines: `vulnerabilities/...`, `modern/...`, and `ai/...`)*
  - `reference_payload`: `Varchar(100)` -> **`TEXT`** *(needed for JSON, GraphQL, and MCP tool payloads)*
- **`attempts` (Table 6, p. 23):**
  - `status`: `Varchar(10)` -> **`VARCHAR(20)`** *(stores `'success'`, `'failed'`, `'blocked'`)*
  - `score_earned`: `Int(5)` -> **`INTEGER`**, Default `0`
- **`defenses` (Table 7, p. 23):**
  - `security_level_applied`: `Varchar(15)` -> **`VARCHAR(20)`** *(stores `'low'`, `'medium'`, `'high'`, `'impossible'`)*
  - `verified`: Default `False`
  - `score_earned`: `Int(5)` -> **`INTEGER`**, Default `0`
- **`alerts` (Table 8, p. 24):**
  - `challenge_id`: Foreign Key is **`NULL` allowed** *(for platform-wide `GOVERNANCE_AUDIT` and `RECON_BLOCKED` alerts not tied to a single lab)*
  - `alert_type`: `Varchar(20)` -> **`VARCHAR(50)`**
  - `message`: `Varchar(200)` -> **`TEXT`**

---

### 1.3 New Constraints & Performance Indexes Added

- **Check Constraints (2 total):**
  - `ck_attacker_age_range` on `attacker`: `age IS NULL OR (age >= 13 AND age <= 120)`
  - `ck_defender_age_range` on `defender`: `age IS NULL OR (age >= 13 AND age <= 120)`
- **Non-Unique Performance Indexes Added (13 total):**
  - All Foreign Keys: `moderator(admin_id)`, `attacker(moderator_id)`, `defender(moderator_id)`, `challenges(moderator_id)`, `attempts(attacker_id)`, `attempts(challenge_id)`, `defenses(defender_id)`, `defenses(challenge_id)`, `alerts(challenge_id)`
  - High-frequency query/filter columns: `attempts(timestamp)`, `defenses(timestamp)`, `alerts(alert_type)`, `alerts(timestamp)`

---

### 1.4 Bonus Typos & ER Alignment Items Spotted in Existing Report PDF

1. **Table 1 (`admin`, p. 19):** `SR.NO` jumps from `3` to `5` (`4` is skipped). Fixed in Part 2 below.
2. **Table 7 (`defenses`, p. 23):** `defense_id` description says **"User's Leave id"** instead of *"Defense id"*. Fixed in Part 2 below.
3. **Table 8 (`alerts`, p. 24):** `message` description has a leftover phrase: **"What the attacker What's shown on the dashboard"**. Fixed in Part 2 below.
4. **Ch-3 ER Diagram (p. 18):** Add `age`, `accepted_terms_version`, and `accepted_terms_at` attribute ovals to `attacker` and `defender`, and `target_security_level` to `attempts`, so the ER diagram matches Chapter 4 1:1. *(Note: `admin_id` is already represented by the `admin — manage — moderator` relationship.)*

---

## Part 2 — Ready-to-Paste Updated Chapter 4 Draft

# CHAPTER-4
# SYSTEM MODELING

## 4.1 Database Dictionary

---

### 4.1.1 Table Name: `admin`
- **Primary Key:** `admin_id`
- **Foreign Key:** None
- **Indexes:** `ix_admin_admin_id` (`admin_id`), `ix_admin_username` (`username`, UNIQUE), `ix_admin_email` (`email`, UNIQUE)

**[Table 4: admin]**

| SR.NO | FIELD NAME | DATATYPE(SIZE) | CONSTRAINT | DESCRIPTION |
| :---: | :--- | :--- | :--- | :--- |
| 1 | `admin_id` | `INTEGER` | Primary Key, Auto-increment | Unique ID of the Admin account |
| 2 | `username` | `VARCHAR(50)` | Not Null, Unique Key | Login username for the Admin |
| 3 | `email` | `VARCHAR(120)` | Not Null, Unique Key | Unique email address of the Admin |
| 4 | `password` | `VARCHAR(255)` | Not Null | Bcrypt-hashed login password |
| 5 | `created_at` | `TIMESTAMP` | Not Null, Default UTC | Date and time when the account was created |

---

### 4.1.2 Table Name: `moderator`
- **Primary Key:** `moderator_id`
- **Foreign Key:** `admin_id` -> `admin(admin_id)`
- **Indexes:** `ix_moderator_moderator_id` (`moderator_id`), `ix_moderator_admin_id` (`admin_id`), `ix_moderator_username` (`username`, UNIQUE), `ix_moderator_email` (`email`, UNIQUE)

**[Table 5: moderator]**

| SR.NO | FIELD NAME | DATATYPE(SIZE) | CONSTRAINT | DESCRIPTION |
| :---: | :--- | :--- | :--- | :--- |
| 1 | `moderator_id` | `INTEGER` | Primary Key, Auto-increment | Unique ID of the Moderator account |
| 2 | `admin_id` | `INTEGER` | Foreign Key (`admin.admin_id`), Null, Indexed | Admin who created or manages this Moderator (null if unassigned) |
| 3 | `username` | `VARCHAR(50)` | Not Null, Unique Key | Login username for the Moderator |
| 4 | `email` | `VARCHAR(120)` | Not Null, Unique Key | Unique email address of the Moderator |
| 5 | `password` | `VARCHAR(255)` | Not Null | Bcrypt-hashed login password |
| 6 | `created_at` | `TIMESTAMP` | Not Null, Default UTC | Date and time when the account was created |

---

### 4.1.3 Table Name: `attacker`
- **Primary Key:** `attacker_id`
- **Foreign Key:** `moderator_id` -> `moderator(moderator_id)`
- **Check Constraint:** `ck_attacker_age_range`: `age IS NULL OR (age >= 13 AND age <= 120)`
- **Indexes:** `ix_attacker_attacker_id` (`attacker_id`), `ix_attacker_moderator_id` (`moderator_id`), `ix_attacker_username` (`username`, UNIQUE), `ix_attacker_email` (`email`, UNIQUE)

**[Table 6: attacker]**

| SR.NO | FIELD NAME | DATATYPE(SIZE) | CONSTRAINT | DESCRIPTION |
| :---: | :--- | :--- | :--- | :--- |
| 1 | `attacker_id` | `INTEGER` | Primary Key, Auto-increment | Unique ID of the Attacker account |
| 2 | `moderator_id` | `INTEGER` | Foreign Key (`moderator.moderator_id`), Null, Indexed | Moderator managing this Attacker (null for self-registered learners) |
| 3 | `username` | `VARCHAR(50)` | Not Null, Unique Key | Login username for the Attacker |
| 4 | `email` | `VARCHAR(120)` | Not Null, Unique Key | Unique email address of the Attacker |
| 5 | `password` | `VARCHAR(255)` | Not Null | Bcrypt-hashed login password |
| 6 | `age` | `INTEGER` | Null, Check (`13–120` or Null) | Learner age (`13+` required at signup; private to self, aggregated anonymously for Admin stats) |
| 7 | `accepted_terms_version` | `VARCHAR(40)` | Null | Policy version accepted at registration (e.g., `2026-12-demo-v2`) |
| 8 | `accepted_terms_at` | `TIMESTAMP` | Null | UTC timestamp when Terms, Privacy, and Acceptable Use policies were accepted |
| 9 | `created_at` | `TIMESTAMP` | Not Null, Default UTC | Date and time when the account was created |

---

### 4.1.4 Table Name: `defender`
- **Primary Key:** `defender_id`
- **Foreign Key:** `moderator_id` -> `moderator(moderator_id)`
- **Check Constraint:** `ck_defender_age_range`: `age IS NULL OR (age >= 13 AND age <= 120)`
- **Indexes:** `ix_defender_defender_id` (`defender_id`), `ix_defender_moderator_id` (`moderator_id`), `ix_defender_username` (`username`, UNIQUE), `ix_defender_email` (`email`, UNIQUE)

**[Table 7: defender]**

| SR.NO | FIELD NAME | DATATYPE(SIZE) | CONSTRAINT | DESCRIPTION |
| :---: | :--- | :--- | :--- | :--- |
| 1 | `defender_id` | `INTEGER` | Primary Key, Auto-increment | Unique ID of the Defender account |
| 2 | `moderator_id` | `INTEGER` | Foreign Key (`moderator.moderator_id`), Null, Indexed | Moderator managing this Defender (null for self-registered learners) |
| 3 | `username` | `VARCHAR(50)` | Not Null, Unique Key | Login username for the Defender |
| 4 | `email` | `VARCHAR(120)` | Not Null, Unique Key | Unique email address of the Defender |
| 5 | `password` | `VARCHAR(255)` | Not Null | Bcrypt-hashed login password |
| 6 | `age` | `INTEGER` | Null, Check (`13–120` or Null) | Learner age (`13+` required at signup; private to self, aggregated anonymously for Admin stats) |
| 7 | `accepted_terms_version` | `VARCHAR(40)` | Null | Policy version accepted at registration (e.g., `2026-12-demo-v2`) |
| 8 | `accepted_terms_at` | `TIMESTAMP` | Null | UTC timestamp when Terms, Privacy, and Acceptable Use policies were accepted |
| 9 | `created_at` | `TIMESTAMP` | Not Null, Default UTC | Date and time when the account was created |

---

### 4.1.5 Table Name: `challenges`
- **Primary Key:** `challenge_id`
- **Foreign Key:** `moderator_id` -> `moderator(moderator_id)`
- **Indexes:** `ix_challenges_challenge_id` (`challenge_id`), `ix_challenges_moderator_id` (`moderator_id`)

**[Table 8: challenges]**

| SR.NO | FIELD NAME | DATATYPE(SIZE) | CONSTRAINT | DESCRIPTION |
| :---: | :--- | :--- | :--- | :--- |
| 1 | `challenge_id` | `INTEGER` | Primary Key, Auto-increment | Unique ID of the lab challenge |
| 2 | `moderator_id` | `INTEGER` | Foreign Key (`moderator.moderator_id`), Null, Indexed | Moderator who authored this challenge (null for shared canonical labs) |
| 3 | `title` | `VARCHAR(100)` | Not Null | Display title of the challenge |
| 4 | `vulnerability_type` | `VARCHAR(50)` | Not Null | Vulnerability category (e.g., SQLi, XSS, JWT Auth Bypass, Prompt Injection) |
| 5 | `difficulty` | `VARCHAR(20)` | Not Null, Default `'Medium'` | Difficulty tier (`Easy`, `Medium`, or `Hard`) |
| 6 | `dvwa_page_ref` | `VARCHAR(100)` | Not Null | Relative target route across all 3 engines (`vulnerabilities/...`, `modern/...`, or `ai/...`) |
| 7 | `reference_payload` | `TEXT` | Not Null | Standard known exploit payload (supports form, JSON, GraphQL, and MCP payloads) used for verification |

---

### 4.1.6 Table Name: `attempts`
- **Primary Key:** `attempt_id`
- **Foreign Keys:** `attacker_id` -> `attacker(attacker_id)`, `challenge_id` -> `challenges(challenge_id)`
- **Indexes:** `ix_attempts_attempt_id` (`attempt_id`), `ix_attempts_attacker_id` (`attacker_id`), `ix_attempts_challenge_id` (`challenge_id`), `ix_attempts_timestamp` (`timestamp`)

**[Table 9: attempts]**

| SR.NO | FIELD NAME | DATATYPE(SIZE) | CONSTRAINT | DESCRIPTION |
| :---: | :--- | :--- | :--- | :--- |
| 1 | `attempt_id` | `INTEGER` | Primary Key, Auto-increment | Unique ID of the exploit attempt |
| 2 | `attacker_id` | `INTEGER` | Foreign Key (`attacker.attacker_id`), Not Null, Indexed | Attacker who submitted this attempt |
| 3 | `challenge_id` | `INTEGER` | Foreign Key (`challenges.challenge_id`), Not Null, Indexed | Challenge targeted by this attempt |
| 4 | `payload_used` | `TEXT` | Not Null | Payload submitted by the Attacker |
| 5 | `target_security_level` | `VARCHAR(20)` | Not Null, Default `'low'` | Target security tier attempted (`low`, `medium`, `high`, or `impossible`) |
| 6 | `status` | `VARCHAR(20)` | Not Null | Outcome of the attempt (`success`, `failed`, or `blocked`) |
| 7 | `timestamp` | `TIMESTAMP` | Not Null, Default UTC, Indexed | UTC date and time when the attempt occurred |
| 8 | `score_earned` | `INTEGER` | Not Null, Default `0` | Points awarded for this attempt (`0` on failure or repeat solve) |

---

### 4.1.7 Table Name: `defenses`
- **Primary Key:** `defense_id`
- **Foreign Keys:** `defender_id` -> `defender(defender_id)`, `challenge_id` -> `challenges(challenge_id)`
- **Indexes:** `ix_defenses_defense_id` (`defense_id`), `ix_defenses_defender_id` (`defender_id`), `ix_defenses_challenge_id` (`challenge_id`), `ix_defenses_timestamp` (`timestamp`)

**[Table 10: defenses]**

| SR.NO | FIELD NAME | DATATYPE(SIZE) | CONSTRAINT | DESCRIPTION |
| :---: | :--- | :--- | :--- | :--- |
| 1 | `defense_id` | `INTEGER` | Primary Key, Auto-increment | Unique ID of the defense submission |
| 2 | `defender_id` | `INTEGER` | Foreign Key (`defender.defender_id`), Not Null, Indexed | Defender who applied this defense |
| 3 | `challenge_id` | `INTEGER` | Foreign Key (`challenges.challenge_id`), Not Null, Indexed | Challenge hardened by this defense |
| 4 | `security_level_applied` | `VARCHAR(20)` | Not Null | Security tier applied (`low`, `medium`, `high`, or `impossible`) |
| 5 | `verified` | `BOOLEAN` | Not Null, Default `False` | Whether sink locate, root-cause patch audit, and exploit replay verification all passed |
| 6 | `timestamp` | `TIMESTAMP` | Not Null, Default UTC, Indexed | UTC date and time when the defense was applied |
| 7 | `score_earned` | `INTEGER` | Not Null, Default `0` | Points awarded for this defense (`0` on repeat verified submission) |

---

### 4.1.8 Table Name: `alerts`
- **Primary Key:** `alert_id`
- **Foreign Key:** `challenge_id` -> `challenges(challenge_id)`
- **Indexes:** `ix_alerts_alert_id` (`alert_id`), `ix_alerts_challenge_id` (`challenge_id`), `ix_alerts_alert_type` (`alert_type`), `ix_alerts_timestamp` (`timestamp`)

**[Table 11: alerts]**

| SR.NO | FIELD NAME | DATATYPE(SIZE) | CONSTRAINT | DESCRIPTION |
| :---: | :--- | :--- | :--- | :--- |
| 1 | `alert_id` | `INTEGER` | Primary Key, Auto-increment | Unique ID of the alert record |
| 2 | `challenge_id` | `INTEGER` | Foreign Key (`challenges.challenge_id`), Null, Indexed | Challenge that triggered the alert (null for platform-wide governance or recon alerts) |
| 3 | `alert_type` | `VARCHAR(50)` | Not Null, Indexed | Event category (e.g., `EXPLOIT_ATTEMPT`, `DEFENSE_APPLIED`, `GOVERNANCE_AUDIT`, `RECON_BLOCKED`) |
| 4 | `message` | `TEXT` | Not Null | Alert message displayed in dashboards and audit feeds (never contains raw learner age PII) |
| 5 | `timestamp` | `TIMESTAMP` | Not Null, Default UTC, Indexed | UTC date and time when the alert was generated |

---

> **Report Numbering Note:** Table labels in Part 2 (`[Table 4]` through `[Table 11]`) match your report's **TABLE INDEX (p. IV)** so you can paste them directly into Microsoft Word without renumbering the earlier tables (`Schedule Representation`, `DFD Symbols`, and `ER-Diagram Symbols`).
