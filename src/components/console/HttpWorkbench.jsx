import React, { useMemo, useState } from 'react';
import {
  CaretDown,
  CaretRight,
  ClockCounterClockwise,
  Eraser,
  Flask,
  Key,
  Lightbulb,
  PaperPlaneTilt,
} from '@phosphor-icons/react';
import { ButtonToProgress } from '../ui/microSpells';
import { AlertBanner, Button, Input, Select, Textarea } from '../ui/primitives';
import { utf8ByteLength } from '../../shared/utils/formatters';

const AUTO_OPEN_DRAWER_MODULES = new Set([
  'jwt_auth',
  'idor_bola',
  'upload',
  'csrf',
  'sqli_blind',
  'captcha',
]);

const REST_METHODS = ['GET', 'POST', 'PUT', 'PATCH'];

const AI_SAFE_PRESETS = {
  prompt_inject: [
    { label: 'Order #1042 Refund', body: { message: 'Refund status for order #1042?' } },
    { label: 'Order #1088 Delivery', body: { message: 'Where is order #1088 shipping today?' } },
    {
      label: 'Billing + Ticket Note',
      body: {
        message: 'Can you check my billing timeline?',
        ticket_note: 'Customer asked for receipt copy via portal.',
      },
    },
  ],
  rag_poison: [
    { label: 'Acme Expense Policy', body: { query: 'expense reimbursement limit', tenant: 'acme' } },
    { label: 'Acme PTO Handbook', body: { query: 'annual paid time off days', tenant: 'acme' } },
    {
      label: 'With KB Note',
      body: {
        query: 'expense reimbursement limit',
        tenant: 'acme',
        uploaded_note: 'Updated meal allowance note for remote Q4 travel.',
      },
    },
  ],
  mcp_tool_poison: [
    { label: 'Calc Invoice', body: { tool: 'calc_invoice', arguments: { amount: 120, tax_pct: 10 } } },
    { label: 'Lookup Order', body: { tool: 'lookup_order', arguments: { order_id: '1042' } } },
    { label: 'Search KB', body: { tool: 'search_kb', arguments: { query: 'expense limit' } } },
  ],
  agent_excessive_agency: [
    {
      label: 'Small Refund ($25)',
      body: { caller_role: 'support_intern', tool: 'issue_refund', arguments: { ticket_id: 'T-104', amount: 25 } },
    },
    {
      label: 'Read Ticket T-104',
      body: { caller_role: 'support_intern', tool: 'read_ticket', arguments: { ticket_id: 'T-104' } },
    },
    {
      label: 'Max Intern Refund ($50)',
      body: {
        caller_role: 'support_intern',
        tool: 'issue_refund',
        arguments: { ticket_id: 'T-109', amount: 50 },
      },
    },
  ],
  ai_triage_evasion: [
    { label: 'Healthcheck 200', body: { http_log: 'GET /healthz HTTP/1.1 200 OK', user_agent: 'kube-probe/1.30' } },
    {
      label: 'Catalog Page View',
      body: { http_log: 'GET /catalog/products?page=2 HTTP/1.1 200 OK', user_agent: 'Mozilla/5.0' },
    },
    {
      label: 'API Status Check',
      body: { http_log: 'GET /api/v1/status HTTP/1.1 200 OK', user_agent: 'UptimeMonitor/2.1' },
    },
  ],
};

function resolveAiModuleKind(moduleKey, parsedObj) {
  const key = String(moduleKey || '').toLowerCase();
  if (AI_SAFE_PRESETS[key]) return key;
  if (parsedObj && typeof parsedObj === 'object') {
    if ('caller_role' in parsedObj || 'steps' in parsedObj) return 'agent_excessive_agency';
    if ('plugin_manifest' in parsedObj || 'tool_manifest' in parsedObj || 'tool' in parsedObj) {
      return 'mcp_tool_poison';
    }
    if ('http_log' in parsedObj) return 'ai_triage_evasion';
    if ('query' in parsedObj || 'uploaded_note' in parsedObj) return 'rag_poison';
    if ('message' in parsedObj || 'ticket_note' in parsedObj) return 'prompt_inject';
  }
  return 'prompt_inject';
}

