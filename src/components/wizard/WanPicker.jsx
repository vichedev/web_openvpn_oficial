// ============================================================================
//  WanPicker — selector de la salida a Internet para la regla de NAT.
//
//  La web no puede leer las interfaces del router, así que ofrece los nombres
//  habituales de MikroTik (listas e interfaces, en pestañas) y deja escribir
//  cualquier otro. La pestaña activa decide si un nombre propio se trata como
//  lista (out-interface-list) o como interfaz (out-interface).
//
//  El panel se pinta en un portal con posición fija: las tarjetas "glass" crean
//  contextos de apilamiento y, dentro de ellas, la sección siguiente lo tapaba.
// ============================================================================
import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

const KINDS = {
  list: {
    tab: "Listas",
    title: "Lista de interfaces",
    param: "out-interface-list",
    items: [
      { name: "WAN", note: "Lista de fábrica de MikroTik", recommended: true },
      { name: "WAN1", note: "Primer enlace (balanceo)" },
      { name: "WAN2", note: "Segundo enlace (balanceo)" },
      { name: "ISP", note: "Nombre alternativo habitual" },
    ],
  },
  interface: {
    tab: "Interfaces",
    title: "Interfaz",
    param: "out-interface",
    items: [
      { name: "ether1", note: "Puerto WAN por defecto" },
      { name: "ether2", note: "Ethernet" },
      { name: "ether3", note: "Ethernet" },
      { name: "ether4", note: "Ethernet" },
      { name: "ether5", note: "Ethernet" },
      { name: "pppoe-out1", note: "Cliente PPPoE (fibra / ADSL)" },
      { name: "pppoe-out2", note: "Cliente PPPoE" },
      { name: "sfp1", note: "Puerto SFP" },
      { name: "sfp-sfpplus1", note: "Puerto SFP+" },
      { name: "lte1", note: "Módem 4G / 5G" },
      { name: "wlan1", note: "Wi‑Fi cliente (paquete wireless)" },
      { name: "wifi1", note: "Wi‑Fi cliente (paquete wifi, v7)" },
    ],
  },
};

const IconList = (props) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" {...props}>
    <rect x="3" y="3.5" width="14" height="3.5" rx="1" />
    <rect x="3" y="8.25" width="14" height="3.5" rx="1" />
    <rect x="3" y="13" width="14" height="3.5" rx="1" />
  </svg>
);
const IconPort = (props) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" {...props}>
    <path d="M4 6.5h12v8.5H4z" strokeLinejoin="round" />
    <path d="M7.5 6.5V4.5h5v2M7 10v2.5M10 10v2.5M13 10v2.5" strokeLinecap="round" />
  </svg>
);
const IconCheck = (props) => (
  <svg viewBox="0 0 20 20" fill="currentColor" {...props}>
    <path
      fillRule="evenodd"
      d="M16.7 5.3a1 1 0 010 1.4l-8 8a1 1 0 01-1.4 0l-4-4a1 1 0 111.4-1.4L8 12.58l7.3-7.3a1 1 0 011.4 0z"
      clipRule="evenodd"
    />
  </svg>
);
const IconChevron = (props) => (
  <svg viewBox="0 0 20 20" fill="currentColor" {...props}>
    <path
      fillRule="evenodd"
      d="M5.23 7.21a.75.75 0 011.06.02L10 11.06l3.71-3.83a.75.75 0 111.08 1.04l-4.25 4.39a.75.75 0 01-1.08 0L5.21 8.27a.75.75 0 01.02-1.06z"
      clipRule="evenodd"
    />
  </svg>
);
const IconSearch = (props) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" {...props}>
    <circle cx="9" cy="9" r="5.5" />
    <path d="M13.2 13.2L17 17" strokeLinecap="round" />
  </svg>
);

const KindIcon = ({ kind, className }) =>
  kind === "list" ? <IconList className={className} /> : <IconPort className={className} />;

const PANEL_MAX_H = 380;

