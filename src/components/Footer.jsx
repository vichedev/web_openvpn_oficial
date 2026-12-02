// ============================================================================
//  Footer — mismo lenguaje visual que la portada: banda de llamada a la
//  accion, columnas de enlaces, contacto por correo y patrocinador.
//
//  Sin framer-motion: el pie se carga en todas las paginas (tambien en la
//  portada, que anima con GSAP) y no necesita animaciones de entrada.
// ============================================================================
import React, { useState } from "react";
import { Link } from "react-router-dom";
import {
  LuArrowRight,
  LuArrowUp,
  LuUserPlus,
  LuMail,
  LuCopy,
  LuCheck,
  LuCloudOff,
  LuShieldCheck,
  LuServerCog,
} from "react-icons/lu";
import { CONTACT_EMAIL, CONTACT_MAILTO } from "../utils/contact";

const COLUMNS = [
  {
    title: "Asistente",
    links: [
      { to: "/asistente/servidor", label: "Servidor", n: 1 },
      { to: "/asistente/usuarios", label: "Usuarios", n: 2 },
      { to: "/asistente/scripts", label: "Scripts", n: 3 },
      { to: "/asistente/perfiles", label: "Perfiles .ovpn", n: 4 },
    ],
  },
  {
    title: "Recursos",
    links: [
      { to: "/agregar-clientes/servidor", label: "Añadir clientes" },
      { to: "/manual", label: "Manual" },
      { to: "/manual#problemas", label: "Solución de problemas" },
      { to: "/caracteristicas", label: "Características" },
      { to: "/descargas", label: "Descargas" },
    ],
  },
];

const BADGES = [
  { icon: LuCloudOff, label: "Sin backend" },
  { icon: LuShieldCheck, label: "AES-256" },
  { icon: LuServerCog, label: "RouterOS 6 y 7" },
];

/** Correo con boton de copiar (por si no hay cliente de correo configurado). */
const EmailCard = () => {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(CONTACT_EMAIL);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* sin permiso de portapapeles: el enlace mailto sigue disponible */
    }
  };

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
      <p className="text-sm text-slate-400">¿Dudas, soporte o una instalación a medida?</p>
      <div className="mt-3 flex items-center gap-2">
        <a
          href={CONTACT_MAILTO}
          className="group flex-1 min-w-0 inline-flex items-center gap-3 rounded-xl bg-gradient-to-r from-sky-500 to-cyan-500 px-4 py-3 text-white font-semibold shadow-lg shadow-sky-500/25 transition-all hover:-translate-y-0.5 hover:shadow-sky-500/40"
        >
          <LuMail className="w-5 h-5 shrink-0" />
          <span className="truncate">{CONTACT_EMAIL}</span>
        </a>
        <button
          type="button"
          onClick={copy}
          aria-label={copied ? "Correo copiado" : "Copiar el correo"}
          title={copied ? "Copiado" : "Copiar el correo"}
          className={`grid place-items-center w-12 h-12 shrink-0 rounded-xl border transition-colors ${
            copied
              ? "border-emerald-400/50 bg-emerald-500/15 text-emerald-300"
              : "border-white/10 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white"
          }`}
        >
          {copied ? <LuCheck className="w-5 h-5" /> : <LuCopy className="w-5 h-5" />}
        </button>
      </div>
      <span className="sr-only" role="status" aria-live="polite">
        {copied ? "Correo copiado al portapapeles" : ""}
      </span>
    </div>
  );
};

