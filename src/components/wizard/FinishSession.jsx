// ============================================================================
//  FinishSession — cierra la configuración actual y deja todo listo para otra.
//
//  La sesión vive en sessionStorage: sobrevive a recargar la página, así que
//  hace falta una forma explícita de terminarla. Al cerrarla se borran los
//  datos del servidor, los usuarios y sus contraseñas, y el asistente vuelve
//  al paso 1 en blanco.
// ============================================================================
import React from "react";
import { useNavigate } from "react-router-dom";
import { useVpnConfig } from "../../hooks/useVpnConfig";
import { confirmarCierre } from "./confirmarCierre";
import { LuRotateCcw } from "react-icons/lu";

/**
 * Botón para terminar la sesión desde cualquier paso.
 *
 * Va en tono rose y con borde para que se distinga del resto, pero relleno
 * solo al pasar por encima: es una acción destructiva y no debe competir con
 * el botón principal de avanzar.
 */
export const FinishSessionLink = ({ className = "", to }) => {
  const { users, endSession } = useVpnConfig();
  const navigate = useNavigate();

  return (
    <button
      type="button"
      onClick={() => confirmarCierre({ users, endSession, navigate, ...(to ? { to } : {}) })}
      title="Borra la configuración actual y empieza otra desde cero"
      className={`group w-full inline-flex items-center justify-center gap-2 rounded-xl border-2 border-rose-400/60 bg-rose-500/10 px-4 py-2.5 text-sm font-bold text-rose-600 dark:text-rose-300 shadow-sm transition-all duration-200 hover:border-rose-500 hover:bg-rose-500 hover:text-white hover:shadow-lg hover:shadow-rose-500/30 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:ring-offset-2 ${className}`}
    >
      <span
        aria-hidden="true"
        className="inline-flex transition-transform duration-300 group-hover:-rotate-180"
      >
        <LuRotateCcw className="w-4 h-4" />
      </span>
      Terminar sesión
    </button>
  );
};

/** Tarjeta de cierre al final del asistente, cuando la VPN ya está lista. */
const FinishSession = () => {
  const { session, users, names, endSession } = useVpnConfig();
  const navigate = useNavigate();
  const isV6 = session.routerVersion === "v6";

  return (
    <section className="glass glass-topline rounded-2xl overflow-hidden">
      <header className="px-5 md:px-6 py-5 border-b border-slate-200/70 dark:border-white/10">
        <h2 className="text-lg font-bold text-slate-800 dark:text-white">VPN completada</h2>
        <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
          Cierra esta configuración cuando termines, para empezar otra desde cero.
        </p>
      </header>

      <div className="px-5 md:px-6 py-5">
        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-5">
          {[
            { label: "Servidor", value: session.publicIp || "—" },
            {
              label: "Puerto",
              value: `${session.port}/${isV6 ? "TCP" : session.protocol.toUpperCase()}`,
            },
            { label: "Usuarios", value: users.length },
            { label: "CA", value: `${names.ca}.crt` },
          ].map((d) => (
            <div key={d.label}>
              <dt className="text-[11px] uppercase tracking-wide text-slate-400 dark:text-slate-500">
                {d.label}
              </dt>
              <dd
                className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate tabular-nums"
                title={String(d.value)}
              >
                {d.value}
              </dd>
            </div>
          ))}
        </dl>

        <div className="rounded-xl border border-amber-200 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-900/15 p-4 mb-5">
          <p className="text-sm text-amber-800 dark:text-amber-300">
            <strong>Antes de terminar</strong>, comprueba que ya descargaste el script del
            servidor y los perfiles <code>.ovpn</code> de cada usuario. Al cerrar la sesión se
            borran los datos y las contraseñas: <strong>no se pueden recuperar</strong>.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <button
            type="button"
            onClick={() => confirmarCierre({ users, endSession, navigate })}
            className="bg-gradient-to-r from-rose-500 to-red-500 hover:from-rose-600 hover:to-red-600 text-white font-bold py-3 px-6 rounded-xl shadow-lg shadow-rose-500/25 transition-all hover:-translate-y-0.5"
          >
            Terminar sesión y configurar otra VPN
          </button>
          <button
            type="button"
            onClick={() => navigate("/asistente/servidor")}
            className="py-3 px-6 rounded-xl text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-500/10 transition-colors"
          >
            Seguir editando esta
          </button>
        </div>
      </div>
    </section>
  );
};

export default FinishSession;
