from copy import deepcopy
from typing import Dict, List, Optional, Tuple


LEARNING_TRACKS = [
    {
        "track_id": "track_1_injection",
        "track_order": 1,
        "title": "Track I · Injection Mastery",
        "subtitle": "Break string, blind boolean, and OS shell sinks across escaping and blacklist barriers.",
        "modules": ["sqli", "sqli_blind", "exec"],
    },
    {
        "track_id": "track_2_client",
        "track_order": 2,
        "title": "Track II · Client-Side & Browser Exploitation",
        "subtitle": "Exploit reflected, stored, DOM, CSP, and client-side JavaScript token trust flaws.",
        "modules": ["xss_r", "xss_s", "xss_d", "csp", "javascript"],
    },
    {
        "track_id": "track_3_auth",
        "track_order": 3,
        "title": "Track III · Auth, Session & Workflow Abuse",
        "subtitle": "Subvert weak credentials, sequential cookies, cross-site state changes, and multi-step CAPTCHAs.",
        "modules": ["brute", "weak_id", "csrf", "captcha"],
    },
    {
        "track_id": "track_4_server",
        "track_order": 4,
        "title": "Track IV · Server & File Takeover",
        "subtitle": "Traverse server include paths and defeat MIME/magic-byte file upload restrictions.",
        "modules": ["fi", "upload"],
    },
]

MODULE_TO_TRACK = {}
for _tr in LEARNING_TRACKS:
    for _mod in _tr["modules"]:
        MODULE_TO_TRACK[_mod] = _tr