const WanPicker = ({ wanType, wanName, onChange, invalid }) => {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState(wanType === "interface" ? "interface" : "list");
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState(null);
  const triggerRef = useRef(null);
  const panelRef = useRef(null);
  const searchRef = useRef(null);
  const listId = useId();

  const kind = KINDS[tab];
  const current = KINDS[wanType] ?? KINDS.list;
  const q = query.trim();

  // Opciones de la pestaña + "usar nombre propio" si lo escrito no existe.
  const options = useMemo(() => {
    const lower = q.toLowerCase();
    const items = lower
      ? kind.items.filter((i) => i.name.toLowerCase().includes(lower))
      : kind.items;
    const exact = kind.items.some((i) => i.name.toLowerCase() === lower);
    const custom = q && !exact && !/["\\$\s]/.test(q) ? [{ name: q, custom: true }] : [];
    return [...custom, ...items];
  }, [kind, q]);
  const badName = /["\\$\s]/.test(q);

  const place = useCallback(() => {
    const r = triggerRef.current?.getBoundingClientRect();
    if (!r) return;
    const below = window.innerHeight - r.bottom;
    const up = below < PANEL_MAX_H + 16 && r.top > below;
    setPos({
      left: r.left,
      width: r.width,
      top: up ? undefined : r.bottom + 6,
      bottom: up ? window.innerHeight - r.top + 6 : undefined,
    });
  }, []);

  const openPanel = () => {
    setTab(wanType === "interface" ? "interface" : "list");
    setQuery("");
    setActive(0);
    setOpen(true);
  };
  const close = (focusTrigger = true) => {
    setOpen(false);
    setPos(null);
    if (focusTrigger) triggerRef.current?.focus();
  };

  useLayoutEffect(() => {
    if (!open) return;
    place();
    const onMove = () => place();
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    return () => {
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove, true);
    };
  }, [open, place]);

  // El buscador existe cuando el panel ya tiene posición: enfocarlo entonces.
  const placed = open && Boolean(pos);
  useEffect(() => {
    if (placed) searchRef.current?.focus();
  }, [placed]);

  // Cerrar al hacer clic fuera del botón y del panel.
  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (triggerRef.current?.contains(e.target) || panelRef.current?.contains(e.target)) return;
      close(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  useEffect(() => {
    panelRef.current
      ?.querySelector(`[data-idx="${active}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const pick = (opt) => {
    onChange({ wanType: tab, wanName: opt.name });
    close();
  };

  const switchTab = (t) => {
    setTab(t);
    setActive(0);
    searchRef.current?.focus();
  };

  const onKeyDown = (e) => {
    const n = options.length;
    if (e.key === "ArrowDown" && n) {
      e.preventDefault();
      setActive((a) => (a + 1) % n);
    } else if (e.key === "ArrowUp" && n) {
      e.preventDefault();
      setActive((a) => (a - 1 + n) % n);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (options[active]) pick(options[active]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "Tab" && !e.shiftKey && e.target === searchRef.current) {
      e.preventDefault();
      switchTab(tab === "list" ? "interface" : "list");
    }
  };

  const panel =
    open && pos
      ? createPortal(
          <div
            ref={panelRef}
            onKeyDown={onKeyDown}
            style={{
              position: "fixed",
              left: pos.left,
              width: pos.width,
              top: pos.top,
              bottom: pos.bottom,
              maxHeight: PANEL_MAX_H,
            }}
            className="z-1000 flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl shadow-2xl shadow-slate-900/10 dark:shadow-black/40 ring-1 ring-black/3"
          >
            {/* Pestañas */}
            <div className="p-2 border-b border-slate-100 dark:border-white/5">
              <div role="tablist" className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 p-1">
                {Object.entries(KINDS).map(([id, k]) => {
                  const on = tab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={on}
                      onClick={() => switchTab(id)}
                      className={`flex items-center justify-center gap-2 rounded-lg px-3 py-1.5 text-sm font-semibold transition-all ${
                        on
                          ? "bg-white dark:bg-slate-700 text-sky-700 dark:text-sky-300 shadow-sm"
                          : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                      }`}
                    >
                      <KindIcon kind={id} className="w-4 h-4" />
                      {k.tab}
                      <code className="hidden sm:inline text-[10px] font-medium opacity-60">{k.param}</code>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Buscador / nombre propio */}
            <div className="px-3 pt-2.5 pb-2">
              <div className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-800/60 px-2.5 focus-within:border-sky-400 focus-within:ring-2 focus-within:ring-sky-400/20 transition">
                <IconSearch className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  ref={searchRef}
                  type="text"
                  role="combobox"
                  aria-expanded="true"
                  aria-controls={listId}
                  aria-activedescendant={`${listId}-${active}`}
                  autoComplete="off"
                  spellCheck={false}
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setActive(0);
                  }}
                  placeholder={`Buscar o escribir ${tab === "list" ? "una lista" : "una interfaz"}…`}
                  className="w-full bg-transparent py-2 text-sm font-mono text-slate-800 dark:text-slate-100 placeholder:font-sans placeholder:text-slate-400 outline-none"
                />
              </div>
              {badName && (
                <p className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">
                  El nombre no puede llevar espacios, comillas, barras ni $.
                </p>
              )}
            </div>

            {/* Opciones */}
            <ul id={listId} role="listbox" className="flex-1 overflow-auto px-1.5 pb-1.5">
              {options.map((o, i) => {
                const selected = !o.custom && wanType === tab && wanName === o.name;
                const hot = active === i;
                return (
                  <li
                    key={`${o.custom ? "custom" : "opt"}-${o.name}`}
                    id={`${listId}-${i}`}
                    role="option"
                    aria-selected={selected}
                    data-idx={i}
                    onMouseEnter={() => setActive(i)}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => pick(o)}
                    className={`group flex items-center gap-3 rounded-lg px-2.5 py-2 cursor-pointer transition-colors ${
                      hot ? "bg-sky-50 dark:bg-sky-500/10" : ""
                    }`}
                  >
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                        selected
                          ? "border-sky-300 bg-sky-500 text-white dark:border-sky-500"
                          : o.custom
                          ? "border-dashed border-sky-300 text-sky-600 dark:text-sky-300"
                          : "border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-800"
                      }`}
                    >
                      {o.custom ? (
                        <span className="text-base font-bold leading-none">+</span>
                      ) : (
                        <KindIcon kind={tab} className="w-4 h-4" />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        {o.custom && (
                          <span className="text-sm text-slate-500 dark:text-slate-400">Usar</span>
                        )}
                        <span
                          className={`truncate font-mono text-sm ${
                            selected
                              ? "font-bold text-sky-700 dark:text-sky-300"
                              : "font-semibold text-slate-800 dark:text-slate-100"
                          }`}
                        >
                          {o.name}
                        </span>
                        {o.recommended && (
                          <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                            Recomendada
                          </span>
                        )}
                      </span>
                      <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                        {o.custom ? `Nombre propio, como ${kind.title.toLowerCase()}` : o.note}
                      </span>
                    </span>
                    {selected && <IconCheck className="w-4 h-4 shrink-0 text-sky-600 dark:text-sky-400" />}
                  </li>
                );
              })}
              {!options.length && (
                <li className="px-3 py-6 text-center text-sm text-slate-500 dark:text-slate-400">
                  Sin coincidencias.
                </li>
              )}
            </ul>

            {/* Atajos */}
            <div className="hidden sm:flex items-center gap-3 border-t border-slate-100 dark:border-white/5 px-3 py-2 text-[11px] text-slate-400">
              {[
                ["↑↓", "navegar"],
                ["Enter", "elegir"],
                ["Tab", "cambiar pestaña"],
                ["Esc", "cerrar"],
              ].map(([k, t]) => (
                <span key={k} className="flex items-center gap-1">
                  <kbd className="rounded border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-800 px-1.5 py-px font-sans font-semibold text-slate-500 dark:text-slate-300">
                    {k}
                  </kbd>
                  {t}
                </span>
              ))}
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <div>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => (open ? close(false) : openPanel())}
        onKeyDown={(e) => {
          if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
            e.preventDefault();
            openPanel();
          }
        }}
        className={`input-vpn flex items-center gap-3 text-left pr-3! ${
          invalid ? "input-invalid" : ""
        } ${open ? "border-sky-400! ring-2 ring-sky-400/20" : ""}`}
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-300">
          <KindIcon kind={wanType === "interface" ? "interface" : "list"} className="w-4 h-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500 leading-tight">
            {current.title}
          </span>
          <span
            className={`block truncate font-mono text-sm font-semibold leading-snug ${
              wanName ? "text-slate-800 dark:text-slate-100" : "text-slate-400"
            }`}
          >
            {wanName || "Elegir…"}
          </span>
        </span>
        <IconChevron
          className={`w-5 h-5 shrink-0 text-slate-400 transition-transform duration-200 ${
            open ? "rotate-180 text-sky-500" : ""
          }`}
        />
      </button>

      <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
        <span>En la regla de NAT:</span>
        <code className="rounded-md border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-800/60 px-2 py-0.5 font-mono text-[11px] text-slate-700 dark:text-slate-200 break-all">
          {`${current.param}="${wanName || "…"}"`}
        </code>
      </p>

      {panel}
    </div>
  );
};

export default WanPicker;
