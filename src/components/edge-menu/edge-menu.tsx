"use client";

import { RUN_DAYS, stats } from "@/lib/experiments";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { Icon, Spark } from "@/components/icons";
import { useDay } from "@/components/today/day-state";
import { ClaudePanel, HabitsPanel, MovePanel, SettingsPanel, WaterPanel } from "./panels";
import type { ThemeId } from "@/lib/theme";
import { OPEN_CLAUDE_EVENT } from "./events";
import type { MenuSide } from "@/lib/menu-side";
import { MENU_SIDE_EVENT } from "@/app/(app)/settings/side-picker";

/**
 * The edge menu (approved design, Sprint 1.2b). Three levels, all one dark surface:
 *   1. resting: a thin glowing tab on the right edge,
 *   2. hover or focus: the tab springs out into the icon bar,
 *   3. click: that item's panel springs out of the bar.
 * Where layers meet, inward-curving corners (fillets) join them, so it reads as one shape.
 * On every screen size, on the right by default or on the left (a setting per device).
 * On the phone (Sprint 1.5b, approved December 19, 2026) the bar holds the rings, Claude and
 * Settings (the bottom tab bar keeps the pages), it opens on a tap, and every panel reaches past
 * both ends of the bar, so each one joins it the same way whatever its size.
 */

type PanelId = "move" | "water" | "habits" | "claude" | "settings";

const RAIL_H = 496; // desktop and tablet: pages, rings, Claude, Settings
const PHONE_RAIL_H = 296; // phone: rings, Claude, Settings
const RAIL_W = 62;
// A panel either sits well inside the bar's height or reaches well past it. Close to the bar's
// height, the corners of the two shapes would collide, so the geometry keeps clear of that band.
// Where the two shapes meet, the outer one's rounded corner (26) and the curved join (22) need
// 48 px between them; with less, the curves overlap and leave a point. So each shape reaches at
// least 48 px past the other's ends, and the corner and join shrink to fit if ever there's less.
const JOIN = 48;
const CORNER = 26;
const FILLET = 22;
const shortMax = (rail: number) => rail - JOIN * 2; // 48 px of bar above and below a short panel
const tallMin = (rail: number) => rail + JOIN * 2; // a tall panel reaches 48 px or more past each end of the bar
/** The corner and join radii for a meeting point with `room` px to spare. */
const fit = (room: number) => {
  const k = Math.max(0, Math.min(1, room / JOIN));
  return { corner: Math.round(CORNER * k), fillet: Math.round(FILLET * k) };
};
const PANELS: Record<PanelId, { w: number; h: number; label: string }> = {
  claude: { w: 380, h: 640, label: "Claude" },
  water: { w: 300, h: 320, label: "Water" },
  move: { w: 300, h: 390, label: "Move" },
  habits: { w: 300, h: shortMax(RAIL_H), label: "Today's habits" },
  settings: { w: 300, h: shortMax(RAIL_H), label: "Settings" },
};
const WINDOW_MARGIN = 16;
const PHONE_MARGIN = 96; // clear of the phone's header and bottom tab bar
const PHONE_QUERY = "(max-width: 639px)";

function usePhone() {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(PHONE_QUERY);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(PHONE_QUERY).matches,
    () => false,
  );
}

/** Mirrors a Tailwind position ("right-0 top-full") and a gradient corner ("0 0") for the left side. */
const flipAt = (at: string, left: boolean) => (left ? at.replace(/\b(right|left)-0\b/, (m) => (m === "right-0" ? "left-0" : "right-0")) : at);
const flipCorner = (corner: string, left: boolean) => {
  if (!left) return corner;
  const [x, y] = corner.split(" ");
  return `${x === "0" ? "100%" : "0"} ${y}`;
};

type Props = {
  theme: ThemeId;
  side?: MenuSide;
  version: string;
  isAdmin: boolean;
};

