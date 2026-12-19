"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Icon, Spark } from "@/components/icons";
import { useDay } from "@/components/today/day-state";
import { ClaudePanel, HabitsPanel, MovePanel, SettingsPanel, WaterPanel } from "./panels";
import type { ThemeId } from "@/lib/theme";
import { OPEN_CLAUDE_EVENT } from "./events";

/**
 * The edge menu (approved design, Sprint 1.2b). Three levels, all one dark surface:
 *   1. resting: a thin glowing tab on the right edge,
 *   2. hover or focus: the tab springs out into the icon bar,
 *   3. click: that item's panel springs out of the bar.
 * Where layers meet, inward-curving corners (fillets) join them, so it reads as one shape.
 * Desktop and tablet only; the phone keeps its bottom bar.
 */

type PanelId = "move" | "water" | "habits" | "claude" | "settings";

const RAIL_H = 496;
const RAIL_W = 62;
// A panel either sits well inside the bar's height or reaches well past it. Close to the bar's
// height, the corners of the two shapes would collide, so the geometry keeps clear of that band.
const SHORT_MAX = RAIL_H - 96; // 48 px of bar above and below a short panel
const TALL_MIN = RAIL_H + 64; // a tall panel reaches 32 px or more past each end of the bar
const PANELS: Record<PanelId, { w: number; h: number; label: string }> = {
  claude: { w: 380, h: 640, label: "Claude" },
  water: { w: 300, h: 320, label: "Water" },
  move: { w: 300, h: 390, label: "Move" },
  habits: { w: 300, h: SHORT_MAX, label: "Today's habits" },
  settings: { w: 300, h: SHORT_MAX, label: "Settings" },
};
const WINDOW_MARGIN = 16;

type Props = { theme: ThemeId; version: string; isAdmin: boolean };