LAB_GUIDES: Dict[str, dict] = {
    "sqli": {
        "owasp_category": "A03:2021 · Injection",
        "cwe_id": "CWE-89",
        "cwe_label": "SQL Injection",
        "sink_pattern": "mysqli_query",
        "incident_brief": {
            "title": "Legacy Customer Directory Lookup",
            "role_context": "Customer Support Portal · Profile Search Endpoint",
            "symptom": "Support agents look up a user record by numeric ID, yet anomalous requests return multiple user rows from MariaDB.",
            "ai_copilot_note": "AI coding assistants frequently fall back to mysqli_real_escape_string() or string interpolation inside quick PHP prototype scripts, leaving unquoted numeric clauses vulnerable.",
        },
        "hints": [
            {
                "tier": 1,
                "label": "Concept",
                "text": "Trace where the user-supplied ID enters the SQL string inside low.php before query execution.",
            },
            {
                "tier": 2,
                "label": "Filter & Context",
                "text": "Compare low.php vs medium.php: notice when the SQL WHERE clause wraps $id in quotes vs leaving it unquoted.",
            },
            {
                "tier": 3,
                "label": "Verification Strategy",
                "text": "Craft a condition that forces the WHERE predicate to evaluate true across multiple rows, or balance comments after changing query logic.",
            },
        ],
        "debrief": {
            "root_cause": "Untrusted user input is interpolated directly into the SQL command string instead of being bound as a typed query parameter.",
            "impact": "Attackers can dump the entire users table, enumerate schema metadata, and extract password hashes.",
            "prevention": "Use PDO prepared statements with explicit integer binding and strict numeric validation.",
        },
        "patch_quiz": {
            "prompt": "Which code change eliminates SQL injection at the root cause across both quoted and unquoted queries?",
            "correct_option_id": "opt_b",
            "options": [
                {
                    "id": "opt_a",
                    "label": "Escape quotes via mysqli_real_escape_string only",
                    "trap_type": "ai_copilot_trap",
                    "code_snippet": "$id = mysqli_real_escape_string($conn, $_POST['id']);\n$query = \"SELECT first_name, last_name FROM users WHERE user_id = $id;\";",
                    "explanation": "Escaping quote characters does nothing when $id sits unquoted as a numeric operand in SQL.",
                },
                {
                    "id": "opt_b",
                    "label": "Bind typed parameters via PDO prepared statement",
                    "code_snippet": "$stmt = $db->prepare('SELECT first_name, last_name FROM users WHERE user_id = :id LIMIT 1;');\n$stmt->bindParam(':id', $id, PDO::PARAM_INT);\n$stmt->execute();",
                    "explanation": "Prepared statements separate SQL syntax from data values regardless of quoting or operator tricks.",
                },
                {
                    "id": "opt_c",
                    "label": "Append LIMIT 1 and store input in $_SESSION",
                    "code_snippet": "$_SESSION['id'] = $_POST['id'];\n$query = \"SELECT first_name FROM users WHERE user_id = '$id' LIMIT 1\";",
                    "explanation": "Persisting tainted input in session storage or capping output rows leaves the injection sink untouched.",
                },
            ],
        },
        "recall_drill": {
            "id": "recall_sqli",
            "prompt": "Is this PHP handler vulnerable to SQL Injection?",
            "language": "php",
            "code_snippet": "$id = mysqli_real_escape_string($conn, $_POST['id']);\n$sql = \"SELECT first_name FROM users WHERE user_id = $id\";\n$res = mysqli_query($conn, $sql);",
            "is_vulnerable": True,
            "cwe_label": "CWE-89 · SQL Injection",
            "explanation": "Vulnerable: mysqli_real_escape_string only escapes quotes, while $id is unquoted in the WHERE clause so boolean operators bypass it.",
        },
    },
    "xss_r": {
        "owasp_category": "A03:2021 · Injection",
        "cwe_id": "CWE-79",
        "cwe_label": "Reflected Cross-Site Scripting",
        "sink_pattern": "Hello ",
        "incident_brief": {
            "title": "Personalized Welcome Banner Handler",
            "role_context": "Marketing Referral Landing Page",
            "symptom": "User display names supplied via query parameters appear inside an HTML block without entity encoding.",
            "ai_copilot_note": "Generated controllers often strip '<script>' with str_replace() or preg_replace(), overlooking inline HTML attributes and event handlers.",
        },
        "hints": [
            {
                "tier": 1,
                "label": "Concept",
                "text": "Locate where the server reflects the 'name' query parameter directly into HTML output.",
            },
            {
                "tier": 2,
                "label": "Filter & Context",
                "text": "Examine how medium.php and high.php strip tag strings — are attribute-based event handlers or mixed-case tags stopped?",
            },
            {
                "tier": 3,
                "label": "Verification Strategy",
                "text": "Inspect the raw HTTP response body in Wire Inspector to confirm whether HTML brackets and event attributes survived filtering unescaped.",
            },
        ],
        "debrief": {
            "root_cause": "$_GET['name'] is concatenated directly into HTML output without context-aware entity encoding.",
            "impact": "Crafted links execute arbitrary JavaScript in a victim's browser session, enabling hijacking and forged actions.",
            "prevention": "Encode all reflected output with htmlspecialchars($name, ENT_QUOTES, 'UTF-8') and enforce a strict CSP.",
        },
        "patch_quiz": {
            "prompt": "Which remediation properly neutralizes reflected XSS in an HTML body context?",
            "correct_option_id": "opt_a",
            "options": [
                {
                    "id": "opt_a",
                    "label": "Encode HTML special characters with htmlspecialchars",
                    "code_snippet": "$name = htmlspecialchars($_GET['name'], ENT_QUOTES, 'UTF-8');\necho \"<pre>Hello {$name}</pre>\";",
                    "explanation": "htmlspecialchars converts markup brackets and quotes into safe HTML entities so the browser renders plain text.",
                },
                {
                    "id": "opt_b",
                    "label": "Remove script tags via case-insensitive regex",
                    "trap_type": "ai_copilot_trap",
                    "code_snippet": "$name = preg_replace('/<s(.*)c(.*)r(.*)i(.*)p(.*)t>/i', '', $_GET['name']);",
                    "explanation": "Tag-specific regex blocklists fail against non-script HTML elements carrying inline DOM event handlers.",
                },
                {
                    "id": "opt_c",
                    "label": "Enable legacy X-XSS-Protection header only",
                    "code_snippet": "header('X-XSS-Protection: 1; mode=block');",
                    "explanation": "Legacy browser XSS auditors are deprecated and removed in modern browsers; server output encoding is mandatory.",
                },
            ],
        },
        "recall_drill": {
            "id": "recall_xss_r",
            "prompt": "Is this reflected greeting snippet vulnerable to XSS?",
            "language": "php",
            "code_snippet": "$safe = preg_replace('/<(.*)s(.*)c(.*)r(.*)i(.*)p(.*)t/i', '', $_GET['name']);\necho '<pre>Hello ' . $safe . '</pre>';",
            "is_vulnerable": True,
            "cwe_label": "CWE-79 · Cross-Site Scripting",
            "explanation": "Vulnerable: stripping '<script' still permits HTML elements with inline DOM event attributes such as image/SVG load/error handlers.",
        },
    },
    "xss_s": {
        "owasp_category": "A03:2021 · Injection",
        "cwe_id": "CWE-79",
        "cwe_label": "Stored Cross-Site Scripting",
        "sink_pattern": "INSERT INTO guestbook",
        "incident_brief": {
            "title": "Public Community Feedback Wall",
            "role_context": "Customer Forum · Persistent Comment Store",
            "symptom": "Messages saved to the database execute client-side markup for every future visitor loading the comment thread.",
            "ai_copilot_note": "Developers frequently sanitize only the message body while forgetting secondary fields like author name, or rely on HTML maxlength attributes.",
        },
        "hints": [
            {
                "tier": 1,
                "label": "Concept",
                "text": "Trace both database storage and rendered HTML output for guestbook fields in PHP.",
            },
            {
                "tier": 2,
                "label": "Filter & Context",
                "text": "Check which form field carries weak sanitization in medium.php vs high.php (comment body vs author name).",
            },
            {
                "tier": 3,
                "label": "Verification Strategy",
                "text": "Use non-script HTML elements with event handlers when tag blocklists reject script tags.",
            },
        ],
        "debrief": {
            "root_cause": "User-submitted comments and display names are stored and rendered raw without context-aware HTML entity encoding.",
            "impact": "Every visitor loading the shared view automatically executes the stored payload inside their authenticated origin.",
            "prevention": "Encode all persisted untrusted fields at render time with htmlspecialchars() and bind SQL parameters.",
        },
        "patch_quiz": {
            "prompt": "Which server-side fix prevents persistent XSS in the guestbook handler?",
            "correct_option_id": "opt_c",
            "options": [
                {
                    "id": "opt_a",
                    "label": "Rely on HTML textarea maxlength and trim()",
                    "code_snippet": "<textarea name=\"mtxMessage\" maxlength=\"50\"></textarea>",
                    "explanation": "HTML client length constraints are ignored by direct HTTP requests and provide zero XSS escaping.",
                },
                {
                    "id": "opt_b",
                    "label": "Sanitize message body but leave name filter as strip_tags subset",
                    "trap_type": "ai_copilot_trap",
                    "code_snippet": "$message = htmlspecialchars($_POST['mtxMessage']);\n$name = str_replace('<script>', '', $_POST['txtName']);",
                    "explanation": "Sanitizing only one input leaves secondary fields open to stored injection and partial tag bypasses.",
                },
                {
                    "id": "opt_c",
                    "label": "HTML-encode all stored fields and bind SQL parameters",
                    "code_snippet": "$message = htmlspecialchars(trim($_POST['mtxMessage']), ENT_QUOTES, 'UTF-8');\n$name = htmlspecialchars(trim($_POST['txtName']), ENT_QUOTES, 'UTF-8');\n$stmt = $db->prepare('INSERT INTO guestbook (comment, name) VALUES (:m, :n)');",
                    "explanation": "Consistent output/input encoding across all fields plus prepared SQL stops both stored XSS and SQLi.",
                },
            ],
        },
        "recall_drill": {
            "id": "recall_xss_s",
            "prompt": "Is encoding both stored user inputs and binding SQL parameters safe against stored XSS here?",
            "language": "php",
            "code_snippet": "$msg = htmlspecialchars(trim($_POST['mtxMessage']), ENT_QUOTES, 'UTF-8');\n$stmt = $db->prepare('INSERT INTO guestbook (comment) VALUES (:m)');\n$stmt->execute([':m' => $msg]);",
            "is_vulnerable": False,
            "cwe_label": "Safe · Parameterized + Encoded",
            "explanation": "Safe for HTML body rendering: markup characters are entity-encoded and SQL binding prevents injection.",
        },
    },
    "xss_d": {
        "owasp_category": "A03:2021 · Injection",
        "cwe_id": "CWE-79",
        "cwe_label": "DOM-Based Cross-Site Scripting",
        "sink_pattern": "No protections",
        "incident_brief": {
            "title": "Client-Side Locale Picker Widget",
            "role_context": "Multi-Region Frontend Router",
            "symptom": "Browser JavaScript reads the selected language directly from document.location and inserts it into the DOM unsafely.",
            "ai_copilot_note": "AI snippets often inspect window.location substrings on the client even after server checks validate query strings — forgetting URL hash fragments never reach the server.",
        },
        "hints": [
            {
                "tier": 1,
                "label": "Concept",
                "text": "Compare the PHP server handler against the inline JavaScript populating the <select> dropdown in the page.",
            },
            {
                "tier": 2,
                "label": "Filter & Context",
                "text": "Observe how medium.php checks for literal tags and how high.php redirects unallowlisted query parameters.",
            },
            {
                "tier": 3,
                "label": "Verification Strategy",
                "text": "Think about which part of a browser URL passes client-side decodeURI() without ever crossing a server-side HTTP query check.",
            },
        ],
        "debrief": {
            "root_cause": "Client-side JavaScript reads URL data via decodeURI() into document.write() instead of safe DOM text assignment.",
            "impact": "Attackers execute script completely inside the browser DOM, evading naive server-side WAF filters.",
            "prevention": "Enforce strict server allowlists and replace document.write() with safe textContent or DOM Element APIs.",
        },
        "patch_quiz": {
            "prompt": "Which remediation eliminates DOM-based XSS in the language selector?",
            "correct_option_id": "opt_a",
            "options": [
                {
                    "id": "opt_a",
                    "label": "Allowlist valid languages + avoid decodeURI/document.write",
                    "code_snippet": "if (!in_array($_GET['default'], ['English','French','German','Spanish'], true)) {\n  header('Location: ?default=English'); exit;\n}\n// Client: option.textContent = lang;",
                    "explanation": "Strict allowlisting combined with textContent prevents both tag breakout and URL fragment DOM injection.",
                },
                {
                    "id": "opt_b",
                    "label": "Allowlist on server while keeping client document.write(decodeURI(location.href))",
                    "trap_type": "ai_copilot_trap",
                    "code_snippet": "// Server checks $_GET['default']\n// Client reads entire document.location.href into document.write()",
                    "explanation": "URL hash fragments (#...) never go to PHP, so client JavaScript reading location.href stays vulnerable.",
                },
                {
                    "id": "opt_c",
                    "label": "Base64-encode the HTML document title",
                    "code_snippet": "$page['title'] = base64_encode($page['title']);",
                    "explanation": "The sink is client-side URL parsing into document.write(), unrelated to the page title.",
                },
            ],
        },
        "recall_drill": {
            "id": "recall_xss_d",
            "prompt": "Is this DOM update vulnerable to DOM-based XSS?",
            "language": "javascript",
            "code_snippet": "const lang = new URLSearchParams(window.location.search).get('default') || 'English';\nconst opt = document.createElement('option');\nopt.textContent = lang;\nselectEl.appendChild(opt);",
            "is_vulnerable": False,
            "cwe_label": "Safe · Safe DOM Sink (textContent)",
            "explanation": "Safe: assigning to option.textContent treats arbitrary markup characters as inert text nodes rather than executable HTML.",
        },
    },
    "fi": {
        "owasp_category": "A01:2021 · Broken Access Control",
        "cwe_id": "CWE-98",
        "cwe_label": "Local File Inclusion & Path Traversal",
        "sink_pattern": "_GET",
        "incident_brief": {
            "title": "Dynamic Help Template Loader",
            "role_context": "Documentation View Controller",
            "symptom": "Passing non-template paths into the page loader reveals OS configuration files from outside the web root.",
            "ai_copilot_note": "Quick Copilot fixes frequently reach for str_replace('../', '', $path) or filename prefix checks instead of strict static allowlists.",
        },
        "hints": [
            {
                "tier": 1,
                "label": "Concept",
                "text": "Trace how the 'page' query parameter flows into PHP's include() statement without path canonicalization.",
            },
            {
                "tier": 2,
                "label": "Filter & Context",
                "text": "Compare medium's single-pass string strip against high's filename wildcard fnmatch() constraint.",
            },
            {
                "tier": 3,
                "label": "Verification Strategy",
                "text": "Test relative traversal sequences that survive one strip pass, or valid URI schemes matching a prefix wildcard.",
            },
        ],
        "debrief": {
            "root_cause": "User-controlled path $_GET['page'] flows directly into PHP include($file) without allowlist validation.",
            "impact": "Attackers read arbitrary server secrets (/etc/passwd, app configs) or escalate to RCE via log poisoning.",
            "prevention": "Replace dynamic paths with an exact in_array() allowlist of permitted template filenames.",
        },
        "patch_quiz": {
            "prompt": "Which change completely prevents Local File Inclusion (LFI)?",
            "correct_option_id": "opt_b",
            "options": [
                {
                    "id": "opt_a",
                    "label": "Strip traversal tokens once using str_replace",
                    "trap_type": "ai_copilot_trap",
                    "code_snippet": "$file = str_replace(['../', '..\\\\'], '', $_GET['page']);",
                    "explanation": "A non-recursive single pass collapses nested traversal sequences back into working directory hops.",
                },
                {
                    "id": "opt_b",
                    "label": "Enforce strict allowlist of exact page filenames",
                    "code_snippet": "$allowed = ['include.php', 'file1.php', 'file2.php', 'file3.php'];\nif (!in_array($_GET['page'], $allowed, true)) {\n  die('ERROR: File not found!');\n}",
                    "explanation": "Exact allowlisting ensures only pre-approved local template names can ever reach include().",
                },
                {
                    "id": "opt_c",
                    "label": "Require filename prefix match via fnmatch",
                    "code_snippet": "if (!fnmatch('file*', $file)) { exit; }",
                    "explanation": "Prefix wildcards still permit stream wrappers or absolute file URIs matching the prefix.",
                },
            ],
        },
        "recall_drill": {
            "id": "recall_fi",
            "prompt": "Is this non-recursive path sanitizer safe against path traversal?",
            "language": "php",
            "code_snippet": "$page = str_replace(['../', '..\\\\', 'http://', 'https://'], '', $_GET['page']);\ninclude($page);",
            "is_vulnerable": True,
            "cwe_label": "CWE-98 · Path Traversal Bypass",
            "explanation": "Vulnerable: str_replace executes once, so nested traversal segments reconstruct valid '../' hops after replacement.",
        },
    },
    "exec": {
        "owasp_category": "A03:2021 · Injection",
        "cwe_id": "CWE-78",
        "cwe_label": "OS Command Injection",
        "sink_pattern": "shell_exec",
        "incident_brief": {
            "title": "Network Operations Ping Utility",
            "role_context": "Internal NOC Diagnostics Tool",
            "symptom": "An admin host-ping endpoint spawns a shell subcommand by concatenating raw user input.",
            "ai_copilot_note": "AI suggestions often add small character blacklists (`;`, `&&`) while continuing to invoke shell_exec() instead of strict IP validation.",
        },
        "hints": [
            {
                "tier": 1,
                "label": "Concept",
                "text": "Locate the shell invocation in low.php and see what OS command wraps the supplied IP string.",
            },
            {
                "tier": 2,
                "label": "Filter & Context",
                "text": "Check the blacklist substitutions in medium.php and high.php — look carefully at trailing whitespace in high's array!",
            },
            {
                "tier": 3,
                "label": "Verification Strategy",
                "text": "Keep a valid host prefix intact while chaining a POSIX shell operator not present in the tier's strip table.",
            },
        ],
        "debrief": {
            "root_cause": "Untrusted input is concatenated into shell_exec('ping -c 4 ' . $target), allowing arbitrary shell metacharacters.",
            "impact": "Full Remote Code Execution (RCE) inside the server container, exposing environment secrets and local files.",
            "prevention": "Validate strict IPv4 octet structure (filter_var FILTER_VALIDATE_IP) and avoid invoking a shell interpreter.",
        },
        "patch_quiz": {
            "prompt": "Which fix eliminates OS command injection inside the ping utility?",
            "correct_option_id": "opt_c",
            "options": [
                {
                    "id": "opt_a",
                    "label": "Blacklist common shell operators via str_replace",
                    "trap_type": "ai_copilot_trap",
                    "code_snippet": "$target = str_replace([';', '&&', '; '], '', $_REQUEST['ip']);\n$out = shell_exec('ping -c 4 ' . $target);",
                    "explanation": "Partial operator blacklists omit alternative separators, subshells, pipes, and whitespace-free chaining.",
                },
                {
                    "id": "opt_b",
                    "label": "Write input to syslog before calling shell_exec",
                    "code_snippet": "error_log($_REQUEST['ip']);\n$cmd = shell_exec('ping -c 4 ' . $_REQUEST['ip']);",
                    "explanation": "Audit logging records attacks after the fact without blocking shell metacharacter injection.",
                },
                {
                    "id": "opt_c",
                    "label": "Validate strict IPv4 format with filter_var / octet splits",
                    "code_snippet": "if (!filter_var($target, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4)) {\n  die('ERROR: Invalid IP');\n}",
                    "explanation": "Strict IPv4 structural validation rejects every metacharacter and non-IP string before execution.",
                },
            ],
        },
        "recall_drill": {
            "id": "recall_exec",
            "prompt": "Is validating with FILTER_VALIDATE_IP + octet checks safe against command injection?",
            "language": "php",
            "code_snippet": "$ip = trim($_POST['ip']);\nif (!filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4)) {\n  die('Invalid host');\n}\n$out = shell_exec('ping -c 4 ' . escapeshellarg($ip));",
            "is_vulnerable": False,
            "cwe_label": "Safe · Strict IPv4 Allowlist",
            "explanation": "Safe: FILTER_FLAG_IPV4 accepts only four decimal octets separated by periods, eliminating all shell metacharacters.",
        },
    },
    "sqli_blind": {
        "owasp_category": "A03:2021 · Injection",
        "cwe_id": "CWE-89",
        "cwe_label": "Blind SQL Injection",
        "sink_pattern": "mysqli_query",
        "incident_brief": {
            "title": "Silent Membership Existence API",
            "role_context": "Account Check Endpoint · Suppressed Error Build",
            "symptom": "Error output is suppressed with '@', yet responses alternate cleanly between 'User ID exists' and 'MISSING'.",
            "ai_copilot_note": "Wrapping queries in error-suppression operators (`@`) or moving parameters into Cookie headers is a classic false sense of security.",
        },
        "hints": [
            {
                "tier": 1,
                "label": "Concept",
                "text": "Identify the boolean response oracle ('exists' vs 'missing') and locate where $id enters the SQL query.",
            },
            {
                "tier": 2,
                "label": "Filter & Context",
                "text": "Notice how each tier shifts the input source: GET query (Low) -> unquoted POST body (Medium) -> Cookie header + sleep traps (High).",
            },
            {
                "tier": 3,
                "label": "Verification Strategy",
                "text": "In the HTTP Workbench, pick the matching transport channel for the active tier and append a true boolean clause.",
            },
        ],
        "debrief": {
            "root_cause": "Hiding SQL errors with @ or shifting user input into cookies does not stop injection when $id is concatenated.",
            "impact": "Attackers extract entire tables bit-by-bit using boolean or time-based oracle queries.",
            "prevention": "Bind typed parameters via PDO prepared statements and validate numeric IDs explicitly.",
        },
        "patch_quiz": {
            "prompt": "Which change eliminates blind SQL injection even when DB errors are hidden?",
            "correct_option_id": "opt_a",
            "options": [
                {
                    "id": "opt_a",
                    "label": "Use PDO prepared statement + strict numeric check",
                    "code_snippet": "if (is_numeric($id)) {\n  $stmt = $db->prepare('SELECT first_name, last_name FROM users WHERE user_id = :id LIMIT 1;');\n  $stmt->bindParam(':id', $id, PDO::PARAM_INT);\n  $stmt->execute();\n}",
                    "explanation": "Prepared parameters decouple SQL syntax from input values across all HTTP channels.",
                },
                {
                    "id": "opt_b",
                    "label": "Suppress mysqli_error() with '@' and sleep on misses",
                    "trap_type": "ai_copilot_trap",
                    "code_snippet": "$res = @mysqli_query($conn, \"SELECT first_name FROM users WHERE user_id = '$id'\");",
                    "explanation": "Boolean and time-based extraction require zero error banners to infer database rows.",
                },
                {
                    "id": "opt_c",
                    "label": "Read ID from $_COOKIE instead of $_GET",
                    "code_snippet": "$id = $_COOKIE['id'];\n$sql = \"SELECT first_name FROM users WHERE user_id = '$id'\";",
                    "explanation": "HTTP cookies are completely attacker-controlled; moving the input source does not fix the sink.",
                },
            ],
        },
        "recall_drill": {
            "id": "recall_sqli_blind",
            "prompt": "Does suppressing SQL errors and reading $id from $_COOKIE prevent blind SQL injection?",
            "language": "php",
            "code_snippet": "$id = $_COOKIE['id'] ?? '1';\n$num = @mysqli_num_rows(mysqli_query($conn, \"SELECT first_name FROM users WHERE user_id = '$id'\"));",
            "is_vulnerable": True,
            "cwe_label": "CWE-89 · Blind SQLi via Cookie",
            "explanation": "Vulnerable: cookies are untrusted user input and suppressing errors does not stop boolean or time-based queries.",
        },
    },
    "upload": {
        "owasp_category": "A04:2021 · Insecure Design",
        "cwe_id": "CWE-434",
        "cwe_label": "Unrestricted File Upload",
        "sink_pattern": "move_uploaded_file",
        "incident_brief": {
            "title": "User Avatar Upload Service",
            "role_context": "Account Media Pipeline",
            "symptom": "Files posted to multipart/form-data are moved into a web-accessible directory without image re-encoding or extension safety.",
            "ai_copilot_note": "Generated upload handlers often validate client Content-Type headers or initial magic bytes while skipping extension allowlists and server image re-encoding.",
        },
        "hints": [
            {
                "tier": 1,
                "label": "Concept",
                "text": "Locate move_uploaded_file() and examine what checks precede file storage in each tier.",
            },
            {
                "tier": 2,
                "label": "Filter & Context",
                "text": "Medium trusts $_FILES['uploaded']['type'] MIME headers; High verifies substring image extensions and image header magic bytes via getimagesize().",
            },
            {
                "tier": 3,
                "label": "Verification Strategy",
                "text": "Use the HTTP Workbench's Upload controls (Filename, MIME Type, Leading Header Bytes) to satisfy each tier's specific check cleanly.",
            },
        ],
        "debrief": {
            "root_cause": "Trusting client-supplied filenames, MIME headers, or raw header magic bytes allows dangerous payloads under the web root.",
            "impact": "Server-executable scripts or polyglot files uploaded to public paths enable remote execution.",
            "prevention": "Verify strict extension allowlists, validate and re-encode images server-side with randomized filenames, and store outside executable web roots.",
        },
        "patch_quiz": {
            "prompt": "Which upload validation strategy blocks malicious file uploads reliably?",
            "correct_option_id": "opt_b",
            "options": [
                {
                    "id": "opt_a",
                    "label": "Verify $_FILES['uploaded']['type'] MIME header only",
                    "trap_type": "ai_copilot_trap",
                    "code_snippet": "if (in_array($_FILES['uploaded']['type'], ['image/jpeg', 'image/png'], true)) { move_uploaded_file(...); }",
                    "explanation": "Multipart Content-Type headers are client-supplied strings and trivially spoofed.",
                },
                {
                    "id": "opt_b",
                    "label": "Allowlist extension + magic bytes + image re-encoding + random name",
                    "code_snippet": "if (in_array($ext, ['jpg','jpeg','png'], true) && getimagesize($tmp)) {\n  $img = imagecreatefromjpeg($tmp);\n  imagejpeg($img, $random_target_path, 100);\n}",
                    "explanation": "Re-encoding verified images under server-generated random names strips embedded code and neutralizes polyglots.",
                },
                {
                    "id": "opt_c",
                    "label": "Restrict MAX_FILE_SIZE in hidden HTML input",
                    "code_snippet": "<input type=\"hidden\" name=\"MAX_FILE_SIZE\" value=\"100000\" />",
                    "explanation": "Client hidden fields do not validate file format or prevent executable uploads.",
                },
            ],
        },
        "recall_drill": {
            "id": "recall_upload",
            "prompt": "Is checking $_FILES['uploaded']['type'] === 'image/png' sufficient to reject PHP scripts?",
            "language": "php",
            "code_snippet": "$mime = $_FILES['uploaded']['type'];\nif ($mime === 'image/png') {\n  move_uploaded_file($_FILES['uploaded']['tmp_name'], $uploads . $_FILES['uploaded']['name']);\n}",
            "is_vulnerable": True,
            "cwe_label": "CWE-434 · MIME Header Spoofing",
            "explanation": "Vulnerable: any client can set Content-Type: image/png while keeping a .php filename and server-side script payload.",
        },
    },
    "weak_id": {
        "owasp_category": "A07:2021 · Identification and Authentication Failures",
        "cwe_id": "CWE-330",
        "cwe_label": "Predictable Session ID Generation",
        "sink_pattern": "setcookie",
        "incident_brief": {
            "title": "Stateless Session Token Generator",
            "role_context": "Custom Cookie Auth Middleware",
            "symptom": "Sequential Generate requests reveal deterministic patterns across issued dvwaSession cookies.",
            "ai_copilot_note": "Developers sometimes wrap sequential integers or time() in md5()/sha1(), assuming hex digests look random when the underlying input space is completely predictable.",
        },
        "hints": [
            {
                "tier": 1,
                "label": "Concept",
                "text": "Inspect how setcookie('dvwaSession', ...) derives its token value inside the active PHP handler.",
            },
            {
                "tier": 2,
                "label": "Filter & Context",
                "text": "Run 2 Recon Probes to capture consecutive dvwaSession samples, then compare Low (counter), Medium (timestamp), and High (hashed counter).",
            },
            {
                "tier": 3,
                "label": "Verification Strategy",
                "text": "Apply the exact deterministic formula observed in PHP source to predict the very next token and submit that value.",
            },
        ],
        "debrief": {
            "root_cause": "Session tokens derive from incrementing counters, current Unix timestamps, or unsalted hashes of counters without CSPRNG entropy.",
            "impact": "Attackers predict active victim session IDs and hijack authenticated accounts effortlessly.",
            "prevention": "Generate >=128 bits of CSPRNG entropy (random_bytes) and set HttpOnly, Secure, and SameSite cookie attributes.",
        },
        "patch_quiz": {
            "prompt": "Which session cookie generation fix eliminates session ID prediction?",
            "correct_option_id": "opt_c",
            "options": [
                {
                    "id": "opt_a",
                    "label": "Use Unix epoch time() for stateless uniqueness",
                    "code_snippet": "setcookie('dvwaSession', time());",
                    "explanation": "Timestamps advance predictably second-by-second with minimal entropy.",
                },
                {
                    "id": "opt_b",
                    "label": "Hash sequential counter with md5() to mask integers",
                    "trap_type": "ai_copilot_trap",
                    "code_snippet": "setcookie('dvwaSession', md5($_SESSION['last_id']++));",
                    "explanation": "Deterministic hashing of an incrementing integer merely creates an easily precomputed lookup chain.",
                },
                {
                    "id": "opt_c",
                    "label": "Use CSPRNG random_bytes with HttpOnly, Secure, SameSite flags",
                    "code_snippet": "$token = bin2hex(random_bytes(32));\nsetcookie('dvwaSession', $token, ['httponly' => true, 'secure' => true, 'samesite' => 'Strict']);",
                    "explanation": "Cryptographically random 256-bit tokens resist prediction and hardened cookie flags mitigate XSS/CSRF leakage.",
                },
            ],
        },
        "recall_drill": {
            "id": "recall_weak_id",
            "prompt": "Is hashing a counter with md5() sufficient to stop session prediction?",
            "language": "php",
            "code_snippet": "$_SESSION['last_id']++;\n$cookie = md5((string)$_SESSION['last_id']);\nsetcookie('dvwaSession', $cookie);",
            "is_vulnerable": True,
            "cwe_label": "CWE-330 · Insufficient Entropy",
            "explanation": "Vulnerable: MD5 hides nothing when the domain is sequential integers — an attacker simply hashes the next integer.",
        },
    },
    "csrf": {
        "owasp_category": "A01:2021 · Broken Access Control",
        "cwe_id": "CWE-352",
        "cwe_label": "Cross-Site Request Forgery",
        "sink_pattern": "UPDATE",
        "incident_brief": {
            "title": "Single-Click Account Password Update",
            "role_context": "Account Security Settings Handler",
            "symptom": "Password changes execute via state-changing GET parameters without synchronizer CSRF tokens or current-password checks.",
            "ai_copilot_note": "Teams often add fragile Referer substring checks or switch GET to POST without adding per-session anti-CSRF tokens.",
        },
        "hints": [
            {
                "tier": 1,
                "label": "Concept",
                "text": "Trace how password_new and password_conf reach the SQL UPDATE query without verifying intent.",
            },
            {
                "tier": 2,
                "label": "Filter & Context",
                "text": "Check how medium validates HTTP_REFERER vs how high checks anti-CSRF user_token.",
            },
            {
                "tier": 3,
                "label": "Verification Strategy",
                "text": "Build an explicit forged query string carrying matching new/confirm password parameters and set appropriate Workbench headers on medium.",
            },
        ],
        "debrief": {
            "root_cause": "Password changes execute without unpredictable anti-CSRF tokens or current-password re-authentication.",
            "impact": "Malicious third-party sites can silently hijack victim account passwords when visited concurrently.",
            "prevention": "Require POST + synchronizer anti-CSRF tokens (checkToken), SameSite cookies, and current-password checks.",
        },
        "patch_quiz": {
            "prompt": "Which defense stops Cross-Site Request Forgery on password changes?",
            "correct_option_id": "opt_a",
            "options": [
                {
                    "id": "opt_a",
                    "label": "Validate per-session anti-CSRF token + verify current password",
                    "code_snippet": "checkToken($_REQUEST['user_token'], $_SESSION['session_token'], 'index.php');\n// Also verify $pass_curr against stored user hash before UPDATE",
                    "explanation": "Unpredictable session tokens and current-password re-verification stop forged cross-origin actions.",
                },
                {
                    "id": "opt_b",
                    "label": "Check HTTP_REFERER substring contains SERVER_NAME",
                    "trap_type": "ai_copilot_trap",
                    "code_snippet": "if (stripos($_SERVER['HTTP_REFERER'], $_SERVER['SERVER_NAME']) !== false) { ... }",
                    "explanation": "Substring checks match attacker URLs carrying the target domain in query paths and break under strict Referrer policies.",
                },
                {
                    "id": "opt_c",
                    "label": "Change GET form method to POST without a token",
                    "code_snippet": "<form method=\"POST\" action=\"/vulnerabilities/csrf/\">",
                    "explanation": "Auto-submitting cross-origin HTML forms easily issue forged POST requests.",
                },
            ],
        },
        "recall_drill": {
            "id": "recall_csrf",
            "prompt": "Is stripos($_SERVER['HTTP_REFERER'], $_SERVER['SERVER_NAME']) !== false a robust CSRF defense?",
            "language": "php",
            "code_snippet": "if (stripos($_SERVER['HTTP_REFERER'], $_SERVER['SERVER_NAME']) !== false) {\n  updatePassword($_GET['password_new']);\n}",
            "is_vulnerable": True,
            "cwe_label": "CWE-352 · Weak Referer Substring Check",
            "explanation": "Vulnerable: any external URL containing the server hostname as a path/query substring passes stripos().",
        },
    },
    "brute": {
        "owasp_category": "A07:2021 · Identification and Authentication Failures",
        "cwe_id": "CWE-307",
        "cwe_label": "Improper Restriction of Excessive Auth Attempts",
        "sink_pattern": "SELECT",
        "incident_brief": {
            "title": "Public Sign-In Gate Without Throttling",
            "role_context": "Legacy Login Endpoint",
            "symptom": "Automated login guesses execute over stateless GET without account lockouts or rate limits.",
            "ai_copilot_note": "Adding fixed `sleep(2)` delays on failure slows single connections slightly without stopping concurrent credential spraying.",
        },
        "hints": [
            {
                "tier": 1,
                "label": "Concept",
                "text": "Trace whether failed login attempts increment lockout counters or verify anti-CSRF tokens before querying the user table.",
            },
            {
                "tier": 2,
                "label": "Filter & Context",
                "text": "Compare Low (unthrottled), Medium (static delay without lockout), and High (anti-CSRF token gate).",
            },
            {
                "tier": 3,
                "label": "Verification Strategy",
                "text": "Submit a structured username:password credential pair to observe whether automated un-tokenized requests succeed.",
            },
        ],
        "debrief": {
            "root_cause": "Authentication lacks rate limiting, progressive account lockout, and anti-automation tokens.",
            "impact": "Automated credential stuffing rapidly compromises weak or reused passwords.",
            "prevention": "Enforce POST + anti-CSRF tokens, rate limits, failed-attempt lockouts, and parameterized SQL.",
        },
        "patch_quiz": {
            "prompt": "Which control effectively mitigates automated credential brute-forcing?",
            "correct_option_id": "opt_b",
            "options": [
                {
                    "id": "opt_a",
                    "label": "Add sleep(2) on failure without lockout counters",
                    "trap_type": "ai_copilot_trap",
                    "code_snippet": "sleep(2);\necho '<pre>Username and/or password incorrect.</pre>';",
                    "explanation": "Fixed per-request sleep delays are trivially bypassed with parallel workers.",
                },
                {
                    "id": "opt_b",
                    "label": "Enforce anti-CSRF token + failed-login lockout + prepared SQL",
                    "code_snippet": "checkToken($_REQUEST['user_token'], $_SESSION['session_token'], 'index.php');\nif ($failed_login >= 3 && time() < $timeout) { $account_locked = true; }",
                    "explanation": "Combining anti-CSRF gates, account lockout windows, and prepared SQL neutralizes automated spraying.",
                },
                {
                    "id": "opt_c",
                    "label": "Hash user passwords with fast single-round MD5",
                    "code_snippet": "$pass = md5($_GET['password']);",
                    "explanation": "Fast MD5 does not throttle online requests and worsens offline cracking exposure.",
                },
            ],
        },
        "recall_drill": {
            "id": "recall_brute",
            "prompt": "Does calling sleep(2) after wrong passwords prevent automated credential stuffing?",
            "language": "php",
            "code_snippet": "if (!verify($user, $pass)) {\n  sleep(2);\n  echo 'Incorrect credentials';\n}",
            "is_vulnerable": True,
            "cwe_label": "CWE-307 · Unthrottled Concurrent Logins",
            "explanation": "Vulnerable: attackers run dozens of parallel connections concurrently, bypassing per-thread sleep delays.",
        },
    },
    "csp": {
        "owasp_category": "A05:2021 · Security Misconfiguration",
        "cwe_id": "CWE-693",
        "cwe_label": "Weak Content Security Policy Bypass",
        "sink_pattern": "script-src",
        "incident_brief": {
            "title": "Analytics Widget Header Misconfiguration",
            "role_context": "Marketing Tag Integration Endpoint",
            "symptom": "Response CSP headers either whitelist user-editable external hosts, reuse static nonces, or leave JSONP callbacks exposed on 'self'.",
            "ai_copilot_note": "Copy-pasting broad CDN/paste origins or static nonces into CSP headers gives zero actual XSS containment.",
        },
        "hints": [
            {
                "tier": 1,
                "label": "Concept",
                "text": "Read both the Content-Security-Policy response header in Wire Inspector and the include reflection sink in PHP.",
            },
            {
                "tier": 2,
                "label": "Filter & Context",
                "text": "Check how Low (external origin whitelist), Medium (static reused nonce), and High ('self' JSONP callback abuse) each fail CSP isolation.",
            },
            {
                "tier": 3,
                "label": "Verification Strategy",
                "text": "Match your included script or callback path to the exact trust gap allowed by the active script-src directive.",
            },
        ],
        "debrief": {
            "root_cause": "Permissive CSP directives whitelist arbitrary hosting origins, reuse predictable static nonces, or expose JSONP gadgets under 'self'.",
            "impact": "Attackers execute unauthorized JavaScript despite CSP headers being present.",
            "prevention": "Restrict script-src strictly (per-request CSPRNG nonces or strict 'self' without JSONP gadgets) and encode reflected input.",
        },
        "patch_quiz": {
            "prompt": "Which Content-Security-Policy configuration eliminates external script and callback bypasses?",
            "correct_option_id": "opt_c",
            "options": [
                {
                    "id": "opt_a",
                    "label": "Whitelist CDN/paste origins alongside 'unsafe-inline'",
                    "code_snippet": "header(\"Content-Security-Policy: script-src 'self' 'unsafe-inline' https://pastebin.com;\");",
                    "explanation": "'unsafe-inline' and public hosting domains completely undermine script execution restrictions.",
                },
                {
                    "id": "opt_b",
                    "label": "Reuse a static hardcoded nonce across requests",
                    "trap_type": "ai_copilot_trap",
                    "code_snippet": "header(\"Content-Security-Policy: script-src 'self' 'nonce-static123';\");",
                    "explanation": "Any static nonce read once from response headers can be injected by attackers indefinitely.",
                },
                {
                    "id": "opt_c",
                    "label": "Strict script-src 'self' (no JSONP gadgets) + output encoding",
                    "code_snippet": "header(\"Content-Security-Policy: script-src 'self'; object-src 'none';\");\n$safe = htmlspecialchars($_POST['include'], ENT_QUOTES, 'UTF-8');",
                    "explanation": "Strict script-src without JSONP/unsafe-inline plus output encoding removes injection paths cleanly.",
                },
            ],
        },
        "recall_drill": {
            "id": "recall_csp",
            "prompt": "Is reusing a constant CSP nonce string across requests safe?",
            "language": "php",
            "code_snippet": "$nonce = 'TmV2ZXIgZ29pbmcgdG8gZ2l2ZSB5b3UgdXA=';\nheader(\"Content-Security-Policy: script-src 'nonce-{$nonce}';\");",
            "is_vulnerable": True,
            "cwe_label": "CWE-693 · Static CSP Nonce",
            "explanation": "Vulnerable: a CSP nonce must be freshly generated with CSPRNG per HTTP response; static nonces are trivial to replay.",
        },
    },
    "captcha": {
        "owasp_category": "A04:2021 · Insecure Design",
        "cwe_id": "CWE-841",
        "cwe_label": "Multi-Step Workflow & CAPTCHA Bypass",
        "sink_pattern": "passed_captcha",
        "incident_brief": {
            "title": "Two-Step Password Reset Gate",
            "role_context": "Account Recovery Endpoint",
            "symptom": "A two-step password reset trusts client-controlled step/hidden flags and HTTP headers instead of server session state.",
            "ai_copilot_note": "Multi-step forms frequently trust client-submitted hidden fields (`passed_captcha`, `step=2`) or debug User-Agent backdoors left behind in testing.",
        },
        "hints": [
            {
                "tier": 1,
                "label": "Concept",
                "text": "Trace how step 1 vs step 2 communicate state across POST submissions in PHP.",
            },
            {
                "tier": 2,
                "label": "Filter & Context",
                "text": "Low skips step=1 altogether; Medium checks a hidden form flag; High checks an undocumented header/token combination.",
            },
            {
                "tier": 3,
                "label": "Verification Strategy",
                "text": "Inspect high.php carefully for exact header and parameter checks, then supply them cleanly via the HTTP Workbench.",
            },
        ],
        "debrief": {
            "root_cause": "Step 2 relies on client-controlled POST fields or hardcoded headers instead of atomic server-side CAPTCHA verification + anti-CSRF tokens.",
            "impact": "Automated scripts bypass bot verification completely to perform mass account resets.",
            "prevention": "Verify CAPTCHA tokens server-side within a single atomic POST protected by synchronizer CSRF tokens.",
        },
        "patch_quiz": {
            "prompt": "Which architectural fix prevents 2-step workflow skipping and hidden backdoor bypasses?",
            "correct_option_id": "opt_b",
            "options": [
                {
                    "id": "opt_a",
                    "label": "Pass a hidden passed_captcha flag from step 1 to step 2",
                    "trap_type": "ai_copilot_trap",
                    "code_snippet": "if ($_POST['passed_captcha'] === 'true') { updatePassword(); }",
                    "explanation": "Hidden POST fields live on the attacker's client and are forged directly in any HTTP request.",
                },
                {
                    "id": "opt_b",
                    "label": "Verify reCAPTCHA + anti-CSRF token atomically server-side",
                    "code_snippet": "checkToken($_REQUEST['user_token'], $_SESSION['session_token'], 'index.php');\n$resp = recaptcha_check_answer($privkey, $_POST['g-recaptcha-response']);",
                    "explanation": "Single-step server validation coupled with synchronizer CSRF tokens closes state-skipping and header bypasses.",
                },
                {
                    "id": "opt_c",
                    "label": "Trust a custom User-Agent allowlist header",
                    "code_snippet": "if ($resp || $_SERVER['HTTP_USER_AGENT'] === 'reCAPTCHA') { ... }",
                    "explanation": "HTTP headers like User-Agent are trivial for attackers to set.",
                },
            ],
        },
        "recall_drill": {
            "id": "recall_captcha",
            "prompt": "Is trusting a hidden POST field passed_captcha=true from step 1 secure?",
            "language": "php",
            "code_snippet": "if (isset($_POST['step']) && $_POST['step'] === '2' && $_POST['passed_captcha'] === 'true') {\n  changePassword($_POST['password_new']);\n}",
            "is_vulnerable": True,
            "cwe_label": "CWE-841 · Client-Controlled Workflow Flag",
            "explanation": "Vulnerable: any client can POST step=2 and passed_captcha=true directly without ever completing step 1.",
        },
    },
    "javascript": {
        "owasp_category": "A08:2021 · Software & Data Integrity Failures",
        "cwe_id": "CWE-602",
        "cwe_label": "Client-Side Enforcement of Server-Side Security",
        "sink_pattern": "token",
        "incident_brief": {
            "title": "Client-Computed Request Integrity Token",
            "role_context": "SPA Request Signing Middleware",
            "symptom": "Server handlers expect a digest computed by browser JavaScript, mistaking obfuscated client algorithms for cryptographic secrecy.",
            "ai_copilot_note": "Frontend integrity checks or obfuscated JS token generators give attackers every constant and transformation needed to forge valid payloads.",
        },
        "hints": [
            {
                "tier": 1,
                "label": "Concept",
                "text": "Locate how PHP compares the submitted phrase and token, then inspect the companion JS function generating token.",
            },
            {
                "tier": 2,
                "label": "Filter & Context",
                "text": "Each tier wraps phrase='success' in a stronger-looking client transform (ROT13+MD5 -> string reversal -> packed SHA-256).",
            },
            {
                "tier": 3,
                "label": "Verification Strategy",
                "text": "Reconstruct the exact client JavaScript transform locally for phrase='success' and submit both fields cleanly.",
            },
        ],
        "debrief": {
            "root_cause": "Security-critical token signing/obfuscation executes inside browser JavaScript where every key and operation is visible.",
            "impact": "Attackers inspect or run the shipped JavaScript to mint arbitrary valid request tokens.",
            "prevention": "Compute and verify HMAC/session integrity tokens strictly on the server with server-side secrets.",
        },
        "patch_quiz": {
            "prompt": "Why is client-side JavaScript incapable of guaranteeing request integrity?",
            "correct_option_id": "opt_a",
            "options": [
                {
                    "id": "opt_a",
                    "label": "Move token signing & verification exclusively server-side with HMAC/session secrets",
                    "code_snippet": "$expected = hash_hmac('sha256', $_SESSION['challenge'], $SERVER_SECRET);\nif (!hash_equals($expected, $_POST['token'])) { die('Invalid'); }",
                    "explanation": "Only server-held secrets prevent clients from inspecting keys and computing forged digests.",
                },
                {
                    "id": "opt_b",
                    "label": "Minify and Packer-obfuscate the JavaScript generator",
                    "trap_type": "ai_copilot_trap",
                    "code_snippet": "eval(function(p,a,c,k,e,r){...}); // obfuscated token generator",
                    "explanation": "JS obfuscation only slows casual reading; anyone can unpack or evaluate it inside DevTools or Node.",
                },
                {
                    "id": "opt_c",
                    "label": "Upgrade client JS digest from MD5 to SHA-256",
                    "code_snippet": "token = sha256('XX' + reverse(phrase) + 'ZZ');",
                    "explanation": "Changing the hash algorithm inside client JavaScript still leaks the exact salt and formula.",
                },
            ],
        },
        "recall_drill": {
            "id": "recall_javascript",
            "prompt": "Does obfuscating a browser SHA-256 signing function prevent token forgery?",
            "language": "javascript",
            "code_snippet": "function sign(phrase) {\n  return sha256('SECRET_SALT_' + phrase);\n}",
            "is_vulnerable": True,
            "cwe_label": "CWE-602 · Client-Side Secret Exposure",
            "explanation": "Vulnerable: all code and secrets shipped to the browser belong to the user and can be extracted or invoked directly.",
        },
    },
    "default": {
        "owasp_category": "OWASP Top 10 · Custom Target",
        "cwe_id": "CWE-20",
        "cwe_label": "Improper Input Validation",
        "sink_pattern": None,
        "incident_brief": {
            "title": "Custom Application Security Scenario",
            "role_context": "Web Handler Under Assessment",
            "symptom": "Untrusted input flows toward a sensitive execution, storage, or rendering sink.",
            "ai_copilot_note": "Always verify untrusted inputs against explicit allowlists and bind them safely at the final sink.",
        },
        "hints": [
            {
                "tier": 1,
                "label": "Concept",
                "text": "Trace how untrusted input enters the target handler and reaches a sensitive execution or rendering sink.",
            },
            {
                "tier": 2,
                "label": "Filter & Context",
                "text": "Inspect intermediate sanitization functions and identify assumptions that break on edge-case syntax.",
            },
            {
                "tier": 3,
                "label": "Verification Strategy",
                "text": "Confirm sink behavior cleanly using non-destructive probes inside the HTTP Workbench.",
            },
        ],
        "debrief": {
            "root_cause": "Untrusted input flows into a sensitive sink without strict validation, parameterization, or encoding.",
            "impact": "Exploitation may compromise confidentiality, integrity, or access control boundaries.",
            "prevention": "Enforce strict server-side allowlists, parameterized APIs, and defense-in-depth controls.",
        },
        "patch_quiz": {
            "prompt": "Which remediation pattern addresses this vulnerability class?",
            "correct_option_id": "opt_a",
            "options": [
                {
                    "id": "opt_a",
                    "label": "Enforce strict server-side allowlist validation and safe APIs",
                    "code_snippet": "// Validate against explicit allowlist + encode output / parameterize queries",
                    "explanation": "Allowlist validation combined with safe parameterized APIs removes the vulnerable sink.",
                },
                {
                    "id": "opt_b",
                    "label": "Rely solely on client-side form checks",
                    "code_snippet": "// Client validation only",
                    "explanation": "Client checks are trivially bypassed by direct HTTP requests.",
                },
                {
                    "id": "opt_c",
                    "label": "Suppress error output without fixing input handling",
                    "code_snippet": "// @suppress_errors()",
                    "explanation": "Hiding errors does not prevent exploitation of the underlying flaw.",
                },
            ],
        },
        "recall_drill": {
            "id": "recall_default",
            "prompt": "Is hiding PHP error messages with '@' a valid security control?",
            "language": "php",
            "code_snippet": "$res = @mysqli_query($conn, \"SELECT * FROM logs WHERE tag = '$_GET[tag]'\");",
            "is_vulnerable": True,
            "cwe_label": "CWE-89 · Unparameterized Sink",
            "explanation": "Vulnerable: suppressing error banners hides symptoms without fixing the underlying injection.",
        },
    },
}


