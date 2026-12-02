// ============================================================================
//  Hero — portada.
//
//  Arriba: titular con entrada por lineas (GSAP), llamadas a la accion y la
//  escena animada de la red (hero/NetworkScene). Debajo: los dos caminos de
//  la herramienta (servidor nuevo / servidor que ya funciona), que aparecen
//  al llegar con el scroll (IntersectionObserver + GSAP, sin ScrollTrigger).
//
//  Animaciones optimizadas: solo transform/opacity, bucles pausados fuera de
//  pantalla y nada de animacion con "reducir movimiento" activado.
// ============================================================================
import React, { useRef } from "react";
import { Link } from "react-router-dom";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import {
  LuRocket,
  LuArrowRight,
  LuUserPlus,
  LuBookOpen,
  LuCloudOff,
  LuShieldCheck,
  LuUsers,
  LuServerCog,
  LuCircleCheck,
} from "react-icons/lu";
import NetworkScene from "./hero/NetworkScene";

gsap.registerPlugin(useGSAP);

const TRUST = [
  { icon: LuCloudOff, label: "Sin backend", hint: "Todo ocurre en tu navegador" },
  { icon: LuShieldCheck, label: "AES-256", hint: "Certificados por usuario" },
  { icon: LuUsers, label: "Multiusuario", hint: "Un servidor, N usuarios" },
  { icon: LuServerCog, label: "RouterOS 6 y 7", hint: "Incluye 7.17+ multi-instancia" },
];

const PATHS = [
  {
    to: "/asistente/servidor",
    icon: LuServerCog,
    eyebrow: "Servidor nuevo",
    title: "Monta la VPN desde cero",
    desc: "El asistente crea la CA, el servidor, el pool, el perfil, el firewall y el NAT, y da de alta a todos tus usuarios.",
    points: ["Servidor", "Usuarios", "Scripts", "Perfiles .ovpn"],
    cta: "Abrir el asistente",
    accent: "from-sky-500 to-cyan-500",
  },
  {
    to: "/agregar-clientes/servidor",
    icon: LuUserPlus,
    eyebrow: "Servidor existente",
    title: "Añade clientes a tu VPN",
    desc: "Usuarios nuevos firmados con la CA que ya tiene el router y con el mismo perfil que los actuales. No toca el servidor, el firewall ni el NAT.",
    points: ["Usa tu CA", "Mismo perfil", "IP fija o del pool", "Sin cortes"],
    cta: "Añadir clientes",
    accent: "from-indigo-500 to-sky-500",
  },
];