export function EdgeMenu({ theme, version, isAdmin }: Props) {
  const day = useDay();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [panel, setPanel] = useState<PanelId | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [shift, setShift] = useState(0);
  const [panelH, setPanelH] = useState(0);
  const groupRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLDivElement>(null);

  const close = useCallback(() => {
    setPanel(null);
    setOpen(false);
    setHover(null);
  }, []);

  // Escape or a click elsewhere tucks everything back in.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    const onDown = (e: PointerEvent) => {
      if (groupRef.current && !groupRef.current.contains(e.target as Node)) close();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [open, close]);

  /** Opens a panel lined up with the item that opened it, kept inside the bar and the window. Claude sits centred. */
  const togglePanel = useCallback((id: PanelId, item: HTMLElement | null, current: PanelId | null) => {
    if (current === id) {
      setPanel(null);
      return;
    }
    let h = Math.min(PANELS[id].h, window.innerHeight - WINDOW_MARGIN * 2);
    if (h < TALL_MIN) h = Math.min(h, SHORT_MAX); // a short window turns a tall panel into a short, scrolling one
    const centre = item ? item.offsetTop + item.offsetHeight / 2 : RAIL_H / 2;
    const want = id === "claude" ? 0 : centre - RAIL_H / 2;
    const room =
      h > RAIL_H
        ? Math.max(0, Math.min((h - TALL_MIN) / 2, (window.innerHeight - h) / 2 - WINDOW_MARGIN))
        : (SHORT_MAX - h) / 2;
    setPanelH(h);
    setShift(Math.max(-room, Math.min(room, want)));
    setPanel(id);
    setOpen(true);
  }, []);

  // "Reply" on the Today screen's Claude card opens the Claude panel.
  useEffect(() => {
    const onOpen = () => togglePanel("claude", null, null);
    window.addEventListener(OPEN_CLAUDE_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_CLAUDE_EVENT, onOpen);
  }, [togglePanel]);

  const taller = panel !== null && panelH > RAIL_H;
  const tip = (id: string) => hover === id && !panel;

  const item = (id: string, label: string, content: ReactNode, opts: { panel?: PanelId; href?: string; later?: string; active?: boolean; tip?: string } = {}) => {
    const on = opts.active || (opts.panel && panel === opts.panel);
    const cls = `relative w-11 h-11 rounded-[14px] flex items-center justify-center transition-colors ${
      on ? "bg-[rgba(255,106,61,0.2)] text-[#ff6a3d]" : hover === id ? "bg-white/8 text-[#f5f5f7]" : "text-[#b4b4ba]"
    }`;
    const body = opts.href ? (
      <Link href={opts.href} aria-label={label} aria-current={opts.active ? "page" : undefined} className={cls} onClick={close}>
        {content}
      </Link>
    ) : opts.later ? (
      <button type="button" aria-label={`${label}, ${opts.later}`} aria-disabled="true" className={`${cls} opacity-60 cursor-default`}>
        {content}
      </button>
    ) : (
      <button
        type="button"
        aria-label={label}
        aria-expanded={opts.panel ? panel === opts.panel : undefined}
        className={cls}
        onClick={(e) => opts.panel && togglePanel(opts.panel, e.currentTarget.parentElement as HTMLElement, panel)}
      >
        {content}
      </button>
    );
    return (
      <div key={id} className="relative flex items-center justify-center" onMouseEnter={() => setHover(id)} onMouseLeave={() => setHover(null)}>
        {body}
        <Tip show={tip(id)} text={opts.tip ?? (opts.later ? `${label} · ${opts.later}` : label)} />
      </div>
    );
  };

  const ring = (id: PanelId, label: string, pct: number, value: string, color: string) =>
    item(
      id,
      `${label}, ${value}`,
      <span className="relative w-[46px] h-[46px] flex items-center justify-center">
        <svg width="46" height="46" viewBox="0 0 38 38" aria-hidden="true" className="absolute inset-0">
          <circle cx="19" cy="19" r="15" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="3.5" />
          <circle
            cx="19"
            cy="19"
            r="15"
            fill="none"
            stroke={color}
            strokeOpacity={pct > 0 ? 1 : 0}
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeDasharray={`${2 * Math.PI * 15 * Math.min(1, pct)} ${2 * Math.PI * 15}`}
            transform="rotate(-90 19 19)"
            className="transition-[stroke-dasharray] duration-500"
          />
        </svg>
        <span className="num relative text-[10px] font-bold text-[#f5f5f7]">{value}</span>
      </span>,
      { panel: id, tip: `${label} · ${value}` },
    );

  const p = panel ? PANELS[panel] : null;
  const w = day.data.water;

  return (
    <div
      ref={groupRef}
      className={`hidden sm:flex fixed right-0 top-1/2 -translate-y-1/2 z-40 items-center ${open ? "edge-halo" : "edge-tab-glow"}`}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => {
        if (!panel) close();
      }}
      onBlur={(e) => {
        if (!panel && !e.currentTarget.contains(e.relatedTarget as Node)) close();
      }}
    >
      {/* Resting state: a wider invisible target over the thin tab, reachable by keyboard too. */}
      <button
        type="button"
        aria-label="Open menu"
        aria-expanded={open}
        onFocus={() => setOpen(true)}
        onClick={() => (open ? close() : setOpen(true))}
        className={`absolute right-0 top-1/2 -translate-y-1/2 w-7 h-60 ${open ? "pointer-events-none" : ""}`}
      />

      {/* Level 3: the panel, joined to the bar. */}
      <div
        role={panel ? "dialog" : undefined}
        aria-label={p?.label}
        aria-hidden={!panel}
        className="relative self-center edge-spring transition-[width,height,transform]"
        style={{ width: p ? p.w : 0, height: p ? panelH : 200, transform: `translateY(${shift}px)` }}
      >
        <Fillet r={22} at="right-0 bottom-full" corner="0 0" show={panel !== null && !taller} />
        <Fillet r={22} at="right-0 top-full" corner="0 100%" show={panel !== null && !taller} />
        <div className="w-full h-full overflow-hidden bg-[var(--rail)] transition-[border-radius] duration-300" style={{ borderRadius: taller ? 26 : "26px 0 0 26px" }}>
          {/* Panels always use the dark tokens, whatever the theme, because the surface is dark. */}
          <div data-theme="classic" className="h-full text-text bg-transparent transition-opacity duration-200 delay-100" style={{ width: p?.w ?? 300, opacity: panel ? 1 : 0 }}>
            {panel === "claude" && <ClaudePanel onClose={close} />}
            {panel === "water" && <WaterPanel onClose={close} />}
            {panel === "move" && <MovePanel onClose={close} />}
            {panel === "habits" && <HabitsPanel onClose={close} />}
            {panel === "settings" && <SettingsPanel onClose={close} theme={theme} version={version} isAdmin={isAdmin} />}
          </div>
        </div>
      </div>

      {/* Levels 1 and 2: the same element, morphing from the thin tab into the icon bar. */}
      <div
        ref={railRef}
        className={`relative transition-[width,height,border-radius,background-color] ${open ? "edge-bar-open" : "edge-bar-close"}`}
        style={{
          width: open ? RAIL_W : 6,
          height: open ? RAIL_H : 88,
          borderRadius: !open ? "4px 0 0 4px" : taller ? 0 : "26px 0 0 26px",
          backgroundColor: open ? "var(--rail)" : "#f0562c",
        }}
      >
        <Fillet r={24} at="right-0 bottom-full" corner="0 0" show={open} />
        <Fillet r={24} at="right-0 top-full" corner="0 100%" show={open} />
        <Fillet r={22} at="left-0 bottom-full" corner="100% 0" show={taller} />
        <Fillet r={22} at="left-0 top-full" corner="100% 100%" show={taller} />
        <nav
          aria-label="Main"
          aria-hidden={!open}
          className={`h-full flex flex-col items-center justify-center gap-[3px] pl-px transition-opacity ${open ? "opacity-100 duration-300 delay-200" : "opacity-0 duration-150 pointer-events-none"}`}
        >
          {item("today", "Today", <Icon name="today" />, { href: "/", active: pathname === "/" })}
          {item("week", "Week", <Icon name="week" />, { later: "Milestone 2" })}
          {item("year", "2027", <Icon name="year" />, { later: "Milestone 2" })}
          {item("notes", "Notes", <Icon name="notes" />, { later: "Milestone 2" })}
          <Divider />
          {ring("move", "Move", 3 / 4, "3/4", "#ff6a3d")}
          {ring("water", "Water", w ? w.count / w.target : 0, w ? `${w.count}/${w.target}` : "–", "#4cc3ff")}
          {ring("habits", "Habits", day.total ? day.done / day.total : 0, day.total ? `${Math.round((day.done / day.total) * 100)}%` : "–", "#3dd68c")}
          <Divider />
          {item(
            "claude",
            "Claude",
            <span className="w-11 h-11 rounded-full flex items-center justify-center bg-[linear-gradient(135deg,#ff8a4d,#e8402a)] text-[#1a0b06] shadow-[0_0_18px_rgba(255,106,61,0.5)]">
              <Spark size={19} />
            </span>,
            { panel: "claude" },
          )}
          {item("settings", "Settings", <Icon name="gear" />, { panel: "settings" })}
        </nav>
      </div>
    </div>
  );
}