# Strictly spoiler-free escalation guides (no literal exploit strings, hashes, nonces, or backdoor tokens).
STAGE_GUIDES: Dict[str, Dict[str, dict]] = {
    "sqli": {
        "low": {"label": "Low · GET String Breakout", "objective": "Break out of single-quoted SQL criteria via GET ?id=.", "clue": "Close the string quote in SQL and alter predicate evaluation across user records."},
        "medium": {"label": "Medium · POST Unquoted SQLi", "objective": "Bypass mysqli_real_escape_string inside numeric POST $id.", "clue": "Inspect medium.php: check whether the SQL WHERE clause wraps $id in quotes anymore."},
        "high": {"label": "High · Session Input + LIMIT 1", "objective": "Exploit multi-request session storage preceding SELECT ... LIMIT 1.", "clue": "Payload passes via session-input.php cleanly before hitting the query sink."},
    },
    "sqli_blind": {
        "low": {"label": "Low · GET Boolean Oracle", "objective": "Infer database truth via boolean response differential on GET ?id=.", "clue": "Compare 'exists' vs 'missing' responses when injecting boolean SQL predicates."},
        "medium": {"label": "Medium · POST Unquoted Boolean", "objective": "Adapt boolean SQL probe for escaped-quote numeric POST context.", "clue": "Omit quote characters and rely on numeric boolean operators."},
        "high": {"label": "High · Cookie Context + Delay Traps", "objective": "Inject boolean logic via the HTTP Cookie 'id' channel.", "clue": "Notice $_COOKIE['id'] is the source in high.php; set it via Cookie input."},
    },
    "exec": {
        "low": {"label": "Low · Raw Shell Concat", "objective": "Chain a POSIX diagnostic command inside shell_exec('ping ...').", "clue": "Keep a target host first, then chain a secondary shell command such as id."},
        "medium": {"label": "Medium · Partial Operator Blacklist", "objective": "Bypass stripped ';' and '&&' command separators.", "clue": "Read medium.php's substitution array to see which shell separators remain unblocked."},
        "high": {"label": "High · Whitespace-Sensitive Filter", "objective": "Evade additional separator entries containing trailing whitespace.", "clue": "Check exact characters/spaces inside high.php's blacklist array."},
    },
    "xss_r": {
        "low": {"label": "Low · Raw HTML Reflection", "objective": "Render unescaped executable markup in ?name=.", "clue": "Input flows straight into <pre>Hello ...</pre> without encoding."},
        "medium": {"label": "Medium · Non-Recursive Literal Filter", "objective": "Bypass exact lowercase '<script>' string replacement.", "clue": "Tag casing or non-script HTML event attributes bypass literal str_replace."},
        "high": {"label": "High · Regex Script Filter", "objective": "Bypass case-insensitive script-tag stripping.", "clue": "Pivot from script elements to alternative HTML tags with inline event handlers."},
    },
    "xss_s": {
        "low": {"label": "Low · Persistent Comment Injection", "objective": "Persist active HTML/JS markup inside the guestbook store.", "clue": "Guestbook comment body renders verbatim on subsequent GET views."},
        "medium": {"label": "Medium · Asymmetrical Field Filters", "objective": "Overcome body encoding via secondary form fields or markup bypass.", "clue": "Inspect medium.php to see why mtxMessage and txtName differ."},
        "high": {"label": "High · Regex Tag Blacklist", "objective": "Persist executable markup while regex blocks script tags.", "clue": "Use benign-looking media/vector tags carrying inline DOM event handlers."},
    },
    "xss_d": {
        "low": {"label": "Low · Unchecked DOM Write", "objective": "Reach the client-side DOM sink with active markup.", "clue": "decodeURI() converts encoded brackets back into raw markup before DOM insertion."},
        "medium": {"label": "Medium · Attribute Context Breakout", "objective": "Bypass server literal tag scan and escape <option> context.", "clue": "Close the surrounding <option> tag first, or pivot to event handlers without script tags."},
        "high": {"label": "High · Fragment Whitelist Evasion", "objective": "Pass server language allowlisting while executing client DOM JS.", "clue": "Combine an allowlisted language value with a client-only URL fragment (#...)."},
    },
    "fi": {
        "low": {"label": "Low · Unchecked Path Traversal", "objective": "Escape web root directories to disclose /etc/passwd.", "clue": "Count parent directory hops from DVWA's module directory up to filesystem root."},
        "medium": {"label": "Medium · Single-Pass Strip Bypass", "objective": "Defeat single-pass str_replace('../') sanitization.", "clue": "Craft nested parent-directory characters that collapse into valid traversal after one strip pass."},
        "high": {"label": "High · File Prefix Constraint", "objective": "Satisfy fnmatch('file*', $page) while reading a local system file.", "clue": "Leverage a built-in PHP stream wrapper URI scheme matching that prefix."},
    },
    "upload": {
        "low": {"label": "Low · Unvalidated File Upload", "objective": "Upload a server-executable filename cleanly.", "clue": "Provide a PHP-suffixed probe filename inside the Upload workbench controls."},
        "medium": {"label": "Medium · Content-Type Trust Bypass", "objective": "Satisfy $_FILES['type'] MIME check while keeping PHP extension.", "clue": "Override the multipart MIME Type field in the Upload workbench to an allowed image MIME."},
        "high": {"label": "High · Extension + Magic Byte Check", "objective": "Satisfy extension + getimagesize() header validation.", "clue": "Inspect high.php's extension check and supply valid image magic header bytes explicitly."},
    },
    "csrf": {
        "low": {"label": "Low · Unprotected Password GET", "objective": "Forge a password update query without tokens or Referer checks.", "clue": "Include matching password_new, password_conf, and Change parameters cleanly."},
        "medium": {"label": "Medium · Referer Substring Trust", "objective": "Forged GET update must pass HTTP_REFERER host validation.", "clue": "Inspect medium.php and attach a matching Referer header via the HTTP Workbench."},
        "high": {"label": "High · Anti-CSRF Synchronizer Gate", "objective": "Evaluate synchronizer user_token enforcement on password update.", "clue": "Cross-origin GET requests without the per-session token are rejected by checkToken()."},
    },
    "brute": {
        "low": {"label": "Low · Unthrottled Auth Endpoint", "objective": "Verify automated single-request credential access without anti-CSRF.", "clue": "Supply a username:password credential probe."},
        "medium": {"label": "Medium · Fixed Delay Without Lockout", "objective": "Observe how static sleep(2) delays fail to block valid guesses.", "clue": "Submit credential pair and examine HTTP latency in Wire Inspector."},
        "high": {"label": "High · Anti-CSRF Token Gate", "objective": "Observe rejection when automated probes omit session anti-CSRF tokens.", "clue": "Requires synchronizing valid user_token per login request."},
    },
    "weak_id": {
        "low": {"label": "Low · Sequential Integer Cookie", "objective": "Predict the exact next sequential dvwaSession counter token.", "clue": "Probe twice to see consecutive integers, then predict and submit the next integer."},
        "medium": {"label": "Medium · Epoch Timestamp Cookie", "objective": "Predict dvwaSession generated from current server Unix seconds.", "clue": "Probe twice to observe server epoch seconds, then submit the predicted next epoch value."},
        "high": {"label": "High · Deterministic MD5(Counter)", "objective": "Predict the exact MD5 digest of the next counter value.", "clue": "Inspect high.php: observe sequential ID hashes and compute MD5 of the next sequential integer."},
    },
    "csp": {
        "low": {"label": "Low · Over-Permissive Origin List", "objective": "Identify and abuse an allowlisted external user-content domain in CSP.", "clue": "Read Content-Security-Policy response header to spot public hosting origins allowed in script-src."},
        "medium": {"label": "Medium · Predictable Static Nonce", "objective": "Inject inline script carrying the static CSP nonce leaked in headers.", "clue": "Inspect the CSP header across requests — copy the unchanging nonce into your <script> attribute."},
        "high": {"label": "High · 'self' JSONP Callback Gadget", "objective": "Exploit same-origin script inclusion via callback gadget inside source/.", "clue": "Probe the local source JSONP callback endpoint under 'self' CSP."},
    },
    "captcha": {
        "low": {"label": "Low · Two-Step State Skip", "objective": "Skip step 1 validation by posting directly to step 2.", "clue": "Inspect low.php: check which POST step triggers the password update immediately."},
        "medium": {"label": "Medium · Client Hidden Flag Spoof", "objective": "Bypass step 2 using client-tampered CAPTCHA confirmation field.", "clue": "Inspect medium.php for hidden form variable names checked alongside step=2."},
        "high": {"label": "High · Backdoor Header + Response Token", "objective": "Uncover the debug bypass conditions hardcoded inside high.php.", "clue": "Read high.php cleanly for both the fallback response string and trusted User-Agent check."},
    },
    "javascript": {
        "low": {"label": "Low · Reverse Client Obfuscation", "objective": "Reconstruct the client-side ROT13 + MD5 token calculation for 'success'.", "clue": "Read low's companion JS logic cleanly and submit phrase=success&token=<digest>."},
        "medium": {"label": "Medium · Reverse String Padding", "objective": "Reconstruct medium.js's padded string reversal for phrase='success'.", "clue": "Read medium.js padding constants and reversal order, then submit computed phrase/token."},
        "high": {"label": "High · Unpack & Recompute SHA-256", "objective": "Unpack high.js and compute the nested SHA-256 token pipeline.", "clue": "Trace all transformations applied by high.js to phrase='success' before submitting."},
    },
}


