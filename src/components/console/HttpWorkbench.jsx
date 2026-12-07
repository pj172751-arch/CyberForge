import React, { useState } from 'react';
import {
  CaretDown,
  CaretRight,
  ClockCounterClockwise,
  Eraser,
  Flask,
  Lightbulb,
  PaperPlaneTilt,
} from '@phosphor-icons/react';
import { AlertBanner, Button, Input, Select, Textarea } from '../ui/primitives';
import { utf8ByteLength } from '../../shared/utils/formatters';

export default function HttpWorkbench({
  challenge,
  moduleKey,
  targetStage = 'low',
  anatomy,
  payloadText,
  onPayloadChange,
  payloadInputRef,
  httpMethod = '',
  onHttpMethodChange,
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
  submitError = '',
  submitErrorVariant = 'error',
  onDismissError,
  onProbe,
  onSubmit,
  onClear,
  onOpenHints,
  repeaterHistory = [],
  onLoadRepeaterEntry,
  mysteryMode = false,
}) {
  const [showHttpFields, setShowHttpFields] = useState(
    () =>
      moduleKey === 'upload' ||
      moduleKey === 'csrf' ||
      moduleKey === 'sqli_blind' ||
      moduleKey === 'captcha'
  );

  const effectiveMethod = httpMethod || anatomy?.method || 'GET';
  const previewVal = (payloadText || '').trim() || '<your payload>';
  const hasAdvancedOverrides = Boolean(
    refererHeader.trim() ||
      userAgentHeader.trim() ||
      cookieId.trim() ||
      uploadFilename.trim() ||
      uploadMime.trim() ||
      uploadHeaderBytes.trim()
  );
  const isBusy = probing || submitting;

  return (
    <form onSubmit={onSubmit} className="space-y-2">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <label htmlFor="cf-payload-editor" className="text-[15px] font-bold text-[#111317]">
          HTTP Request Workbench ({targetStage.toUpperCase()} Tier)
        </label>
        <div className="flex items-center gap-2 text-xs font-mono tabular-nums text-[#4B5260]">
          <span>
            {(payloadText || '').length} chars · {utf8ByteLength(payloadText)} B
          </span>
          <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-xs font-mono text-[#111317] bg-[#EAE4D7] border border-[#111317]/20 rounded">
            Ctrl+Enter
          </kbd>
        </div>
      </div>

      {/* Inline Request-Anatomy Strip */}
      <div
        className="cf-darkroom h-8 px-2.5 rounded bg-[#0E1014] border border-[#111317] flex items-center gap-1.5 text-xs font-mono text-[#ECEFF4] overflow-hidden"
        title={
          mysteryMode
            ? `${effectiveMethod} /target/handler/?input=${previewVal}`
            : `${effectiveMethod} ${anatomy?.path || '/target/'}${effectiveMethod === 'GET' ? '?' : ' · '}${anatomy?.param || 'input'}=${previewVal}`
        }
      >
        <button
          type="button"
          onClick={() => onHttpMethodChange?.(effectiveMethod === 'GET' ? 'POST' : 'GET')}
          title="Toggle GET / POST method"
          className="px-1.5 py-0.5 rounded bg-[#D92D20]/25 hover:bg-[#D92D20]/40 border border-[#F87171]/40 text-[#FECACA] font-bold shrink-0 leading-none transition-colors"
        >
          {effectiveMethod}
        </button>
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
      </div>

      {submitError && (
        <AlertBanner
          variant={submitErrorVariant === 'warning' ? 'warning' : 'error'}
          message={submitError}
          onDismiss={onDismissError}
        />
      )}

      <Textarea
        ref={payloadInputRef}
        id="cf-payload-editor"
        rows={2}
        value={payloadText}
        onChange={(e) => onPayloadChange(e.target.value)}
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
            e.preventDefault();
            onSubmit?.();
          }
        }}
        placeholder={
          mysteryMode
            ? 'Send probe strings or exploit vectors to diagnose the unknown target...'
            : `Craft ${challenge?.vulnerability_type || 'exploit'} vector for ${targetStage}.php...`
        }
        disabled={isBusy}
        className="min-h-[64px] font-mono text-[14px] leading-relaxed bg-white border-[#111317]/25 focus:border-[#D92D20] focus:ring-[#D92D20]"
      />

      {/* Collapsible HTTP Headers, Cookies & Upload Fields */}
      <div className="rounded-md border border-[#111317]/15 bg-[#EAE4D7]/45">
        <button
          type="button"
          onClick={() => setShowHttpFields((prev) => !prev)}
          className="w-full px-3 py-1.5 flex items-center justify-between gap-2 text-xs font-semibold text-[#111317] hover:bg-[#EAE4D7]/75 transition-colors rounded-md"
        >
          <span className="inline-flex items-center gap-1.5">
            {showHttpFields ? (
              <CaretDown className="w-3.5 h-3.5 text-[#4B5260]" weight="bold" />
            ) : (
              <CaretRight className="w-3.5 h-3.5 text-[#4B5260]" weight="bold" />
            )}
            <span>HTTP Headers, Cookies &amp; Multipart Controls</span>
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
                placeholder="http://127.0.0.1:8081/..."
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
                    placeholder="target.php"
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

      {/* Action Buttons: Clear, Hints | Non-Scoring Probe + Execute */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onClear}
            disabled={isBusy || (!payloadText && !hasAdvancedOverrides)}
          >
            <Eraser className="w-4 h-4" weight="regular" />
            <span>Clear</span>
          </Button>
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

          <Button
            type="submit"
            variant="attacker"
            size="md"
            loading={submitting}
            disabled={probing || !payloadText.trim()}
          >
            <PaperPlaneTilt className="w-4 h-4" weight="bold" />
            <span>{submitting ? 'Executing...' : 'Submit Exploit'}</span>
          </Button>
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