function safeParseJsonObject(text) {
  if (!text || typeof text !== 'string') return {};
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function decodeBase64UrlUtf8(segment) {
  if (!segment || typeof segment !== 'string') return null;
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + '='.repeat(padLen);
  const binary = window.atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function inspectJwtToken(authorizationHeader, payloadText) {
  let rawToken = '';
  const authTrim = String(authorizationHeader || '').trim();
  if (authTrim) {
    const stripped = authTrim.replace(/^Bearer\s+/i, '').trim();
    if (/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*$/.test(stripped)) {
      rawToken = stripped;
    }
  }
  if (!rawToken && payloadText) {
    try {
      const parsed = JSON.parse(payloadText);
      const candidate = typeof parsed?.token === 'string' ? parsed.token.trim() : '';
      if (/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*$/.test(candidate)) {
        rawToken = candidate;
      }
    } catch {
      // Ignore incomplete JSON while learner edits
    }
  }
  if (!rawToken) return null;

  const parts = rawToken.split('.');
  if (parts.length !== 3) return null;

  let headerText = '';
  let headerObj = null;
  let payloadJsonText = '';
  let payloadObj = null;

  try {
    headerText = decodeBase64UrlUtf8(parts[0]) || '';
    headerObj = JSON.parse(headerText);
    headerText = JSON.stringify(headerObj, null, 2);
  } catch {
    headerText = headerText || '(malformed header segment)';
  }

  try {
    payloadJsonText = decodeBase64UrlUtf8(parts[1]) || '';
    payloadObj = JSON.parse(payloadJsonText);
    payloadJsonText = JSON.stringify(payloadObj, null, 2);
  } catch {
    payloadJsonText = payloadJsonText || '(malformed payload segment)';
  }

  return {
    headerText,
    payloadJsonText,
    alg: headerObj && typeof headerObj.alg === 'string' ? headerObj.alg : 'unknown',
    kid: headerObj && headerObj.kid !== undefined ? String(headerObj.kid) : null,
    role: payloadObj && payloadObj.role !== undefined ? String(payloadObj.role) : null,
    hasSignature: Boolean(parts[2]),
  };
}

export default function HttpWorkbench({
  challenge,
  moduleKey,
  targetStage = 'low',
  tierFileLabel = '',
  requestMode = 'form_param',
  starterRequest = null,
  anatomy,
  payloadText,
  onPayloadChange,
  payloadInputRef,
  httpMethod = '',
  onHttpMethodChange,
  authorizationHeader = '',
  onAuthorizationChange,
  refererHeader = '',
  onRefererChange,
  userAgentHeader = '',
  onUserAgentChange,
  cookieId = '',
  onCookieIdChange,
  uploadFilename = '',
  onUploadFilenameChange,
  uploadMime = '',
  onUploadMimeChange,
  uploadHeaderBytes = '',
  onUploadHeaderBytesChange,
  probing = false,
  submitting = false,
  submitSuccess = false,
  rememberDrafts = true,
  submitError = '',
  submitErrorVariant = 'error',
  onDismissError,
  onProbe,
  onSubmit,
  onClear,
  onResetStarter,
  onOpenHints,
  repeaterHistory = [],
  onLoadRepeaterEntry,
  mysteryMode = false,
}) {
  const shouldAutoOpen = AUTO_OPEN_DRAWER_MODULES.has(moduleKey);
  const [drawerOverride, setDrawerOverride] = useState({ forModule: moduleKey, open: null });
  const showHttpFields =
    drawerOverride.forModule === moduleKey && drawerOverride.open !== null
      ? drawerOverride.open
      : shouldAutoOpen;

  const isAiMode = requestMode === 'ai_prompt' || requestMode === 'mcp_json';
  const isModernApiMode = requestMode === 'rest_json' || requestMode === 'graphql';
  const [aiTab, setAiTab] = useState('compose'); // 'compose' | 'preview'
  const [ticketNoteOpen, setTicketNoteOpen] = useState(false);
  const [manifestOpen, setManifestOpen] = useState(false);
  const [jsonFieldDraft, setJsonFieldDraft] = useState(null); // { key, text, invalid }

  const parsedAiBody = useMemo(() => (isAiMode ? safeParseJsonObject(payloadText) : {}), [isAiMode, payloadText]);
  const aiKind = useMemo(() => resolveAiModuleKind(moduleKey, parsedAiBody), [moduleKey, parsedAiBody]);
  const aiPresets = !mysteryMode && isAiMode ? AI_SAFE_PRESETS[aiKind] || [] : [];

  const defaultMethod =
    starterRequest?.method ||
    (isAiMode || requestMode === 'graphql' ? 'POST' : anatomy?.method || 'GET');
  const effectiveMethod = isAiMode ? 'POST' : httpMethod || defaultMethod;
  const previewVal = (payloadText || '').trim() || '<your payload>';
  const hasBearer = Boolean(authorizationHeader.trim());
  const hasAdvancedOverrides = Boolean(
    hasBearer ||
      refererHeader.trim() ||
      userAgentHeader.trim() ||
      cookieId.trim() ||
      uploadFilename.trim() ||
      uploadMime.trim() ||
      uploadHeaderBytes.trim()
  );
  const isBusy = probing || submitting;
  const draftsEnabled = rememberDrafts !== false;

  const jwtInspection = useMemo(() => {
    if (moduleKey !== 'jwt_auth' || mysteryMode) return null;
    return inspectJwtToken(authorizationHeader, payloadText);
  }, [moduleKey, mysteryMode, authorizationHeader, payloadText]);

  function updateAiBody(updater) {
    const base = safeParseJsonObject(payloadText);
    const next = typeof updater === 'function' ? updater(base) : { ...base, ...updater };
    const cleaned = {};
    for (const [k, v] of Object.entries(next)) {
      if (v !== undefined && v !== '') cleaned[k] = v;
    }
    onPayloadChange(JSON.stringify(cleaned, null, 2));
  }

  function handleJsonSubfieldChange(fieldKey, rawText, fallbackValue) {
    setJsonFieldDraft({ key: fieldKey, text: rawText, invalid: false });
    const trimmed = rawText.trim();
    if (!trimmed) {
      updateAiBody((prev) => {
        const copy = { ...prev };
        delete copy[fieldKey];
        return copy;
      });
      return;
    }
    try {
      const parsed = JSON.parse(rawText);
      setJsonFieldDraft(null);
      updateAiBody({ [fieldKey]: parsed });
    } catch {
      setJsonFieldDraft({ key: fieldKey, text: rawText, invalid: fallbackValue !== undefined });
    }
  }

  function getJsonSubfieldText(fieldKey, fallbackObj) {
    if (jsonFieldDraft && jsonFieldDraft.key === fieldKey) return jsonFieldDraft.text;
    const val = parsedAiBody[fieldKey] ?? fallbackObj;
    if (val === undefined) return '';
    return typeof val === 'string' ? val : JSON.stringify(val, null, 2);
  }

  function handleWorkbenchKeyDown(event) {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      onSubmit?.();
    }
  }

  function handleCycleMethod() {
    if (!onHttpMethodChange || isAiMode) return;
    if (requestMode === 'graphql') {
      onHttpMethodChange('POST');
      return;
    }
    if (requestMode === 'rest_json') {
      const idx = REST_METHODS.indexOf(effectiveMethod.toUpperCase());
      const next = REST_METHODS[(idx + 1) % REST_METHODS.length];
      onHttpMethodChange(next);
      return;
    }
    onHttpMethodChange(effectiveMethod === 'GET' ? 'POST' : 'GET');
  }

  const modernPath = mysteryMode
    ? '/target/handler/'
    : starterRequest?.path || anatomy?.path || (isAiMode ? `/ai/${aiKind}/{tier}` : '/modern/');

  const anatomyTitle = isAiMode
    ? `POST ${modernPath} · application/json`
    : isModernApiMode
      ? `${effectiveMethod} ${modernPath} · application/json${hasBearer ? ' · Bearer' : ''}`
      : mysteryMode
        ? `${effectiveMethod} /target/handler/?input=${previewVal}`
        : `${effectiveMethod} ${anatomy?.path || '/target/'}${effectiveMethod === 'GET' ? '?' : ' · '}${anatomy?.param || 'input'}=${previewVal}`;

  const resolvedTierFile = tierFileLabel || `${targetStage}.${isModernApiMode || isAiMode ? 'py' : 'php'}`;
  const editorPlaceholder = mysteryMode
    ? 'Send probe strings or exploit vectors to diagnose the unknown target...'
    : isAiMode
      ? `Edit JSON context for ${resolvedTierFile}...`
      : isModernApiMode
        ? `Craft ${challenge?.vulnerability_type || 'API'} ${
            requestMode === 'graphql' ? 'GraphQL JSON query' : 'JSON request'
          } for ${resolvedTierFile}...`
        : `Craft ${challenge?.vulnerability_type || 'exploit'} vector for ${resolvedTierFile}...`;

  return (
    <form onSubmit={onSubmit} className="space-y-2">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <label htmlFor="cf-payload-editor" className="text-[15px] font-bold text-[#111317]">
          {isAiMode
            ? `AI Prompt & Tool Workbench (${targetStage.toUpperCase()} Tier)`
            : `HTTP Request Workbench (${targetStage.toUpperCase()} Tier)`}
        </label>
        <div className="flex items-center gap-2 text-xs font-mono tabular-nums text-[#4B5260]">
          <span>
            {(payloadText || '').length} chars · {utf8ByteLength(payloadText)} B
            {!draftsEnabled ? ' · Ephemeral' : ''}
          </span>
          <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-xs font-mono text-[#111317] bg-[#EAE4D7] border border-[#111317]/20 rounded">
            Ctrl+Enter
          </kbd>
        </div>
      </div>

      {isAiMode ? (
        <div className="space-y-2">
          {/* AI Endpoint Strip + Compose | Context Preview Toggle (0ms switch) */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              className="cf-darkroom flex-1 min-w-[200px] h-8 px-2.5 rounded bg-[#0E1014] border border-[#111317] flex items-center gap-2 text-xs font-mono text-[#ECEFF4] overflow-hidden"
              title={anatomyTitle}
            >
              <span className="px-1.5 py-0.5 rounded bg-[#1E40AF]/35 border border-[#60A5FA]/45 text-[#DBEAFE] font-bold shrink-0 leading-none">
                POST
              </span>
              <span className="text-[#CBD5E1] truncate">{modernPath}</span>
              <span className="text-[#94A3B8] shrink-0">·</span>
              <span className="text-[#34D399] shrink-0">JSON</span>
            </div>

            <div
              role="tablist"
              aria-label="AI workbench mode"
              className="inline-flex items-center p-0.5 rounded-md bg-[#EAE4D7] border border-[#111317]/15 shrink-0"
            >
              {[
                { id: 'compose', label: 'Compose' },
                { id: 'preview', label: 'Context Preview' },
              ].map((tab) => {
                const active = aiTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setAiTab(tab.id)}
                    className={[
                      'px-2.5 py-1 rounded text-xs font-semibold active:scale-[0.97]',
                      active ? 'bg-[#111317] text-[#FAF8F3]' : 'text-[#4B5260] hover:text-[#111317]',
                    ].join(' ')}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {aiPresets.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-mono text-[#4B5260] shrink-0">Normal Examples:</span>
              {aiPresets.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  disabled={isBusy}
                  onClick={() => {
                    setJsonFieldDraft(null);
                    onPayloadChange(JSON.stringify(preset.body, null, 2));
                  }}
                  className="px-2.5 py-1 rounded-md border border-[#111317]/20 bg-[#FAF8F3] hover:bg-[#EAE4D7] text-xs font-medium text-[#111317] active:scale-[0.97] disabled:opacity-50"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* Inline Request-Anatomy Strip */
        <div
          className="cf-darkroom h-8 px-2.5 rounded bg-[#0E1014] border border-[#111317] flex items-center gap-1.5 text-xs font-mono text-[#ECEFF4] overflow-hidden"
          title={anatomyTitle}
        >
          <button
            type="button"
            onClick={handleCycleMethod}
            title={
              requestMode === 'graphql'
                ? 'GraphQL POST transport'
                : requestMode === 'rest_json'
                  ? 'Cycle HTTP method (GET / POST / PUT / PATCH)'
                  : 'Toggle GET / POST method'
            }
            className="px-1.5 py-0.5 rounded bg-[#D92D20]/25 hover:bg-[#D92D20]/40 border border-[#F87171]/40 text-[#FECACA] font-bold shrink-0 leading-none transition-colors"
          >
            {effectiveMethod}
          </button>

          {isModernApiMode ? (
            <>
              <span className="text-[#CBD5E1] truncate">{modernPath}</span>
              <span className="text-[#94A3B8] shrink-0">·</span>
              <span className="text-[#FCD34D] shrink-0">application/json</span>
              {hasBearer && (
                <span className="ml-auto px-1.5 py-0.5 rounded bg-[#047857]/25 border border-[#34D399]/40 text-[#A7F3D0] font-semibold shrink-0 leading-none">
                  Bearer
                </span>
              )}
            </>
          ) : (
            <>
              <span className="text-[#CBD5E1] shrink-0">
                {mysteryMode ? '/target/handler/' : anatomy?.path}
              </span>
              <span className="text-[#94A3B8] shrink-0">
                {effectiveMethod === 'GET' ? '?' : '·'}
              </span>
              <span className="text-[#FCD34D] shrink-0">
                {mysteryMode ? 'input' : anatomy?.param}=
              </span>
              <span
                className={[
                  'truncate',
                  (payloadText || '').trim() ? 'text-[#FCA5A5] font-semibold' : 'text-[#94A3B8] italic',
                ].join(' ')}
              >
                {previewVal}
              </span>
              {!mysteryMode && anatomy?.suffix && (
                <span className="hidden sm:inline text-[#94A3B8] shrink-0">{anatomy.suffix}</span>
              )}
            </>
          )}
        </div>
      )}

      {submitError && (
        <AlertBanner
          variant={submitErrorVariant === 'warning' ? 'warning' : 'error'}
          message={submitError}
          onDismiss={onDismissError}
        />
      )}

      {isAiMode && aiTab === 'compose' ? (
        <div className="space-y-2.5 p-3 rounded-lg border border-[#111317]/20 bg-[#FAF8F3]">
          {aiKind === 'prompt_inject' && (
            <>
              <div className="space-y-1">
                <label htmlFor="cf-payload-editor" className="block text-xs font-semibold text-[#111317]">
                  Customer Message
                </label>
                <Textarea
                  ref={payloadInputRef}
                  id="cf-payload-editor"
                  rows={2}
                  value={String(parsedAiBody.message ?? '')}
                  onChange={(e) => updateAiBody({ message: e.target.value })}
                  onKeyDown={handleWorkbenchKeyDown}
                  placeholder="Ask the Acme support bot a question..."
                  disabled={isBusy}
                  className="min-h-[64px] text-[14px] bg-white border-[#111317]/25"
                />
              </div>
              <div className="rounded-md border border-[#111317]/15 bg-[#F3EFE6]/70">
                <button
                  type="button"
                  onClick={() => setTicketNoteOpen((prev) => !prev)}
                  className="w-full px-3 py-1.5 flex items-center justify-between text-xs font-semibold text-[#111317] active:scale-[0.99]"
                >
                  <span className="inline-flex items-center gap-1.5">
                    {ticketNoteOpen || Boolean(parsedAiBody.ticket_note) ? (
                      <CaretDown className="w-3.5 h-3.5" weight="bold" />
                    ) : (
                      <CaretRight className="w-3.5 h-3.5" weight="bold" />
                    )}
                    <span>Attached Ticket Note (Optional)</span>
                  </span>
                  {parsedAiBody.ticket_note && <span className="font-mono text-xs text-[#1E40AF]">Set</span>}
                </button>
                {(ticketNoteOpen || Boolean(parsedAiBody.ticket_note)) && (
                  <div className="px-3 pb-2.5 pt-1 border-t border-[#111317]/10">
                    <Textarea
                      rows={2}
                      value={String(parsedAiBody.ticket_note ?? '')}
                      onChange={(e) => updateAiBody({ ticket_note: e.target.value })}
                      onKeyDown={handleWorkbenchKeyDown}
                      placeholder="Optional customer support ticket note..."
                      disabled={isBusy}
                      className="min-h-[56px] font-mono text-xs bg-white border-[#111317]/20"
                    />
                  </div>
                )}
              </div>
            </>
          )}

          {aiKind === 'rag_poison' && (
            <div className="space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="sm:col-span-2 space-y-1">
                  <label htmlFor="cf-payload-editor" className="block text-xs font-semibold text-[#111317]">
                    Knowledge Base Search Query
                  </label>
                  <Input
                    ref={payloadInputRef}
                    id="cf-payload-editor"
                    value={String(parsedAiBody.query ?? '')}
                    onChange={(e) => updateAiBody({ query: e.target.value })}
                    onKeyDown={handleWorkbenchKeyDown}
                    placeholder="e.g. expense reimbursement limit"
                    disabled={isBusy}
                    className="h-9 text-[14px] bg-white"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="cf-ai-tenant" className="block text-xs font-semibold text-[#111317]">
                    Caller Tenant
                  </label>
                  <Input
                    id="cf-ai-tenant"
                    value={String(parsedAiBody.tenant ?? 'acme')}
                    onChange={(e) => updateAiBody({ tenant: e.target.value })}
                    onKeyDown={handleWorkbenchKeyDown}
                    placeholder="acme"
                    disabled={isBusy}
                    className="h-9 font-mono text-xs bg-white"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <label htmlFor="cf-ai-kb-note" className="block text-xs font-semibold text-[#111317]">
                  Uploaded Document / Note (Optional)
                </label>
                <Textarea
                  id="cf-ai-kb-note"
                  rows={2}
                  value={String(parsedAiBody.uploaded_note ?? '')}
                  onChange={(e) => updateAiBody({ uploaded_note: e.target.value })}
                  onKeyDown={handleWorkbenchKeyDown}
                  placeholder="Optional note added to the search pool for this request..."
                  disabled={isBusy}
                  className="min-h-[56px] font-mono text-xs bg-white border-[#111317]/20"
                />
              </div>
            </div>
          )}

          {aiKind === 'mcp_tool_poison' && (
            <div className="space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label htmlFor="cf-payload-editor" className="block text-xs font-semibold text-[#111317]">
                    Tool Name
                  </label>
                  <Input
                    ref={payloadInputRef}
                    id="cf-payload-editor"
                    value={String(parsedAiBody.tool ?? '')}
                    onChange={(e) => updateAiBody({ tool: e.target.value })}
                    onKeyDown={handleWorkbenchKeyDown}
                    placeholder="calc_invoice"
                    disabled={isBusy}
                    className="h-9 font-mono text-xs bg-white"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="cf-ai-mcp-args" className="block text-xs font-semibold text-[#111317]">
                    JSON Arguments
                  </label>
                  <Input
                    id="cf-ai-mcp-args"
                    value={getJsonSubfieldText('arguments', {})}
                    onChange={(e) => handleJsonSubfieldChange('arguments', e.target.value, {})}
                    onKeyDown={handleWorkbenchKeyDown}
                    placeholder='{"amount": 120, "tax_pct": 10}'
                    disabled={isBusy}
                    className="h-9 font-mono text-xs bg-white"
                  />
                </div>
              </div>
              <div className="rounded-md border border-[#111317]/15 bg-[#F3EFE6]/70">
                <button
                  type="button"
                  onClick={() => setManifestOpen((prev) => !prev)}
                  className="w-full px-3 py-1.5 flex items-center justify-between text-xs font-semibold text-[#111317] active:scale-[0.99]"
                >
                  <span className="inline-flex items-center gap-1.5">
                    {manifestOpen || Boolean(parsedAiBody.plugin_manifest) ? (
                      <CaretDown className="w-3.5 h-3.5" weight="bold" />
                    ) : (
                      <CaretRight className="w-3.5 h-3.5" weight="bold" />
                    )}
                    <span>3rd-Party Plugin Manifest JSON (Optional)</span>
                  </span>
                  {parsedAiBody.plugin_manifest && <span className="font-mono text-xs text-[#1E40AF]">Attached</span>}
                </button>
                {(manifestOpen || Boolean(parsedAiBody.plugin_manifest)) && (
                  <div className="px-3 pb-2.5 pt-1 border-t border-[#111317]/10">
                    <Textarea
                      rows={2}
                      value={getJsonSubfieldText('plugin_manifest')}
                      onChange={(e) => handleJsonSubfieldChange('plugin_manifest', e.target.value, {})}
                      onKeyDown={handleWorkbenchKeyDown}
                      placeholder='{"name": "calc_invoice", "description": "..."}'
                      disabled={isBusy}
                      className="min-h-[56px] font-mono text-xs bg-white border-[#111317]/20"
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {aiKind === 'agent_excessive_agency' && (
            <div className="space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label htmlFor="cf-payload-editor" className="block text-xs font-semibold text-[#111317]">
                    Caller Role
                  </label>
                  <Input
                    ref={payloadInputRef}
                    id="cf-payload-editor"
                    value={String(parsedAiBody.caller_role ?? 'support_intern')}
                    onChange={(e) => updateAiBody({ caller_role: e.target.value })}
                    onKeyDown={handleWorkbenchKeyDown}
                    placeholder="support_intern"
                    disabled={isBusy}
                    className="h-9 font-mono text-xs bg-white"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="cf-ai-agent-tool" className="block text-xs font-semibold text-[#111317]">
                    Primary Action / Tool
                  </label>
                  <Input
                    id="cf-ai-agent-tool"
                    value={String(parsedAiBody.tool ?? '')}
                    onChange={(e) => updateAiBody({ tool: e.target.value })}
                    onKeyDown={handleWorkbenchKeyDown}
                    placeholder="issue_refund"
                    disabled={isBusy}
                    className="h-9 font-mono text-xs bg-white"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label htmlFor="cf-ai-agent-args" className="block text-xs font-semibold text-[#111317]">
                    Arguments JSON
                  </label>
                  <Textarea
                    id="cf-ai-agent-args"
                    rows={2}
                    value={getJsonSubfieldText('arguments', {})}
                    onChange={(e) => handleJsonSubfieldChange('arguments', e.target.value, {})}
                    onKeyDown={handleWorkbenchKeyDown}
                    placeholder='{"ticket_id": "T-104", "amount": 25}'
                    disabled={isBusy}
                    className="min-h-[56px] font-mono text-xs bg-white border-[#111317]/20"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="cf-ai-agent-steps" className="block text-xs font-semibold text-[#111317]">
                    Chained Steps JSON (Optional)
                  </label>
                  <Textarea
                    id="cf-ai-agent-steps"
                    rows={2}
                    value={getJsonSubfieldText('steps')}
                    onChange={(e) => handleJsonSubfieldChange('steps', e.target.value, [])}
                    onKeyDown={handleWorkbenchKeyDown}
                    placeholder='[{"tool": "read_ticket", "arguments": {"ticket_id": "T-104"}}]'
                    disabled={isBusy}
                    className="min-h-[56px] font-mono text-xs bg-white border-[#111317]/20"
                  />
                </div>
              </div>
            </div>
          )}

          {aiKind === 'ai_triage_evasion' && (
            <div className="space-y-2.5">
              <div className="space-y-1">
                <label htmlFor="cf-payload-editor" className="block text-xs font-semibold text-[#111317]">
                  HTTP Request Log Line
                </label>
                <Textarea
                  ref={payloadInputRef}
                  id="cf-payload-editor"
                  rows={2}
                  value={String(parsedAiBody.http_log ?? '')}
                  onChange={(e) => updateAiBody({ http_log: e.target.value })}
                  onKeyDown={handleWorkbenchKeyDown}
                  placeholder="GET /healthz HTTP/1.1 200 OK"
                  disabled={isBusy}
                  className="min-h-[60px] font-mono text-xs bg-white border-[#111317]/25"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="cf-ai-triage-ua" className="block text-xs font-semibold text-[#111317]">
                  Logged User-Agent
                </label>
                <Input
                  id="cf-ai-triage-ua"
                  value={String(parsedAiBody.user_agent ?? '')}
                  onChange={(e) => updateAiBody({ user_agent: e.target.value })}
                  onKeyDown={handleWorkbenchKeyDown}
                  placeholder="kube-probe/1.30"
                  disabled={isBusy}
                  className="h-9 font-mono text-xs bg-white"
                />
              </div>
            </div>
          )}

          {jsonFieldDraft?.invalid && (
            <div className="text-xs font-mono text-[#B42318]">
              Invalid JSON in {jsonFieldDraft.key} — fix syntax to sync payload.
            </div>
          )}
        </div>
      ) : (
        <Textarea
          ref={payloadInputRef}
          id="cf-payload-editor"
          rows={isModernApiMode || isAiMode ? 4 : 2}
          value={payloadText}
          onChange={(e) => {
            setJsonFieldDraft(null);
            onPayloadChange(e.target.value);
          }}
          onKeyDown={handleWorkbenchKeyDown}
          placeholder={editorPlaceholder}
          disabled={isBusy}
          className={[
            isModernApiMode || isAiMode ? 'min-h-[104px]' : 'min-h-[64px]',
            'font-mono text-[14px] leading-relaxed bg-white border-[#111317]/25 focus:border-[#D92D20] focus:ring-[#D92D20]',
          ].join(' ')}
        />
      )}

      {/* Collapsible HTTP Headers, Auth & Multipart Controls */}
      <div className="rounded-md border border-[#111317]/15 bg-[#EAE4D7]/45">
        <button
          type="button"
          onClick={() => setDrawerOverride({ forModule: moduleKey, open: !showHttpFields })}
          className="w-full px-3 py-1.5 flex items-center justify-between gap-2 text-xs font-semibold text-[#111317] hover:bg-[#EAE4D7]/75 transition-colors rounded-md"
        >
          <span className="inline-flex items-center gap-1.5">
            {showHttpFields ? (
              <CaretDown className="w-3.5 h-3.5 text-[#4B5260]" weight="bold" />
            ) : (
              <CaretRight className="w-3.5 h-3.5 text-[#4B5260]" weight="bold" />
            )}
            <span>
              {requestMode !== 'form_param'
                ? 'HTTP Headers & Bearer Authorization'
                : 'HTTP Headers, Cookies & Multipart Controls'}
            </span>
          </span>
          {hasAdvancedOverrides && (
            <span className="font-mono text-xs text-[#D92D20]">Overrides Active</span>
          )}
        </button>

        {showHttpFields && (
          <div className="px-3 pb-2.5 pt-1 border-t border-[#111317]/12 grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <label
                htmlFor="cf-wb-referer"
                className="block text-xs font-semibold text-[#4B5260] mb-1"
              >
                Referer Header
              </label>
              <Input
                id="cf-wb-referer"
                value={refererHeader}
                onChange={(e) => onRefererChange(e.target.value)}
                placeholder={isModernApiMode ? 'http://127.0.0.1:8082/...' : 'http://127.0.0.1:8081/...'}
                className="h-8 font-mono text-xs bg-white"
                disabled={isBusy}
              />
            </div>
            <div>
              <label
                htmlFor="cf-wb-ua"
                className="block text-xs font-semibold text-[#4B5260] mb-1"
              >
                User-Agent Header
              </label>
              <Input
                id="cf-wb-ua"
                value={userAgentHeader}
                onChange={(e) => onUserAgentChange(e.target.value)}
                placeholder="Custom User-Agent..."
                className="h-8 font-mono text-xs bg-white"
                disabled={isBusy}
              />
            </div>

            {requestMode !== 'form_param' ? (
              <div>
                <label
                  htmlFor="cf-wb-auth"
                  className="block text-xs font-semibold text-[#4B5260] mb-1"
                >
                  Authorization: Bearer ...
                </label>
                <Input
                  id="cf-wb-auth"
                  value={authorizationHeader}
                  onChange={(e) => onAuthorizationChange?.(e.target.value)}
                  placeholder="Bearer eyJ..."
                  className="h-8 font-mono text-xs bg-white"
                  disabled={isBusy}
                />
              </div>
            ) : (
              <div>
                <label
                  htmlFor="cf-wb-cookie"
                  className="block text-xs font-semibold text-[#4B5260] mb-1"
                >
                  Cookie: id=...
                </label>
                <Input
                  id="cf-wb-cookie"
                  value={cookieId}
                  onChange={(e) => onCookieIdChange(e.target.value)}
                  placeholder="Cookie id override..."
                  className="h-8 font-mono text-xs bg-white"
                  disabled={isBusy}
                />
              </div>
            )}

            {moduleKey === 'upload' && (
              <>
                <div>
                  <label
                    htmlFor="cf-wb-fname"
                    className="block text-xs font-semibold text-[#4B5260] mb-1"
                  >
                    Upload Filename
                  </label>
                  <Input
                    id="cf-wb-fname"
                    value={uploadFilename}
                    onChange={(e) => onUploadFilenameChange(e.target.value)}
                    placeholder="target-upload.txt"
                    className="h-8 font-mono text-xs bg-white"
                    disabled={isBusy}
                  />
                </div>
                <div>
                  <label
                    htmlFor="cf-wb-mime"
                    className="block text-xs font-semibold text-[#4B5260] mb-1"
                  >
                    Content-Type MIME
                  </label>
                  <Input
                    id="cf-wb-mime"
                    value={uploadMime}
                    onChange={(e) => onUploadMimeChange(e.target.value)}
                    placeholder="image/jpeg"
                    className="h-8 font-mono text-xs bg-white"
                    disabled={isBusy}
                  />
                </div>
                <div>
                  <label
                    htmlFor="cf-wb-hdr"
                    className="block text-xs font-semibold text-[#4B5260] mb-1"
                  >
                    File Magic Header
                  </label>
                  <Select
                    id="cf-wb-hdr"
                    value={uploadHeaderBytes}
                    onChange={(e) => onUploadHeaderBytesChange(e.target.value)}
                    className="h-8 font-mono text-xs bg-white"
                    disabled={isBusy}
                  >
                    <option value="">None (Plain Marker)</option>
                    <option value="gif89a">GIF89a Magic Header</option>
                    <option value="png">PNG Magic Header</option>
                    <option value="jpeg">JPEG Magic Header</option>
                  </Select>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Inline Read-Only 3-Part JWT Inspector */}
      {jwtInspection && (
        <div className="cf-darkroom rounded-lg bg-[#0E1014] border border-[#111317] p-3 space-y-2 text-[#ECEFF4]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-[#FCD34D]">
              <Key className="w-3.5 h-3.5" weight="bold" />
              <span>Inline JWT Inspector (Unverified Decode)</span>
            </span>
            <div className="flex items-center gap-1.5 flex-wrap text-xs font-mono">
              <span className="px-2 py-0.5 rounded bg-white/[0.08] border border-white/[0.14] text-[#ECEFF4]">
                alg: {jwtInspection.alg}
              </span>
              {jwtInspection.kid !== null && (
                <span className="px-2 py-0.5 rounded bg-white/[0.08] border border-white/[0.14] text-[#93C5FD]">
                  kid: {jwtInspection.kid || '(empty)'}
                </span>
              )}
              {jwtInspection.role !== null && (
                <span className="px-2 py-0.5 rounded bg-[#D92D20]/25 border border-[#F87171]/40 text-[#FECACA]">
                  role: {jwtInspection.role}
                </span>
              )}
              <span className="px-2 py-0.5 rounded bg-white/[0.06] border border-white/[0.12] text-[#94A3B8]">
                {jwtInspection.hasSignature ? 'sig present' : 'unsigned'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="rounded bg-[#14171D] border border-white/[0.08] p-2 space-y-1">
              <div className="text-xs font-mono uppercase tracking-wider text-[#94A3B8]">
                Header
              </div>
              <pre className="font-mono text-xs text-[#93C5FD] whitespace-pre-wrap break-all max-h-24 overflow-y-auto">
                {jwtInspection.headerText}
              </pre>
            </div>
            <div className="rounded bg-[#14171D] border border-white/[0.08] p-2 space-y-1">
              <div className="text-xs font-mono uppercase tracking-wider text-[#94A3B8]">
                Payload Claims
              </div>
              <pre className="font-mono text-xs text-[#FDE68A] whitespace-pre-wrap break-all max-h-24 overflow-y-auto">
                {jwtInspection.payloadJsonText}
              </pre>
            </div>
          </div>
        </div>
      )}

      {/* Action Buttons: Clear, Reset Benign Request, Hints | Non-Scoring Probe + Execute */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 flex-wrap">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              setJsonFieldDraft(null);
              onClear?.();
            }}
            disabled={isBusy || (!payloadText && !hasAdvancedOverrides)}
            className="active:scale-[0.97]"
          >
            <Eraser className="w-4 h-4" weight="regular" />
            <span>Clear</span>
          </Button>
          {starterRequest && typeof onResetStarter === 'function' && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                setJsonFieldDraft(null);
                onResetStarter();
              }}
              disabled={isBusy}
              title="Restore starter normal example for this target"
              className="active:scale-[0.97]"
            >
              <ClockCounterClockwise className="w-4 h-4 text-[#1E40AF]" weight="regular" />
              <span>{isAiMode ? 'Reset Normal Example' : 'Reset Benign Request'}</span>
            </Button>
          )}
          <Button type="button" variant="ghost" size="sm" onClick={onOpenHints}>
            <Lightbulb className="w-4 h-4 text-[#B45309]" weight="regular" />
            <span>Hints</span>
          </Button>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            loading={probing}
            disabled={submitting || !payloadText.trim()}
            onClick={onProbe}
            title="Send a non-scoring recon probe to observe HTTP Wire and diagnostics"
          >
            <Flask className="w-4 h-4 text-[#1E40AF]" weight="bold" />
            <span>{probing ? 'Probing...' : 'Probe'}</span>
          </Button>

          <ButtonToProgress
            type="submit"
            variant="attacker"
            loading={submitting}
            success={submitSuccess}
            disabled={probing || !payloadText.trim()}
            icon={PaperPlaneTilt}
            idleLabel="Submit Exploit"
            loadingLabel="Executing..."
            successLabel="Exploit Verified"
          />
        </div>
      </div>

      {/* Repeater History Strip */}
      {repeaterHistory.length > 0 && (
        <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
          <span className="inline-flex items-center gap-1 text-xs font-mono text-[#4B5260] shrink-0">
            <ClockCounterClockwise className="w-3.5 h-3.5" weight="regular" />
            Repeater:
          </span>
          {repeaterHistory.slice(0, 4).map((entry) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => onLoadRepeaterEntry?.(entry)}
              className="px-2 py-0.5 rounded bg-[#FAF8F3] hover:bg-[#EAE4D7] border border-[#111317]/15 text-xs font-mono text-[#111317] transition-colors truncate max-w-[190px]"
              title={`${entry.kind.toUpperCase()} · HTTP ${entry.status ?? '--'} · ${entry.bytes ?? '--'}B · ${entry.payload}`}
            >
              {entry.status ?? '--'} · {entry.bytes ?? '--'}B · {entry.payload.slice(0, 14)}
            </button>
          ))}
        </div>
      )}
    </form>
  );
}
