import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle,
  Code,
  Flask,
  ShieldCheck,
} from '@phosphor-icons/react';
import { Badge, Button, Modal } from '../ui/primitives';

const DOJO_STEPS = [
  {
    id: 'locate',
    badge: 'Step 1 of 3 · Blind Source Audit',
    title: 'Trace Tainted Input to Its Execution Sink',
    icon: Code,
    summary:
      'Instead of memorizing cheat sheets, start every module by reading the real PHP handler in the Darkroom terminal on the right.',
    walkthrough:
      'Look for where an untrusted HTTP source ($_GET, $_POST, $_COOKIE, $_FILES) enters an unsafe sink (mysqli_query, echo, shell_exec, include, setcookie) and click that exact line to unlock Sink telemetry.',
    sampleCode:
      "$id = $_GET['id']; // Source: untrusted user input\n$q = \"SELECT first_name FROM users WHERE user_id = '$id'\"; // Click sink line\n$res = mysqli_query($conn, $q); // <-- Sink executed",
  },
  {
    id: 'probe',
    badge: 'Step 2 of 3 · Probe -> Predict -> Execute',
    title: 'Use the HTTP Workbench Before Submitting Exploits',
    icon: Flask,
    summary:
      'Real security engineers send low-noise probes first to see how filters react, compare response sizes, and inspect HTTP headers.',
    walkthrough:
      'Use Probe (No Score) to inspect status codes, Content-Security-Policy headers, or dvwaSession cookie patterns in Wire Inspector, read Diagnostic Tutor questions on misses, and compare medium.php diffs before submitting your exploit.',
    sampleCode:
      'PROBE 1 -> HTTP 200 · 4,812 B · Quote escaped in medium.php\nDIFF    -> medium.php dropped single quotes around $id\nSUBMIT  -> HTTP 200 · 5,190 B · Multi-row dump verified',
  },
  {
    id: 'verify',
    badge: 'Step 3 of 3 · Root-Cause Defense & Mystery Mode',
    title: 'Prove Patches Against Multi-Tier + Live Red Team Attacks',
    icon: ShieldCheck,
    summary:
      'As Defender, quick blocklists look safe against naive tests but shatter against medium bypasses and real cohort exploits.',
    walkthrough:
      'Locate the vulnerable PHP line, pass the Root-Cause Patch Audit (watch out for AI-Copilot blacklist traps), and watch DVWA replay Low, Medium Bypass, High Evasion, and live cohort exploits. Ready for an unguided exam? Toggle Mystery Mode in Lab Studio!',
    sampleCode:
      '[low_baseline]   BLOCKED on medium\n[medium_bypass]  BREACHED on medium  <-- Why blocklists fail\n[all vectors]    NEUTRALIZED on impossible + Prepared SQL',
  },
];

export default function OnboardingDojoModal({ open, onClose, onLaunchFirstLab }) {
  const [stepIdx, setStepIdx] = useState(0);
  const current = DOJO_STEPS[stepIdx] || DOJO_STEPS[0];
  const Icon = current.icon;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Module 00 · CyberForge Workbench Orientation"
      description="Master how CyberForge teaches white-box AppSec in 3 short steps before entering live tracks."
      maxWidth="max-w-2xl"
      footer={
        <div className="flex items-center justify-between w-full gap-2 flex-wrap">
          <div className="flex items-center gap-1.5">
            {DOJO_STEPS.map((st, idx) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setStepIdx(idx)}
                aria-label={`Go to orientation step ${idx + 1}`}
                className={[
                  'h-2 rounded-full transition-all',
                  idx === stepIdx ? 'w-7 bg-[#111317]' : 'w-2.5 bg-[#111317]/25',
                ].join(' ')}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            {stepIdx > 0 && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
              >
                <ArrowLeft className="w-4 h-4" weight="bold" />
                <span>Previous</span>
              </Button>
            )}
            {stepIdx < DOJO_STEPS.length - 1 ? (
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => setStepIdx((i) => Math.min(DOJO_STEPS.length - 1, i + 1))}
              >
                <span>Next Step</span>
                <ArrowRight className="w-4 h-4" weight="bold" />
              </Button>
            ) : (
              <Button
                type="button"
                variant="attacker"
                size="sm"
                onClick={() => {
                  onClose?.();
                  onLaunchFirstLab?.();
                }}
              >
                <CheckCircle className="w-4 h-4" weight="bold" />
                <span>Enter Track I Target</span>
              </Button>
            )}
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <Badge variant="amber">{current.badge}</Badge>
          <span className="text-xs font-mono text-[#4B5260]">~3 min Dojo Orientation</span>
        </div>

        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-md bg-[#EAE4D7] border border-[#111317]/20 flex items-center justify-center shrink-0">
            <Icon className="w-5 h-5 text-[#111317]" weight="bold" />
          </div>
          <div className="space-y-1.5">
            <h3 className="text-lg font-bold text-[#111317]">{current.title}</h3>
            <p className="text-[14px] text-[#1C1F26] leading-relaxed">{current.summary}</p>
          </div>
        </div>

        <div className="p-3.5 rounded-lg bg-[#EAE4D7]/55 border border-[#111317]/15 text-[14px] text-[#1C1F26] leading-relaxed">
          {current.walkthrough}
        </div>

        <pre className="cf-darkroom p-3.5 rounded-lg bg-[#0E1014] border border-[#111317] font-mono text-[13px] text-[#ECEFF4] whitespace-pre-wrap">
          {current.sampleCode}
        </pre>
      </div>
    </Modal>
  );
}
