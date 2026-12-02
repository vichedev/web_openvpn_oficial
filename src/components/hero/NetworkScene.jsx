// ============================================================================
//  NetworkScene — la ilustracion animada del hero.
//
//  Un MikroTik en el centro y varios dispositivos unidos por tuneles cifrados.
//  Por cada tunel viajan paquetes en ambos sentidos, y una terminal "escribe"
//  lo que hace el script. Todo con GSAP:
//
//  - Solo se animan transform, opacity, stroke-dashoffset y clip-path: nada
//    que obligue al navegador a recalcular el layout.
//  - Las animaciones en bucle se pausan cuando la escena sale de pantalla.
//  - Con "reducir movimiento" activado en el sistema, se muestra el estado
//    final sin animar.
//  - El parallax del raton solo existe con puntero fino (no en moviles).
//  - useGSAP deshace todo (tweens, listeners) al salir de la pagina.
//  - Solo el nucleo de GSAP: el recorrido de los paquetes se calcula con
//    getPointAtLength en vez de cargar MotionPathPlugin.
// ============================================================================
import React, { useRef } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import {
  LuRouter,
  LuLaptop,
  LuSmartphone,
  LuBuilding2,
  LuMonitor,
  LuLock,
  LuFileKey,
  LuCheck,
} from "react-icons/lu";

gsap.registerPlugin(useGSAP);

// Lienzo logico de la escena: el SVG y los nodos HTML comparten coordenadas.
const W = 560;
const H = 480;
const HUB = { x: 280, y: 236 };

const NODES = [
  { id: "laptop", x: 100, y: 104, c1: [170, 118], c2: [214, 196], icon: LuLaptop, label: "Portátil", sub: "juan.ovpn" },
  { id: "phone", x: 470, y: 122, c1: [404, 128], c2: [344, 186], icon: LuSmartphone, label: "Móvil", sub: "ana.ovpn" },
  { id: "office", x: 70, y: 292, c1: [146, 300], c2: [204, 262], icon: LuMonitor, label: "Oficina", sub: "pedro.ovpn" },
  { id: "branch", x: 474, y: 356, c1: [424, 330], c2: [346, 300], icon: LuBuilding2, label: "Sucursal", sub: "site-to-site" },
];

const pathOf = (n) => `M ${n.x} ${n.y} C ${n.c1[0]} ${n.c1[1]}, ${n.c2[0]} ${n.c2[1]}, ${HUB.x} ${HUB.y}`;

/** Punto medio de la curva (t = 0.5 de una Bezier cubica): ahi va el candado. */
const midOf = (n) => ({
  x: (n.x + 3 * n.c1[0] + 3 * n.c2[0] + HUB.x) / 8,
  y: (n.y + 3 * n.c1[1] + 3 * n.c2[1] + HUB.y) / 8,
});