const Footer = () => (
  <footer className="relative overflow-hidden bg-[#070b16] text-slate-300">
    {/* Luces y linea superior */}
    <div aria-hidden="true" className="pointer-events-none absolute -top-40 left-1/2 -translate-x-1/2 w-[48rem] h-80 rounded-full bg-sky-500/15 blur-[120px]" />
    <div aria-hidden="true" className="pointer-events-none absolute bottom-0 -right-40 w-[30rem] h-72 rounded-full bg-indigo-500/10 blur-[120px]" />
    <div aria-hidden="true" className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-sky-400/60 to-transparent" />
    <div aria-hidden="true" className="footer-grid" />

    <div className="container mx-auto px-4 relative z-10 max-w-7xl">
      {/* ---------- Llamada a la accion ---------- */}
      <div className="py-14 grid md:grid-cols-[1fr_auto] gap-8 items-center border-b border-white/10">
        <div>
          <h2 className="text-3xl md:text-4xl font-extrabold tracking-tight text-white">
            ¿Listo para montar <span className="text-gradient">tu VPN</span>?
          </h2>
          <p className="mt-2 text-slate-400 max-w-xl">
            Un servidor en tu MikroTik y un .ovpn por persona, en unos minutos y sin comandos a mano.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <Link to="/asistente/servidor" className="btn-vpn group">
            Crear mi VPN
            <LuArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
          </Link>
          <Link
            to="/agregar-clientes/servidor"
            className="inline-flex items-center justify-center gap-2 px-6 py-[0.9rem] rounded-[0.9rem] font-semibold text-slate-100 border border-white/15 bg-white/5 hover:bg-white/10 hover:border-sky-400/50 transition-colors"
          >
            <LuUserPlus className="w-4 h-4 text-sky-300" />
            Añadir clientes
          </Link>
        </div>
      </div>

      {/* ---------- Columnas ---------- */}
      <div className="py-14 grid grid-cols-2 gap-x-6 gap-y-12 lg:grid-cols-[1.35fr_0.8fr_0.9fr_1.3fr]">
        {/* Marca */}
        <div className="col-span-2 lg:col-span-1">
          <Link to="/" className="inline-flex items-center gap-3">
            <img src="/img/ico.png" alt="" className="w-11 h-11 object-contain" />
            <span className="text-2xl font-extrabold text-white">
              Open<span className="text-gradient">VPN</span>
            </span>
          </Link>
          <p className="mt-4 text-sm text-slate-400 leading-relaxed max-w-sm">
            Monta un servidor OpenVPN en tu MikroTik y da de alta a todos los usuarios que necesites. Los
            scripts y los perfiles se generan en tu navegador: ni los certificados ni las contraseñas salen de
            tu equipo.
          </p>
          <ul className="mt-5 flex flex-wrap gap-2">
            {BADGES.map(({ icon: Icon, label }) => (
              <li
                key={label}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-semibold text-slate-300"
              >
                <Icon className="w-3.5 h-3.5 text-sky-400" />
                {label}
              </li>
            ))}
          </ul>
        </div>

        {/* Enlaces */}
        {COLUMNS.map((col) => (
          <nav key={col.title} aria-label={col.title}>
            <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-slate-500">{col.title}</h3>
            <ul className="mt-5 space-y-3">
              {col.links.map((l) => (
                <li key={l.to}>
                  <Link
                    to={l.to}
                    className="group inline-flex items-center gap-2.5 text-sm text-slate-300 hover:text-white transition-colors"
                  >
                    {l.n ? (
                      <span className="grid place-items-center w-5 h-5 rounded-md bg-sky-500/15 text-[10px] font-bold text-sky-300 transition-colors group-hover:bg-sky-500 group-hover:text-white">
                        {l.n}
                      </span>
                    ) : (
                      <span className="w-1.5 h-1.5 rounded-full bg-sky-500/60 transition-transform group-hover:scale-150" />
                    )}
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}

        {/* Contacto + patrocinador */}
        <div className="col-span-2 lg:col-span-1 space-y-6">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-slate-500">Contacto</h3>
            <div className="mt-5">
              <EmailCard />
            </div>
          </div>
          <div>
            <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-slate-500">Patrocinador</h3>
            <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.04] px-5 py-4 flex items-center justify-center">
              <img
                src="/img/maat.png"
                alt="Grupo MAAT"
                className="h-20 w-auto opacity-85 hover:opacity-100 transition-opacity"
              />
            </div>
          </div>
        </div>
      </div>

      {/* ---------- Barra inferior ---------- */}
      <div className="py-6 border-t border-white/10 flex flex-col md:flex-row items-center justify-between gap-4 text-sm text-slate-500">
        <p className="text-center md:text-left">
          &copy; 2026 JhonnVic Tech. Todos los derechos reservados.
          <span className="hidden sm:inline"> · Compatible con RouterOS 6, 7.0–7.16 y 7.17+</span>
        </p>
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          className="group inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-slate-300 hover:text-white hover:border-sky-400/50 transition-colors"
        >
          Volver arriba
          <LuArrowUp className="w-4 h-4 transition-transform group-hover:-translate-y-0.5" />
        </button>
      </div>
    </div>
  </footer>
);

export default Footer;