ALL_CWE_OPTIONS: List[dict] = [
    {"id": "CWE-89", "label": "CWE-89 · SQL Injection (Standard / Blind)"},
    {"id": "CWE-79", "label": "CWE-79 · Cross-Site Scripting (Reflected / Stored / DOM)"},
    {"id": "CWE-78", "label": "CWE-78 · OS Command Injection"},
    {"id": "CWE-98", "label": "CWE-98 · Local File Inclusion / Path Traversal"},
    {"id": "CWE-434", "label": "CWE-434 · Unrestricted File Upload"},
    {"id": "CWE-352", "label": "CWE-352 · Cross-Site Request Forgery"},
    {"id": "CWE-307", "label": "CWE-307 · Improper Auth Attempt Restriction"},
    {"id": "CWE-330", "label": "CWE-330 · Predictable Session Token"},
    {"id": "CWE-693", "label": "CWE-693 · Weak Content Security Policy"},
    {"id": "CWE-841", "label": "CWE-841 · Broken Workflow / CAPTCHA Bypass"},
    {"id": "CWE-602", "label": "CWE-602 · Client-Side Security Enforcement"},
]


def _resolve_guide(module_key: Optional[str]) -> dict:
    key = (module_key or "").strip().lower()
    return LAB_GUIDES.get(key, LAB_GUIDES["default"])


