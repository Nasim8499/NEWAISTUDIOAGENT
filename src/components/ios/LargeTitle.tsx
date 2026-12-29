// @ts-nocheck
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/grok/utils/cn";

/**
 * iOS large title: 34px title that shrinks into a centered inline title once the
 * scroll container passes ~28px, over a frosted-glass bar.
 */
export default function LargeTitle({
  title,
  subtitle,
  trailing,
  scrollRef,
}: {
  title: string;
  subtitle?: string;
  trailing?: ReactNode;
  scrollRef?: React.RefObject<HTMLElement>;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const raf = useRef<number | null>(null);

  useEffect(() => {
    const target = scrollRef?.current ?? null;
    const el: HTMLElement | Window = target ?? window;
    const read = () => {
      const top = target ? target.scrollTop : window.scrollY;
      setCollapsed(top > 28);
    };
    const onScroll = () => {
      if (raf.current !== null) return;
      raf.current = requestAnimationFrame(() => {
        raf.current = null;
        read();
      });
    };
    el.addEventListener("scroll", onScroll, { passive: true } as AddEventListenerOptions);
    read();
    return () => el.removeEventListener("scroll", onScroll);
  }, [scrollRef]);

  return (
    <header className={cn("ios-large-title", collapsed && "is-collapsed")}>
      <div className="ios-large-title-bar">
        <span className="ios-large-title-inline">{title}</span>
        {trailing ? <div className="ios-large-title-trailing">{trailing}</div> : null}
      </div>
      <div className="ios-large-title-stack">
        <h1 className="ios-large-title-text">{title}</h1>
        {subtitle ? <p className="ios-large-title-sub">{subtitle}</p> : null}
      </div>
    </header>
  );
}
