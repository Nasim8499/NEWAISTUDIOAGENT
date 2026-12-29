// @ts-nocheck
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { hapticTap } from "@/lib/haptics";
import { cn } from "@/grok/utils/cn";

/**
 * iOS slide-over sheet: grabber pill, Apple spring curve, swipe-down to dismiss
 * with velocity tracking, backdrop tap to close, Esc to close, body scroll lock.
 */
export default function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const [drag, setDrag] = useState(0);
  const start = useRef<{ y: number; t: number } | null>(null);
  const panel = useRef<HTMLDivElement | null>(null);

  const close = useCallback(() => {
    hapticTap();
    setDrag(0);
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, close]);

  if (!open) return null;

  const onPointerDown = (e: React.PointerEvent) => {
    start.current = { y: e.clientY, t: Date.now() };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!start.current) return;
    const dy = e.clientY - start.current.y;
    setDrag(dy > 0 ? dy : 0);
  };
  const onPointerUp = () => {
    if (!start.current) return;
    const elapsed = Math.max(1, Date.now() - start.current.t);
    const velocity = drag / elapsed; // px per ms
    const height = panel.current?.offsetHeight ?? 400;
    const shouldClose = drag > height * 0.35 || velocity > 0.6;
    start.current = null;
    if (shouldClose) close();
    else setDrag(0);
  };

  return (
    <>
      <div className="ios-sheet-backdrop" onClick={close} aria-hidden />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title ?? "Sheet"}
        className={cn("ios-sheet", drag === 0 && "is-settled")}
        style={drag ? { transform: `translateY(${drag}px)`, transition: "none" } : undefined}
      >
        <div
          className="ios-sheet-handle"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <span className="ios-sheet-grabber" />
        </div>
        {title ? <div className="ios-sheet-title">{title}</div> : null}
        <div className="ios-sheet-body ios-momentum">{children}</div>
        {footer ? <div className="ios-sheet-footer">{footer}</div> : null}
      </div>
    </>
  );
}
