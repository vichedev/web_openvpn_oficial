// ============================================================================
//  Descargas — OpenVPN Connect para cada sistema.
//
//  Detecta el sistema de quien visita y lo destaca arriba; debajo, todas las
//  plataformas, los tres pasos para conectarse con el .ovpn y la instalacion
//  detallada por sistema (pestañas).
// ============================================================================
import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { FaWindows, FaApple, FaAndroid, FaLinux, FaAppStoreIos } from "react-icons/fa6";
import {
  LuDownload,
  LuArrowUpRight,
  LuFileKey,
  LuKeyRound,
  LuPlug,
  LuMonitor,
  LuSmartphone,
  LuTerminal,
  LuBookOpen,
  LuSparkles,
  LuInfo,
} from "react-icons/lu";

const PLATFORMS = [
  {
    id: "windows",
    name: "Windows",
    icon: FaWindows,
    format: "Instalador .msi",
    link: "https://openvpn.net/downloads/openvpn-connect-v3-windows.msi",
    tile: "bg-[#0078D4] text-white",
  },
  {
    id: "mac",
    name: "macOS",
    icon: FaApple,
    format: "Instalador .dmg",
    link: "https://openvpn.net/downloads/openvpn-connect-v3-macos.dmg",
    tile: "bg-slate-900 text-white dark:bg-white dark:text-slate-900",
  },
  {
    id: "android",
    name: "Android",
    icon: FaAndroid,
    format: "Google Play",
    link: "https://play.google.com/store/apps/details?id=net.openvpn.openvpn",
    tile: "bg-[#3DDC84] text-slate-900",
  },
  {
    id: "ios",
    name: "iPhone y iPad",
    icon: FaAppStoreIos,
    format: "App Store",
    link: "https://apps.apple.com/app/openvpn-connect/id590379981",
    tile: "bg-gradient-to-br from-sky-400 to-blue-600 text-white",
  },
  {
    id: "linux",
    name: "Linux",
    icon: FaLinux,
    format: "Paquete .tar.gz",
    link: "https://openvpn.net/downloads/openvpn-connect-v3-linux.tar.gz",
    tile: "bg-amber-400 text-slate-900",
  },
];

/** Sistema de quien visita, por el user agent. null si no se reconoce. */
const detectPlatform = () => {
  if (typeof navigator === "undefined") return null;
  const ua = `${navigator.userAgentData?.platform ?? ""} ${navigator.userAgent ?? ""}`;
  if (/android/i.test(ua)) return "android";
  if (/iphone|ipad|ipod/i.test(ua)) return "ios";
  if (/mac/i.test(ua)) return "mac";
  if (/win/i.test(ua)) return "windows";
  if (/linux|x11|cros/i.test(ua)) return "linux";
  return null;
};

const CONNECT = [
  {
    icon: LuFileKey,
    title: "Importa tu .ovpn",
    desc: "Abre OpenVPN Connect y elige Importar perfil → Archivo. Cada persona usa solo el suyo.",
  },
  {
    icon: LuKeyRound,
    title: "Escribe tus datos",
    desc: "Usuario y contraseña. Si pide «Private Key Password», es esa misma contraseña.",
  },
  {
    icon: LuPlug,
    title: "Conecta",
    desc: "Activa el perfil. Si conecta pero no navega, el manual tiene la solución.",
  },
];

const GUIDES = [
  {
    id: "escritorio",
    label: "Windows y macOS",
    icon: LuMonitor,
    steps: [
      "Descarga el instalador y ejecútalo.",
      "Sigue el asistente de instalación (pide permisos de administrador).",
      "Abre OpenVPN Connect y acepta los términos.",
      "Importar perfil → Archivo: arrastra o elige tu .ovpn.",
      "Pulsa Conectar y escribe tu contraseña si te la pide.",
    ],
  },
  {
    id: "movil",
    label: "Android e iOS",
    icon: LuSmartphone,
    steps: [
      "Instala OpenVPN Connect desde Google Play o la App Store.",
      "Pásate el .ovpn al teléfono (correo, nube o cable).",
      "Ábrelo con OpenVPN Connect, o en la app: Importar → Archivo.",
      "Acepta la petición de crear una conexión VPN.",
      "Activa el perfil y escribe tu contraseña si te la pide.",
    ],
  },
  {
    id: "linux",
    label: "Linux",
    icon: LuTerminal,
    steps: [
      "Instala el cliente de tu distribución, por ejemplo: sudo apt install openvpn",
      "Guarda tu .ovpn en una carpeta que solo tú puedas leer.",
      "Conecta con: sudo openvpn --config usuario.ovpn",
      "Escribe usuario y contraseña cuando los pida.",
      "Para desconectar, Ctrl+C en esa terminal.",
    ],
  },
];