export function EdgeMenu({ theme, side = "right", version, isAdmin }: Props) {
  const day = useDay();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [panel, setPanel] = useState<PanelId | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [shift, setShift] = useState(0);
  const [panelH, setPanelH] = useState(0);
  const [panelW, setPanelW] = useState(300);
  const [chosenSide, setChosenSide] = useState<MenuSide | null>(null);
  const groupRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const shadeRef = useRef<HTMLDivElement>(null);
  const phone = usePhone();
  const left = (chosenSide ?? side) === "left";
  const railH = phone ? PHONE_RAIL_H : RAIL_H;

  // Changing the side in Settings moves the menu at once (the saved choice follows from the server).
  useEffect(() => {
    const onSide = (e: Event) => setChosenSide((e as CustomEvent<MenuSide>).detail);
    window.addEventListener(MENU_SIDE_EVENT, onSide);
    return () => window.removeEventListener(MENU_SIDE_EVENT, onSide);
  }, []);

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
      if (shadeRef.current?.contains(e.target as Node)) return; // the phone's shade closes on its own click, so the tap doesn't fall through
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
    const onPhone = window.matchMedia(PHONE_QUERY).matches;
    const rail = onPhone ? PHONE_RAIL_H : RAIL_H;
    const margin = onPhone ? PHONE_MARGIN : WINDOW_MARGIN;
    const SHORT_MAX = shortMax(rail);
    const TALL_MIN = tallMin(rail);
    // On the phone every panel is a tall one, so they all join the bar the same way.
    let h = Math.min(onPhone ? Math.max(PANELS[id].h, TALL_MIN) : PANELS[id].h, window.innerHeight - margin * 2);
    if (h < TALL_MIN) h = Math.min(h, SHORT_MAX); // a short window turns a tall panel into a short, scrolling one
    const centre = item ? item.offsetTop + item.offsetHeight / 2 : rail / 2;
    const want = id === "claude" ? 0 : centre - rail / 2;
    const room = h > rail ? Math.max(0, Math.min((h - TALL_MIN) / 2, (window.innerHeight - h) / 2 - margin)) : (SHORT_MAX - h) / 2;
    setPanelW(Math.min(PANELS[id].w, window.innerWidth - RAIL_W - 8));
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

  const inner = left ? "0 26px 26px 0" : "26px 0 0 26px"; // rounded on the side away from the screen edge
  const taller = panel !== null && panelH > railH;
  // How far the outer shape reaches past the inner one at the top and at the bottom (the panel is moved down by `shift`).
  const reach = Math.abs(panelH - railH) / 2;
  const top = fit(taller ? reach - shift : reach + shift);
  const bottom = fit(taller ? reach + shift : reach - shift);
  // The panel's corners: 26 away from the bar; on the bar's side, only when it reaches past the bar.
  const panelRadius = !taller
    ? inner
    : left
      ? `${top.corner}px ${CORNER}px ${CORNER}px ${bottom.corner}px`
      : `${CORNER}px ${top.corner}px ${bottom.corner}px ${CORNER}px`;
  // The bar's corners on the panel's side: rounded when the bar reaches past a short panel.
  const railInner = panel === null ? inner : taller ? "0" : left ? `0 ${top.corner}px ${bottom.corner}px 0` : `${top.corner}px 0 0 ${bottom.corner}px`;
  const at = (a: string) => flipAt(a, left);
  const corner = (c: string) => flipCorner(c, left);
  const tip = (id: string) => hover === id && !panel;

  const item = (
    id: string,
    label: string,
    content: ReactNode,
    opts: {
      panel?: PanelId;
      href?: string;
      later?: string;
      active?: boolean;
      tip?: string;
    } = {},
  ) => {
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
      <div
        key={id}
        className="relative flex items-center justify-center"
        onPointerEnter={(e) => e.pointerType === "mouse" && setHover(id)}
        onPointerLeave={(e) => e.pointerType === "mouse" && setHover(null)}
      >
        {body}
        <Tip show={tip(id)} left={left} text={opts.tip ?? (opts.later ? `${label} · ${opts.later}` : label)} />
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
  // The Move ring: sessions logged in the running workout experiment, out of its 7 days.
  const run = day.data.experiment?.running ?? null;
  const runStats = run ? stats(run.sessions) : null;

  return (
    <>
      {/* Phone: a light shade behind the open menu. Tapping it closes the menu without tapping what's underneath. */}
      <div
        ref={shadeRef}
        aria-hidden="true"
        onClick={close}
        className={`sm:hidden fixed inset-0 z-30 bg-black transition-opacity duration-300 ${open ? (panel ? "opacity-45" : "opacity-20") : "opacity-0 pointer-events-none"}`}
      />
      <div
        ref={groupRef}
        className={`flex fixed ${left ? "left-0 flex-row-reverse" : "right-0"} top-1/2 -translate-y-1/2 z-40 items-center ${open ? "edge-halo" : "edge-tab-glow"}`}
        onPointerEnter={(e) => e.pointerType === "mouse" && setOpen(true)}
        onPointerLeave={(e) => {
          if (e.pointerType === "mouse" && !panel) close();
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
          className={`absolute ${left ? "left-0" : "right-0"} top-1/2 -translate-y-1/2 w-7 ${phone ? "h-40" : "h-60"} ${open ? "pointer-events-none" : ""}`}
        />

        {/* Level 3: the panel, joined to the bar. */}
        <div
          role={panel ? "dialog" : undefined}
          aria-label={p?.label}
          aria-hidden={!panel}
          className="relative self-center edge-spring transition-[width,height,transform]"
          style={{
            width: p ? panelW : 0,
            height: p ? panelH : 200,
            transform: `translateY(${shift}px)`,
          }}
        >
          <Fillet r={panel !== null && !taller ? top.fillet : FILLET} at={at("right-0 bottom-full")} corner={corner("0 0")} show={panel !== null && !taller} />
          <Fillet r={panel !== null && !taller ? bottom.fillet : FILLET} at={at("right-0 top-full")} corner={corner("0 100%")} show={panel !== null && !taller} />
          <div className="w-full h-full overflow-hidden bg-[var(--rail)] transition-[border-radius] duration-300" style={{ borderRadius: panelRadius }}>
            {/* Panels always use the dark tokens, whatever the theme, because the surface is dark. */}
            <div data-theme="classic" className="h-full text-text bg-transparent transition-opacity duration-200 delay-100" style={{ width: panelW, opacity: panel ? 1 : 0 }}>
              {panel === "claude" && <ClaudePanel onClose={close} />}
              {panel === "water" && <WaterPanel onClose={close} />}
              {panel === "move" && <MovePanel onClose={close} />}
              {panel === "habits" && <HabitsPanel onClose={close} />}
              {panel === "settings" && <SettingsPanel onClose={close} theme={theme} side={left ? "left" : "right"} version={version} isAdmin={isAdmin} />}
            </div>
          </div>
        </div>

        {/* Levels 1 and 2: the same element, morphing from the thin tab into the icon bar. */}
        <div
          ref={railRef}
          className={`relative transition-[width,height,border-radius,background-color] ${open ? "edge-bar-open" : "edge-bar-close"}`}
          style={{
            width: open ? RAIL_W : 6,
            height: open ? railH : 88,
            borderRadius: !open ? (left ? "0 4px 4px 0" : "4px 0 0 4px") : railInner,
            backgroundColor: open ? "var(--rail)" : "#f0562c",
          }}
        >
          <Fillet r={24} at={at("right-0 bottom-full")} corner={corner("0 0")} show={open} />
          <Fillet r={24} at={at("right-0 top-full")} corner={corner("0 100%")} show={open} />
          <Fillet r={taller ? top.fillet : FILLET} at={at("left-0 bottom-full")} corner={corner("100% 0")} show={taller} />
          <Fillet r={taller ? bottom.fillet : FILLET} at={at("left-0 top-full")} corner={corner("100% 100%")} show={taller} />
          <nav
            aria-label="Main"
            aria-hidden={!open}
            className={`h-full flex flex-col items-center justify-center gap-[3px] ${left ? "pr-px" : "pl-px"} transition-opacity ${open ? "opacity-100 duration-300 delay-200" : "opacity-0 duration-150 pointer-events-none"}`}
          >
            {!phone && (
              <>
                {item("today", "Today", <Icon name="today" />, {
                  href: "/",
                  active: pathname === "/",
                })}
                {item("week", "Week", <Icon name="week" />, {
                  href: "/week",
                  active: pathname.startsWith("/week"),
                })}
                {item("year", "2027", <Icon name="year" />, {
                  href: "/year",
                  active: pathname.startsWith("/year"),
                })}
                {item("notes", "Notes", <Icon name="notes" />, {
                  later: "Later",
                })}
                <Divider />
              </>
            )}
            {ring("move", "Move", run ? runStats!.count / RUN_DAYS : 0, run ? `${runStats!.count}/${RUN_DAYS}` : "–", "#ff6a3d")}
            {ring("water", "Water", w ? w.count / w.target : 0, w ? `${w.count}/${w.target}` : "–", "#4cc3ff")}
            {ring("habits", "Habits", day.total ? day.done / day.total : 0, day.total ? `${Math.round((day.done / day.total) * 100)}%` : "–", "#3dd68c")}
            <Divider />
            {item(
              "claude",
              "Claude",
              <span className="w-11 h-11 rounded-full flex items-center justify-center bg-[linear-gradient(135deg,#ff8a4d,#e8402a)] text-[#1a0b06] shadow-[0_0_18px_rgba(255,106,61,0.5)]">
                <Spark size={22} />
              </span>,
              { panel: "claude" },
            )}
            {item("settings", "Settings", <Icon name="gear" />, {
              panel: "settings",
            })}
          </nav>
        </div>
      </div>
    </>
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
function Tip({ show, text, left }: { show: boolean; text: string; left: boolean }) {
  return (
    <div aria-hidden="true" className={`absolute ${left ? "left-[calc(100%+7px)]" : "right-[calc(100%+7px)]"} top-1/2 -translate-y-1/2 pointer-events-none`}>
      <Fillet r={10} at={flipAt("right-0 bottom-full", left)} corner={flipCorner("0 0", left)} show={show} />
      <Fillet r={10} at={flipAt("right-0 top-full", left)} corner={flipCorner("0 100%", left)} show={show} />
      <div className={`overflow-hidden ${left ? "rounded-r-xl" : "rounded-l-xl"} edge-spring transition-[max-width]`} style={{ maxWidth: show ? 240 : 0 }}>
        <div className="bg-[var(--rail)] text-[#f5f5f7] px-3.5 h-[34px] flex items-center text-[13px] font-semibold whitespace-nowrap">{text}</div>
      </div>
    </div>
  );
}