const pct = (x, y) => ({ left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%` });

const TERMINAL = [
  { text: "/import file-name=servidor.rsc", prompt: true },
  { text: "[OK] CA ca-VPN creada y firmada" },
  { text: "[OK] Servidor OVPN activo en 1194/udp" },
  { text: "[OK] 4 usuarios dados de alta" },
];

/** Posiciona un elemento HTML centrado en (x, y) del lienzo. */
const At = ({ x, y, className = "", children }) => (
  <div className={`absolute ${className}`} style={pct(x, y)}>
    <div className="-translate-x-1/2 -translate-y-1/2">{children}</div>
  </div>
);

const NetworkScene = () => {
  const scope = useRef(null);

  useGSAP(
    () => {
      const q = gsap.utils.selector(scope);
      // matchMedia creado dentro de useGSAP: se revierte solo al desmontar.
      const mm = gsap.matchMedia();

      mm.add(
        {
          motion: "(prefers-reduced-motion: no-preference)",
          reduce: "(prefers-reduced-motion: reduce)",
          fine: "(pointer: fine)",
        },
        (ctx) => {
          const { motion, reduce, fine } = ctx.conditions;

          // Sin animaciones: todo visible y quieto, sin paquetes viajando.
          if (reduce) {
            gsap.set(q(".hs-packet"), { autoAlpha: 0 });
            return;
          }
          if (!motion) return;

          // ---------- Entrada (una sola vez) ----------
          const links = q(".hs-link");
          gsap.set(links, { strokeDasharray: 1, strokeDashoffset: 1 });
          gsap.set(q(".hs-flow, .hs-packet"), { autoAlpha: 0 });

          const intro = gsap.timeline({ defaults: { ease: "power3.out" } });
          intro
            .from(q(".hs-hub"), { scale: 0.55, autoAlpha: 0, duration: 0.9, ease: "back.out(1.7)" })
            .to(links, { strokeDashoffset: 0, duration: 0.9, stagger: 0.12, ease: "power2.inOut" }, 0.25)
            .from(q(".hs-node"), { y: 14, scale: 0.85, autoAlpha: 0, duration: 0.6, stagger: 0.1 }, 0.55)
            .from(q(".hs-lock"), { scale: 0, autoAlpha: 0, duration: 0.45, stagger: 0.08, ease: "back.out(2.5)" }, 0.95)
            .to(q(".hs-flow"), { autoAlpha: 1, duration: 0.6 }, 1.05)
            .to(q(".hs-packet"), { autoAlpha: 1, duration: 0.4, stagger: 0.05 }, 1.1)
            .from(q(".hs-terminal"), { y: 28, autoAlpha: 0, duration: 0.7 }, 1.15);

          // La terminal "escribe" cada linea: recorte que avanza por pasos.
          q(".hs-type").forEach((el) => {
            intro.fromTo(
              el,
              { clipPath: "inset(0% 100% 0% 0%)" },
              {
                clipPath: "inset(0% 0% 0% 0%)",
                duration: Math.min(0.55, el.textContent.length * 0.016),
                ease: `steps(${el.textContent.length})`,
              },
              ">+0.08",
            );
          });
          intro.from(q(".hs-chip"), { y: -12, scale: 0.9, autoAlpha: 0, duration: 0.55, ease: "back.out(2)" }, ">-0.1");

          // ---------- Bucles (se pausan fuera de pantalla) ----------
          const loops = [];

          // Paquetes: dos por tunel, uno hacia el router y otro de vuelta.
          q(".hs-packet").forEach((el, i) => {
            const path = q(`#hs-path-${el.dataset.link}`)[0];
            const length = path.getTotalLength();
            const back = el.dataset.dir === "back";
            const pos = { t: 0 };
            const place = () => {
              const p = path.getPointAtLength((back ? 1 - pos.t : pos.t) * length);
              el.setAttribute("transform", `translate(${p.x} ${p.y})`);
            };
            place();
            loops.push(
              gsap.to(pos, {
                t: 1,
                duration: 2.6 + (i % 3) * 0.5,
                ease: "none",
                repeat: -1,
                delay: (i * 0.37) % 2.2,
                onUpdate: place,
              }),
            );
          });

          // Trazo discontinuo que "fluye" por los tuneles.
          loops.push(gsap.to(q(".hs-flow"), { strokeDashoffset: -96, duration: 2.4, ease: "none", repeat: -1 }));

          // Ondas alrededor del router.
          q(".hs-ring").forEach((el, i) => {
            loops.push(
              gsap.fromTo(
                el,
                { scale: 1, autoAlpha: 0.55, transformOrigin: "50% 50%" },
                { scale: 2.1, autoAlpha: 0, duration: 3, ease: "sine.out", repeat: -1, delay: i },
              ),
            );
          });

          // Los dispositivos flotan un poco, cada uno a su ritmo.
          q(".hs-float").forEach((el, i) => {
            loops.push(
              gsap.to(el, { y: i % 2 ? 7 : -7, duration: 2.6 + i * 0.35, ease: "sine.inOut", yoyo: true, repeat: -1 }),
            );
          });

          // Cursor de la terminal.
          loops.push(gsap.to(q(".hs-caret"), { autoAlpha: 0, duration: 0.5, ease: "steps(1)", repeat: -1, yoyo: true }));

          const io = new IntersectionObserver(([entry]) => {
            loops.forEach((t) => (entry.isIntersecting ? t.resume() : t.pause()));
          });
          io.observe(scope.current);

          // ---------- Parallax con el raton (solo escritorio) ----------
          let onMove;
          const host = scope.current.closest("section") ?? scope.current;
          if (fine) {
            const layers = [
              [q(".hs-layer-back")[0], 8],
              [q(".hs-layer-mid")[0], 16],
              [q(".hs-layer-front")[0], 26],
            ].map(([el, depth]) => ({
              depth,
              x: gsap.quickTo(el, "x", { duration: 0.9, ease: "power3" }),
              y: gsap.quickTo(el, "y", { duration: 0.9, ease: "power3" }),
            }));
            onMove = (e) => {
              const r = host.getBoundingClientRect();
              const px = (e.clientX - r.left) / r.width - 0.5;
              const py = (e.clientY - r.top) / r.height - 0.5;
              layers.forEach((l) => {
                l.x(px * l.depth);
                l.y(py * l.depth);
              });
            };
            host.addEventListener("pointermove", onMove);
          }

          return () => {
            io.disconnect();
            if (onMove) host.removeEventListener("pointermove", onMove);
          };
        },
      );
    },
    { scope },
  );

  return (
    <div ref={scope} className="relative w-full max-w-[40rem] mx-auto aspect-[560/480] select-none" aria-hidden="true">
      {/* ---------- Capa trasera: tuneles y paquetes ---------- */}
      <svg viewBox={`0 0 ${W} ${H}`} className="hs-layer-back absolute inset-0 w-full h-full overflow-visible">
        <defs>
          <linearGradient id="hs-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#38bdf8" />
            <stop offset="100%" stopColor="#6366f1" />
          </linearGradient>
          <radialGradient id="hs-glow">
            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Ondas del router */}
        {[0, 1, 2].map((i) => (
          <circle key={i} className="hs-ring" cx={HUB.x} cy={HUB.y} r="58" fill="none" stroke="#38bdf8" strokeWidth="1.2" />
        ))}

        {NODES.map((n) => (
          <g key={n.id}>
            {/* Trazo base (se dibuja en la entrada) */}
            <path
              id={`hs-path-${n.id}`}
              className="hs-link"
              d={pathOf(n)}
              pathLength="1"
              fill="none"
              stroke="url(#hs-grad)"
              strokeOpacity="0.55"
              strokeWidth="1.6"
            />
            {/* Trazo que fluye */}
            <path
              className="hs-flow"
              d={pathOf(n)}
              fill="none"
              stroke="url(#hs-grad)"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeDasharray="2 14"
            />
          </g>
        ))}

        {NODES.flatMap((n) =>
          ["to", "back"].map((dir) => (
            <g key={`${n.id}-${dir}`} className="hs-packet" data-link={n.id} data-dir={dir}>
              <circle r="9" fill="url(#hs-glow)" />
              <circle r="3.2" fill={dir === "to" ? "#22d3ee" : "#a5b4fc"} />
            </g>
          )),
        )}
      </svg>

      {/* ---------- Capa media: router, dispositivos y candados ---------- */}
      <div className="hs-layer-mid absolute inset-0">
        {NODES.map((n) => {
          const m = midOf(n);
          return (
            <At key={`lock-${n.id}`} x={m.x} y={m.y}>
              <span className="hs-lock grid place-items-center w-7 h-7 rounded-full bg-white dark:bg-slate-900 border border-sky-300/70 dark:border-sky-400/40 text-sky-600 dark:text-sky-300 shadow-md shadow-sky-500/20">
                <LuLock className="w-3.5 h-3.5" />
              </span>
            </At>
          );
        })}

        <At x={HUB.x} y={HUB.y}>
          <div className="hs-hub relative grid place-items-center w-28 h-28 sm:w-32 sm:h-32 rounded-[2rem] bg-gradient-to-br from-sky-500 via-cyan-500 to-indigo-500 p-[2px] shadow-[0_20px_60px_-15px_rgba(14,165,233,0.65)]">
            <div className="w-full h-full rounded-[calc(2rem-2px)] bg-white/90 dark:bg-slate-950/90 backdrop-blur-md grid place-items-center text-center">
              <div>
                <LuRouter className="mx-auto w-9 h-9 text-sky-600 dark:text-sky-300" />
                <p className="mt-1 text-[13px] font-extrabold text-slate-800 dark:text-white leading-none">MikroTik</p>
                <p className="mt-1 text-[10px] font-semibold text-slate-500 dark:text-slate-400">OpenVPN</p>
              </div>
            </div>
          </div>
        </At>

        {NODES.map((n) => {
          const Icon = n.icon;
          return (
            <At key={n.id} x={n.x} y={n.y}>
              <div className="hs-node">
                <div className="hs-float flex items-center gap-2.5 rounded-2xl px-3 py-2.5 bg-white/85 dark:bg-slate-900/80 backdrop-blur-md border border-white dark:border-white/10 shadow-[0_14px_40px_-18px_rgba(2,8,23,0.45)]">
                  <span className="grid place-items-center w-9 h-9 rounded-xl bg-sky-500/12 text-sky-600 dark:text-sky-300">
                    <Icon className="w-5 h-5" />
                  </span>
                  <span className="hidden sm:block leading-tight pr-1">
                    <span className="block text-xs font-bold text-slate-800 dark:text-white">{n.label}</span>
                    <span className="block text-[10px] font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">{n.sub}</span>
                  </span>
                </div>
              </div>
            </At>
          );
        })}
      </div>

      {/* ---------- Capa delantera: terminal y aviso de perfiles ---------- */}
      <div className="hs-layer-front absolute inset-0 pointer-events-none">
        <div className="hs-terminal absolute left-0 -bottom-6 sm:-bottom-8 w-[74%] sm:w-[64%] rounded-2xl overflow-hidden bg-[#0b1120]/95 border border-sky-400/25 shadow-[0_30px_70px_-25px_rgba(2,8,23,0.8)]">
          <div className="flex items-center gap-1.5 px-3.5 py-2 border-b border-white/10">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-400/80" />
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400/80" />
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400/80" />
            <span className="ml-2 text-[10px] font-mono text-slate-500">New Terminal</span>
          </div>
          <div className="px-3.5 py-3 font-mono text-[10px] sm:text-[11px] leading-relaxed space-y-0.5">
            {TERMINAL.map((l) => (
              <div key={l.text} className="whitespace-nowrap">
                <span className="hs-type inline-block">
                  {l.prompt ? (
                    <>
                      <span className="text-sky-400">[admin@MikroTik] &gt; </span>
                      <span className="text-slate-200">{l.text}</span>
                    </>
                  ) : (
                    <>
                      <span className="text-emerald-400">{l.text.slice(0, 4)}</span>
                      <span className="text-slate-300">{l.text.slice(4)}</span>
                    </>
                  )}
                </span>
              </div>
            ))}
            <span className="hs-caret inline-block w-1.5 h-3 bg-sky-400 align-middle" />
          </div>
        </div>

        <div className="hs-chip absolute right-0 sm:-right-2 top-[2%] sm:top-[-2%] flex items-center gap-2 rounded-full pl-2 pr-3.5 py-1.5 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-emerald-400/40 shadow-lg shadow-emerald-500/15">
          <span className="grid place-items-center w-6 h-6 rounded-full bg-emerald-500 text-white">
            <LuCheck className="w-3.5 h-3.5" />
          </span>
          <LuFileKey className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          <span className="text-xs font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap">4 perfiles .ovpn</span>
        </div>
      </div>
    </div>
  );
};

export default NetworkScene;