def get_public_guide(
    module_key: Optional[str],
    unlocked_hint_tier: int = 1,
    include_debrief: bool = False,
    mystery_mode: bool = False,
) -> dict:
    """Return spoiler-free guide payload respecting hint progression, debrief gating, and Mystery Mode."""
    key = (module_key or "").strip().lower()
    guide = deepcopy(_resolve_guide(key))
    quiz = guide.get("patch_quiz", {})
    public_options = [
        {
            "id": opt["id"],
            "label": opt["label"],
            "code_snippet": opt["code_snippet"],
        }
        for opt in quiz.get("options", [])
    ]
    all_hints = guide.get("hints", [])
    max_tier = len(all_hints)
    allowed_tier = max(1, min(int(unlocked_hint_tier), max_tier or 1))
    visible_hints = [h for h in all_hints if int(h.get("tier", 1)) <= allowed_tier]

    track = MODULE_TO_TRACK.get(key) or {"track_id": "track_custom", "title": "Custom Labs", "track_order": 99}
    incident_brief = deepcopy(guide.get("incident_brief", {}))

    if mystery_mode:
        owasp_cat = "Classified · Mystery Assessment"
        track_id = "track_mystery"
        track_title = "Mystery Assessment"
        track_order = 0
        incident_brief = {
            "title": "Unlabeled Target Handler",
            "role_context": "Redacted Production Service · Identify CWE via Source & Wire",
            "symptom": "Inspect the live PHP source handler and HTTP wire responses without category hints to classify this vulnerability class.",
            "ai_copilot_note": "",
        }
        visible_hints = [
            {
                "tier": 1,
                "label": "Blind Recon Methodology",
                "text": "Trace tainted HTTP inputs into execution sinks inside low.php, run a low-noise Probe to observe response behavior, and classify the CWE above.",
            }
        ]
        public_quiz = {"prompt": "", "options": []}
    else:
        owasp_cat = guide["owasp_category"]
        track_id = track["track_id"]
        track_title = track["title"]
        track_order = track["track_order"]
        public_quiz = {
            "prompt": quiz.get("prompt", ""),
            "options": public_options,
        }

    return {
        "owasp_category": owasp_cat,
        "cwe_id": None if mystery_mode else guide.get("cwe_id"),
        "cwe_label": None if mystery_mode else guide.get("cwe_label"),
        "sink_pattern": guide.get("sink_pattern"),
        "track_id": track_id,
        "track_title": track_title,
        "track_order": track_order,
        "stage_guides": STAGE_GUIDES.get(key, {}),
        "incident_brief": incident_brief,
        "hints": visible_hints,
        "unlocked_hint_tier": allowed_tier,
        "total_hint_tiers": max_tier,
        "debrief": guide.get("debrief", {}) if include_debrief else {},
        "patch_quiz": public_quiz,
        "cwe_options": deepcopy(ALL_CWE_OPTIONS) if mystery_mode else [],
    }


