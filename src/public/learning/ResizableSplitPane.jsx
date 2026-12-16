import React, { useRef, useState } from 'react';

function clampRatio(value, min, max) {
  const num = Number(value);
  if (!Number.isFinite(num)) return Math.min(max, Math.max(min, 50));
  return Math.round(Math.min(max, Math.max(min, num)) * 10) / 10;
}

export default function ResizableSplitPane({
  ratio = 50,
  onRatioChange,
  onCommitRatio,
  left,
  right,
  min = 32,
  max = 68,
  className = '',
}) {
  const safeMin = Number.isFinite(Number(min)) ? Number(min) : 32;
  const safeMax = Number.isFinite(Number(max)) && Number(max) > safeMin ? Number(max) : 68;
  const clamped = clampRatio(ratio, safeMin, safeMax);

  const containerRef = useRef(null);
  const draggingRef = useRef(false);
  const latestRatioRef = useRef(clamped);
  const [dragging, setDragging] = useState(false);

  function applyRatio(next, commit = false) {
    const clean = clampRatio(next, safeMin, safeMax);
    latestRatioRef.current = clean;
    onRatioChange?.(clean);
    if (commit) {
      onCommitRatio?.(clean);
    }
  }

  function handlePointerDown(event) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    latestRatioRef.current = clamped;
    draggingRef.current = true;
    setDragging(true);
    event.currentTarget.setPointerCapture?.(event.pointerId);
  }

  function handlePointerMove(event) {
    if (!draggingRef.current) return;
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    if (!rect.width) return;
    const pct = ((event.clientX - rect.left) / rect.width) * 100;
    applyRatio(pct, false);
  }

  function finishDrag(event) {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture?.(event.pointerId);
    }
    onCommitRatio?.(latestRatioRef.current);
  }

  function handleKeyDown(event) {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      applyRatio(clamped - 2, true);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      applyRatio(clamped + 2, true);
    } else if (event.key === 'Home') {
      event.preventDefault();
      applyRatio(safeMin, true);
    } else if (event.key === 'End') {
      event.preventDefault();
      applyRatio(safeMax, true);
    }
  }

  return (
    <div
      ref={containerRef}
      className={[
        'flex flex-col lg:flex-row lg:items-stretch lg:min-h-0 gap-4 lg:gap-0',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div
        className="w-full flex flex-col lg:h-full lg:w-auto lg:[flex-basis:var(--cf-split-basis)] lg:shrink-0 lg:grow-0 lg:min-w-0 lg:min-h-0 lg:pr-1"
        style={{ '--cf-split-basis': `${clamped}%` }}
      >
        {left}
      </div>

      <div
        role="separator"
        tabIndex={0}
        aria-label="Resize split panes"
        aria-orientation="vertical"
        aria-valuenow={Math.round(clamped)}
        aria-valuemin={safeMin}
        aria-valuemax={safeMax}
        title="Drag to resize panes (double-click to reset 50/50)"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onDoubleClick={() => applyRatio(50, true)}
        onKeyDown={handleKeyDown}
        className="hidden lg:flex w-3 shrink-0 relative items-center justify-center cursor-col-resize select-none touch-none group/split focus-visible:outline-none"
      >
        <span aria-hidden="true" className="w-px h-full bg-[#111317]/15" />
        <span
          aria-hidden="true"
          className={[
            'absolute w-[3px] h-7 rounded-full transition-colors duration-150',
            'group-focus-visible/split:ring-2 group-focus-visible/split:ring-[#111317] group-focus-visible/split:ring-offset-1 group-focus-visible/split:ring-offset-[#F3EFE6]',
            dragging
              ? 'bg-[#111317]'
              : 'bg-[#111317]/30 group-hover/split:bg-[#111317]/75 group-focus-visible/split:bg-[#111317]',
          ].join(' ')}
        />
      </div>

      <div className="w-full flex flex-col lg:h-full lg:[flex:1_1_0%] lg:min-w-0 lg:min-h-0 lg:pl-1">
        {right}
      </div>
    </div>
  );
}
