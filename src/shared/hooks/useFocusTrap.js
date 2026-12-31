import { useEffect, useRef } from 'react';

const FOCUSABLE_SELECTOR =
  'button:not([disabled]):not([tabindex="-1"]), [href]:not([tabindex="-1"]), input:not([disabled]):not([tabindex="-1"]), select:not([disabled]):not([tabindex="-1"]), textarea:not([disabled]):not([tabindex="-1"]), [tabindex]:not([tabindex="-1"])';

/**
 * Reusable dialog/drawer keyboard focus trap with Escape dismissal and focus restoration.
 */
export function useFocusTrap({ open, containerRef, initialFocusRef, onClose }) {
  const prevFocusRef = useRef(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) {
      const prev = prevFocusRef.current;
      if (prev && prev.isConnected && typeof prev.focus === 'function') {
        prevFocusRef.current = null;
        window.requestAnimationFrame(() => prev.focus());
      }
      return undefined;
    }

    prevFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const raf = window.requestAnimationFrame(() => {
      if (initialFocusRef?.current && typeof initialFocusRef.current.focus === 'function') {
        initialFocusRef.current.focus({ preventScroll: true });
        return;
      }
      const root = containerRef?.current;
      if (!root) return;
      const first = root.querySelector(FOCUSABLE_SELECTOR);
      if (first && typeof first.focus === 'function') {
        first.focus({ preventScroll: true });
      }
    });

    const handleKeyDown = (evt) => {
      if (evt.key === 'Escape') {
        evt.stopPropagation();
        onCloseRef.current?.();
        return;
      }
      if (evt.key !== 'Tab') return;
      const root = containerRef?.current;
      if (!root) return;
      const focusable = Array.from(root.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
        (el) => el.getClientRects().length > 0
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!root.contains(document.activeElement)) {
        evt.preventDefault();
        (evt.shiftKey ? last : first).focus();
        return;
      }
      if (evt.shiftKey && document.activeElement === first) {
        evt.preventDefault();
        last.focus();
      } else if (!evt.shiftKey && document.activeElement === last) {
        evt.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('keydown', handleKeyDown);
      const prev = prevFocusRef.current;
      if (prev && prev.isConnected && typeof prev.focus === 'function') {
        prevFocusRef.current = null;
        window.requestAnimationFrame(() => prev.focus());
      }
    };
  }, [open, containerRef, initialFocusRef]);
}