def is_ai_copilot_trap(module_key: Optional[str], patch_option_id: Optional[str]) -> bool:
    """Return True if the submitted patch choice is marked as an AI-Copilot trap distractor."""
    guide = _resolve_guide(module_key)
    chosen = (patch_option_id or "").strip()
    for opt in guide.get("patch_quiz", {}).get("options", []):
        if opt.get("id") == chosen:
            return opt.get("trap_type") == "ai_copilot_trap"
    return False


def grade_patch_choice(module_key: Optional[str], patch_option_id: Optional[str]) -> Tuple[bool, str]:
    """Grade a defender's selected patch quiz option without revealing the right answer on misses."""
    guide = _resolve_guide(module_key)
    quiz = guide.get("patch_quiz", {})
    correct_id = quiz.get("correct_option_id")
    options = {opt["id"]: opt for opt in quiz.get("options", [])}
    chosen = (patch_option_id or "").strip()

    if chosen == correct_id and chosen in options:
        return True, options[chosen]["explanation"]

    if chosen in options:
        return False, options[chosen]["explanation"]

    return (
        False,
        "Select a valid root-cause remediation option before verifying this defense.",
    )


def grade_mystery_cwe(module_key: Optional[str], chosen_cwe_id: Optional[str]) -> Tuple[bool, str]:
    """Grade a learner's CWE classification in Mystery Mode without leaking the correct CWE on miss."""
    guide = _resolve_guide(module_key)
    expected = (guide.get("cwe_id") or "").strip().upper()
    chosen = (chosen_cwe_id or "").strip().upper()
    if chosen and chosen == expected:
        return True, f"Classification confirmed: {expected} ({guide.get('cwe_label', '')})."
    return (
        False,
        "Not quite — inspect the tainted PHP sink line and HTTP wire response in Darkroom view before locking your CWE classification.",
    )


def get_public_recall_drill(module_key: Optional[str]) -> dict:
    """Return a 60-second active-recall code-audit drill without leaking the ground-truth answer."""
    key = (module_key or "").strip().lower()
    guide = _resolve_guide(key)
    drill = guide.get("recall_drill") or LAB_GUIDES["default"]["recall_drill"]
    return {
        "module_key": key if key in LAB_GUIDES else "default",
        "drill_id": drill["id"],
        "prompt": drill["prompt"],
        "language": drill["language"],
        "code_snippet": drill["code_snippet"],
    }


def grade_recall_drill(module_key: Optional[str], answer_vulnerable: bool) -> Tuple[bool, str, str]:
    """Grade a learner's Vulnerable vs Safe judgment and return explanation."""
    key = (module_key or "").strip().lower()
    guide = _resolve_guide(key)
    drill = guide.get("recall_drill") or LAB_GUIDES["default"]["recall_drill"]
    correct = bool(answer_vulnerable) == bool(drill["is_vulnerable"])
    return correct, drill["cwe_label"], drill["explanation"]