function Divider() {
  return <div aria-hidden="true" className="h-px w-[30px] bg-white/10 my-[5px]" />;
}

/** An inward-curving corner in the menu's colour, joining two layers. */
function Fillet({ r, at, corner, show }: { r: number; at: string; corner: string; show: boolean }) {
  const style = {
    "--r": `${r}px`,
    background: `radial-gradient(circle at ${corner}, transparent ${r - 0.6}px, var(--rail) ${r}px)`,
    opacity: show ? 1 : 0,
  } as CSSProperties;
  return <span aria-hidden="true" className={`edge-fillet ${at}`} style={style} />;
}

/** The item's name, sliding out of the bar's edge and joined to it. */
function Tip({ show, text }: { show: boolean; text: string }) {
  return (
    <div aria-hidden="true" className="absolute right-[calc(100%+7px)] top-1/2 -translate-y-1/2 pointer-events-none">
      <Fillet r={10} at="right-0 bottom-full" corner="0 0" show={show} />
      <Fillet r={10} at="right-0 top-full" corner="0 100%" show={show} />
      <div className="overflow-hidden rounded-l-xl edge-spring transition-[max-width]" style={{ maxWidth: show ? 240 : 0 }}>
        <div className="bg-[var(--rail)] text-[#f5f5f7] px-3.5 h-[34px] flex items-center text-[13px] font-semibold whitespace-nowrap">{text}</div>
      </div>
    </div>
  );
}