const Hero = () => {
  const scope = useRef(null);

  useGSAP(
    () => {
      const q = gsap.utils.selector(scope);
      const mm = gsap.matchMedia();

      mm.add("(prefers-reduced-motion: no-preference)", () => {
        // ---------- Entrada del texto ----------
        gsap
          .timeline({ defaults: { ease: "power4.out" } })
          .from(q(".hx-eyebrow"), { y: 16, autoAlpha: 0, duration: 0.7 })
          .from(q(".hx-line"), { yPercent: 115, duration: 1.1, stagger: 0.12 }, 0.1)
          .from(q(".hx-fade"), { y: 22, autoAlpha: 0, duration: 0.8, stagger: 0.1 }, 0.55)
          .from(q(".hx-trust"), { y: 14, autoAlpha: 0, duration: 0.6, stagger: 0.07 }, 0.85);

        // ---------- Luces de fondo (bucle, pausado fuera de pantalla) ----------
        const orbs = q(".hx-orb").map((el, i) =>
          gsap.to(el, {
            x: i % 2 ? -60 : 70,
            y: i % 2 ? 40 : -50,
            scale: 1.12,
            duration: 9 + i * 2,
            ease: "sine.inOut",
            yoyo: true,
            repeat: -1,
          }),
        );
        const hero = q(".hx-hero")[0];
        const io = new IntersectionObserver(([e]) => orbs.forEach((t) => (e.isIntersecting ? t.resume() : t.pause())));
        io.observe(hero);

        // ---------- Tarjetas de abajo: aparecen al llegar, una sola vez ----------
        const reveal = q(".hx-reveal");
        gsap.set(reveal, { y: 40, autoAlpha: 0 });
        const ioReveal = new IntersectionObserver(
          (entries) => {
            const batch = entries.filter((e) => e.isIntersecting).map((e) => e.target);
            if (!batch.length) return;
            batch.forEach((el) => ioReveal.unobserve(el));
            gsap.to(batch, { y: 0, autoAlpha: 1, duration: 0.9, stagger: 0.12, ease: "power3.out" });
          },
          { rootMargin: "0px 0px -12% 0px" },
        );
        reveal.forEach((el) => ioReveal.observe(el));

        return () => {
          io.disconnect();
          ioReveal.disconnect();
        };
      });
    },
    { scope },
  );

  return (
    <div ref={scope} className="page-bg overflow-hidden">
      {/* ================= HERO ================= */}
      <section className="hx-hero relative min-h-[100svh] flex items-center pt-28 pb-24 lg:pb-16">
        {/* Fondo: rejilla con mascara + dos luces */}
        <div className="hero-grid" aria-hidden="true" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <span className="hx-orb absolute -top-24 -left-20 w-[30rem] h-[30rem] rounded-full bg-sky-400/30 dark:bg-sky-500/20 blur-[110px]" />
          <span className="hx-orb absolute top-1/3 -right-24 w-[28rem] h-[28rem] rounded-full bg-indigo-400/25 dark:bg-indigo-500/20 blur-[110px]" />
        </div>

        <div className="container mx-auto px-4 relative z-10">
          <div className="grid lg:grid-cols-[1.05fr_1fr] gap-14 lg:gap-10 items-center max-w-7xl mx-auto">
            {/* ---------- Texto ---------- */}
            <div className="text-center lg:text-left">
              <span className="hx-eyebrow eyebrow">
                <span className="relative flex w-2 h-2">
                  <span className="absolute inset-0 rounded-full bg-emerald-400 animate-ping opacity-60" />
                  <span className="relative w-2 h-2 rounded-full bg-emerald-400" />
                </span>
                OpenVPN para MikroTik · RouterOS 6 y 7
              </span>

              <h1 className="mt-6 font-extrabold tracking-tight leading-[1.04] text-slate-900 dark:text-white text-[2.6rem] sm:text-6xl xl:text-7xl">
                <span className="block overflow-hidden pb-1">
                  <span className="hx-line block">Tu VPN en</span>
                </span>
                <span className="block overflow-hidden pb-2">
                  <span className="hx-line block text-gradient">MikroTik,</span>
                </span>
                <span className="block overflow-hidden pb-1">
                  <span className="hx-line block">sin comandos.</span>
                </span>
              </h1>

              <p className="hx-fade mt-6 max-w-xl mx-auto lg:mx-0 text-base sm:text-lg leading-relaxed text-slate-600 dark:text-slate-300">
                Genera el script del servidor, da de alta a todos tus usuarios y descarga un{" "}
                <span className="font-semibold text-slate-800 dark:text-white">.ovpn</span> por persona. Ni los
                certificados ni las contraseñas salen de tu equipo.
              </p>

              <div className="hx-fade mt-9 flex flex-col sm:flex-row gap-3 justify-center lg:justify-start">
                <Link to="/asistente/servidor" className="btn-vpn group text-base">
                  <LuRocket className="w-5 h-5" />
                  Crear mi VPN
                  <LuArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                </Link>
                <Link to="/agregar-clientes/servidor" className="btn-ghost text-base">
                  <LuUserPlus className="w-5 h-5 text-sky-600 dark:text-sky-300" />
                  Añadir clientes
                </Link>
              </div>

              <Link
                to="/manual"
                className="hx-fade mt-5 inline-flex items-center gap-2 text-sm font-semibold text-slate-500 dark:text-slate-400 hover:text-sky-600 dark:hover:text-sky-300 transition-colors"
              >
                <LuBookOpen className="w-4 h-4" />
                ¿Primera vez? Lee el manual
              </Link>

              <ul className="mt-10 grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-xl mx-auto lg:mx-0">
                {TRUST.map(({ icon: Icon, label, hint }) => (
                  <li key={label} className="hx-trust flex flex-col items-center lg:items-start gap-1.5 text-center lg:text-left">
                    <span className="grid place-items-center w-9 h-9 rounded-xl bg-white/70 dark:bg-white/5 border border-white dark:border-white/10 text-sky-600 dark:text-sky-300 shadow-sm">
                      <Icon className="w-[18px] h-[18px]" />
                    </span>
                    <span className="text-sm font-bold text-slate-800 dark:text-white leading-tight">{label}</span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">{hint}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* ---------- Escena ---------- */}
            <div className="relative px-2 sm:px-6 lg:px-0 pb-8">
              <NetworkScene />
            </div>
          </div>
        </div>
      </section>

      {/* ================= DOS CAMINOS ================= */}
      <section className="relative pb-24">
        <div className="container mx-auto px-4 max-w-6xl">
          <div className="hx-reveal text-center mb-10">
            <span className="eyebrow">Elige cómo empezar</span>
            <h2 className="mt-4 text-3xl md:text-4xl font-extrabold tracking-tight text-slate-800 dark:text-white">
              Un servidor nuevo o uno que <span className="text-gradient">ya funciona</span>
            </h2>
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            {PATHS.map(({ to, icon: Icon, eyebrow, title, desc, points, cta, accent }) => (
              // La aparicion va en el envoltorio: glass-hover ya anima transform con CSS.
              <div key={to} className="hx-reveal">
                <Link
                  to={to}
                  className="group glass glass-hover glass-topline rounded-3xl p-7 md:p-8 flex flex-col h-full"
                >
                  <div className="flex items-center gap-4">
                    <span className={`grid place-items-center w-14 h-14 rounded-2xl bg-gradient-to-br ${accent} text-white shadow-lg shadow-sky-500/30`}>
                      <Icon className="w-7 h-7" />
                    </span>
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-sky-600 dark:text-sky-300">{eyebrow}</p>
                      <h3 className="text-xl md:text-2xl font-extrabold text-slate-800 dark:text-white">{title}</h3>
                    </div>
                  </div>
                  <p className="mt-5 text-slate-600 dark:text-slate-300 leading-relaxed">{desc}</p>
                  <ul className="mt-5 grid grid-cols-2 gap-2">
                    {points.map((p) => (
                      <li key={p} className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
                        <LuCircleCheck className="w-4 h-4 shrink-0 text-emerald-500" />
                        {p}
                      </li>
                    ))}
                  </ul>
                  <span className="mt-7 inline-flex items-center gap-2 font-bold text-sky-600 dark:text-sky-300">
                    {cta}
                    <LuArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1.5" />
                  </span>
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};

export default Hero;