const fade = (delay = 0) => ({
  initial: { opacity: 0, y: 22 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-40px" },
  transition: { duration: 0.6, delay, ease: [0.2, 0.7, 0.2, 1] },
});

const Downloads = () => {
  const detected = useMemo(detectPlatform, []);
  const mine = PLATFORMS.find((p) => p.id === detected);
  const [guide, setGuide] = useState(
    detected === "android" || detected === "ios" ? "movil" : detected === "linux" ? "linux" : "escritorio",
  );
  const active = GUIDES.find((g) => g.id === guide);

  return (
    <div className="page-bg pt-28 pb-24">
      <div className="aurora">
        <span className="aurora-blob b1" />
        <span className="aurora-blob b2" />
        <span className="aurora-blob b3" />
      </div>

      <div className="container mx-auto px-4 relative z-10 max-w-6xl">
        {/* ---------- Encabezado ---------- */}
        <motion.header {...fade()} className="text-center mb-12">
          <span className="eyebrow">
            <LuDownload className="w-3.5 h-3.5" />
            Descargas
          </span>
          <h1 className="mt-5 text-4xl md:text-6xl font-extrabold tracking-tight text-slate-800 dark:text-white">
            Instala <span className="text-gradient">OpenVPN Connect</span>
          </h1>
          <p className="mt-4 text-lg text-slate-600 dark:text-slate-300 max-w-2xl mx-auto">
            El cliente oficial y gratuito de OpenVPN. Instálalo, importa el{" "}
            <span className="font-semibold text-slate-800 dark:text-white">.ovpn</span> que generaste y listo.
          </p>
        </motion.header>

        {/* ---------- Recomendado para este equipo ---------- */}
        {mine && (
          <motion.a
            {...fade(0.05)}
            href={mine.link}
            target="_blank"
            rel="noopener noreferrer"
            className="group relative block rounded-3xl p-[1.5px] bg-gradient-to-r from-sky-400 via-cyan-400 to-indigo-500 shadow-[0_30px_80px_-30px_rgba(14,165,233,0.6)] mb-10"
          >
            <div className="rounded-[calc(1.5rem-1.5px)] bg-white/90 dark:bg-[#0a1224]/95 backdrop-blur-xl p-6 md:p-8 flex flex-col md:flex-row items-center gap-6">
              <span className={`grid place-items-center w-20 h-20 shrink-0 rounded-3xl ${mine.tile} shadow-lg`}>
                <mine.icon className="w-10 h-10" />
              </span>
              <div className="flex-1 text-center md:text-left">
                <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sky-600 dark:text-sky-300">
                  <LuSparkles className="w-3.5 h-3.5" />
                  Recomendado para tu equipo
                </p>
                <h2 className="mt-1 text-2xl md:text-3xl font-extrabold text-slate-800 dark:text-white">
                  OpenVPN Connect para {mine.name}
                </h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{mine.format} · gratis · cliente oficial</p>
              </div>
              <span className="btn-vpn shrink-0">
                <LuDownload className="w-5 h-5" />
                Descargar
              </span>
            </div>
          </motion.a>
        )}

        {/* ---------- Todas las plataformas ---------- */}
        <section aria-labelledby="plataformas">
          <h2 id="plataformas" className="sr-only">
            Todas las plataformas
          </h2>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
            {PLATFORMS.map((p, i) => (
              <motion.div key={p.id} {...fade(i * 0.06)}>
                <a
                  href={p.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`group glass glass-hover rounded-2xl p-5 h-full flex flex-col items-center text-center ${
                    p.id === detected ? "ring-2 ring-sky-400/70" : ""
                  }`}
                >
                  <span className={`grid place-items-center w-14 h-14 rounded-2xl ${p.tile} shadow-md transition-transform duration-300 group-hover:scale-110`}>
                    <p.icon className="w-7 h-7" />
                  </span>
                  <h3 className="mt-4 font-bold text-slate-800 dark:text-white">{p.name}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{p.format}</p>
                  <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-sky-600 dark:text-sky-300">
                    Descargar
                    <LuArrowUpRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </span>
                </a>
              </motion.div>
            ))}
          </div>
        </section>

        {/* ---------- Conectarse en 3 pasos ---------- */}
        <motion.section {...fade()} className="mt-20">
          <h2 className="text-center text-2xl md:text-4xl font-extrabold tracking-tight text-slate-800 dark:text-white">
            Conéctate en <span className="text-gradient">3 pasos</span>
          </h2>
          <ol className="mt-10 grid md:grid-cols-3 gap-5 relative">
            {/* Linea que une los pasos (escritorio) */}
            <span
              aria-hidden="true"
              className="hidden md:block absolute top-7 left-[16%] right-[16%] h-px bg-gradient-to-r from-sky-400/0 via-sky-400/60 to-sky-400/0"
            />
            {CONNECT.map(({ icon: Icon, title, desc }, i) => (
              <li key={title} className="relative text-center px-4">
                <span className="relative mx-auto grid place-items-center w-14 h-14 rounded-2xl bg-gradient-to-br from-sky-500 to-cyan-500 text-white shadow-lg shadow-sky-500/30">
                  <Icon className="w-6 h-6" />
                  <span className="absolute -top-2 -right-2 grid place-items-center w-6 h-6 rounded-full bg-white dark:bg-slate-900 text-xs font-extrabold text-sky-600 dark:text-sky-300 ring-1 ring-sky-400/50">
                    {i + 1}
                  </span>
                </span>
                <h3 className="mt-4 text-lg font-bold text-slate-800 dark:text-white">{title}</h3>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-xs mx-auto">{desc}</p>
              </li>
            ))}
          </ol>
        </motion.section>

        {/* ---------- Instalacion por sistema ---------- */}
        <motion.section {...fade()} className="mt-20 glass glass-topline rounded-3xl p-6 md:p-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
            <div>
              <h2 className="text-2xl md:text-3xl font-extrabold tracking-tight text-slate-800 dark:text-white">
                Instalación paso a paso
              </h2>
              <p className="mt-1.5 text-slate-600 dark:text-slate-300">Elige tu sistema.</p>
            </div>
            <div role="tablist" aria-label="Sistema" className="inline-flex p-1 rounded-2xl bg-slate-200/60 dark:bg-white/5 self-start">
              {GUIDES.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  id={`tab-${id}`}
                  aria-selected={guide === id}
                  aria-controls={`panel-${id}`}
                  onClick={() => setGuide(id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-semibold transition-all ${
                    guide === id
                      ? "bg-white dark:bg-slate-800 text-sky-700 dark:text-sky-300 shadow"
                      : "text-slate-600 dark:text-slate-300 hover:text-sky-600 dark:hover:text-sky-300"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span className="hidden sm:inline">{label}</span>
                </button>
              ))}
            </div>
          </div>

          <AnimatePresence mode="wait">
            <motion.ol
              key={active.id}
              role="tabpanel"
              id={`panel-${active.id}`}
              aria-labelledby={`tab-${active.id}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.25 }}
              className="mt-8 grid md:grid-cols-2 gap-3"
            >
              {active.steps.map((s, i) => (
                <li key={s} className="flex gap-3 items-start rounded-2xl glass-soft p-4">
                  <span className="grid place-items-center shrink-0 w-7 h-7 rounded-lg bg-sky-500 text-white text-xs font-bold">
                    {i + 1}
                  </span>
                  <span className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed pt-0.5">{s}</span>
                </li>
              ))}
            </motion.ol>
          </AnimatePresence>

          <div className="mt-8 flex flex-col sm:flex-row sm:items-center gap-3 rounded-2xl border border-sky-200 dark:border-sky-500/30 bg-sky-50 dark:bg-sky-500/10 p-4 text-sm text-sky-800 dark:text-sky-200">
            <LuInfo className="w-5 h-5 shrink-0" />
            <p className="flex-1">
              ¿Conecta pero no navega, o pide una contraseña que no reconoces? El manual tiene una sección de
              solución de problemas.
            </p>
            <Link
              to="/manual#problemas"
              className="inline-flex items-center gap-1.5 font-bold text-sky-700 dark:text-sky-300 hover:underline whitespace-nowrap"
            >
              <LuBookOpen className="w-4 h-4" />
              Ver soluciones
            </Link>
          </div>
        </motion.section>
      </div>
    </div>
  );
};

export default Downloads;
