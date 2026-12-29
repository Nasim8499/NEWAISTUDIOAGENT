// @ts-nocheck
import { Globe2, Sparkles, UserRound } from "lucide-react";
import type { Section } from "@/grok/components/Sidebar";
import { cn } from "@/grok/utils/cn";
import { hapticTap } from "@/lib/haptics";

const TABS: { id: Section; label: string; Icon: typeof Sparkles }[] = [
  { id: "agents", label: "Agents", Icon: Sparkles },
  { id: "visa", label: "Visa Hub", Icon: Globe2 },
  { id: "profile", label: "Profile", Icon: UserRound },
];

/**
 * Cupertino bottom tab bar. Only rendered below 768px; the desktop keeps the
 * liquid-glass sidebar. Safe-area padding comes from .ios-tabbar in styles.css.
 */
export default function MobileTabBar({
  value,
  onChange,
  badges,
}: {
  value: Section;
  onChange: (section: Section) => void;
  badges?: Partial<Record<Section, number>>;
}) {
  return (
    <nav className="ios-tabbar md:hidden" aria-label="Primary navigation">
      {TABS.map(({ id, label, Icon }) => {
        const active = value === id;
        const badge = badges?.[id] ?? 0;
        return (
          <button
            key={id}
            type="button"
            aria-current={active ? "page" : undefined}
            aria-label={label}
            onClick={() => {
              hapticTap();
              onChange(id);
            }}
            className={cn("ios-tabbar-item", active && "is-active")}
          >
            <span className="ios-tabbar-pill" aria-hidden />
            <span className="relative">
              <Icon size={22} strokeWidth={active ? 2.4 : 1.9} />
              {badge > 0 && <span className="ios-tabbar-badge">{badge > 9 ? "9+" : badge}</span>}
            </span>
            <span className="ios-tabbar-label">{label}</span>
          </button>
        );
      })}
    </nav>
  );
}
