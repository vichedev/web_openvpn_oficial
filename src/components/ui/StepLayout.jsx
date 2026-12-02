// ============================================================================
//  StepLayout — armazon de un flujo por pasos (sin scroll largo).
//
//  Lo comparten el asistente de servidor nuevo (/asistente/...) y "Anadir
//  clientes" (/agregar-clientes/...): cada uno con sus pasos, su resumen y su
//  propia sesion. A la izquierda, la navegacion con el estado de cada paso y
//  el resumen; a la derecha, el contenido del paso actual con Anterior /
//  Siguiente. En movil la navegacion pasa a una fila superior.
//
//  Cada paso es una URL propia (basePath/id): el boton "atras" del navegador y
//  los enlaces directos funcionan.
// ============================================================================
import React, { useEffect } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { LuArrowLeft, LuArrowRight, LuCheck } from "react-icons/lu";

const StepIcon = ({ n, done, active }) => (
  <span
    aria-hidden="true"
    className={`grid place-items-center w-8 h-8 rounded-full text-sm font-bold shrink-0 transition-colors ${
      done
        ? "bg-emerald-500 text-white"
        : active
          ? "bg-sky-500 text-white"
          : "bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400"
    }`}
  >
    {done ? <LuCheck className="w-4 h-4" strokeWidth={3} /> : n}
  </span>
);

/** Resumen permanente del flujo. rows: [{ label, value, warn? }] */
export const SummaryCard = ({ rows }) => (
  <div className="glass rounded-2xl p-4">
    <h3 className="text-xs uppercase tracking-wide text-slate-400 dark:text-slate-500 mb-3">
      Resumen
    </h3>
    <dl className="space-y-2">
      {rows.map((f) => (
        <div key={f.label} className="flex items-baseline justify-between gap-3">
          <dt className="text-xs text-slate-500 dark:text-slate-400">{f.label}</dt>
          <dd
            className={`text-xs font-semibold text-right truncate tabular-nums ${
              f.warn ? "text-amber-600 dark:text-amber-400" : "text-slate-700 dark:text-slate-200"
            }`}
            title={String(f.value)}
          >
            {f.value}
          </dd>
        </div>
      ))}
    </dl>
  </div>
);

/**
 * @param {string}  eyebrow   Etiqueta sobre el titulo ("Asistente de VPN").
 * @param {Array}   steps     [{ id, n, label, hint }]
 * @param {Object}  state     { [id]: boolean } pasos completos.
 * @param {string}  current   id del paso actual.
 * @param {string}  basePath  "/asistente" -> los pasos son /asistente/<id>.
 * @param {React.ReactNode} summary  Tarjeta de resumen.
 * @param {React.ReactNode} footer   Debajo del resumen (p. ej. terminar sesion).
 */
const StepLayout = ({
  eyebrow,
  title,
  description,
  steps,
  state,
  current,
  basePath,
  summary,
  footer,
  navLabel = "Pasos",
  children,
  next,
  prev,
  nextDisabled,
}) => {
  const navigate = useNavigate();
  const doneCount = Object.values(state).filter(Boolean).length;

  // Al cambiar de paso (menu, Anterior/Siguiente o "atras" del navegador) el
  // contenido nuevo se ve desde el principio, no a la altura del scroll previo.
  // "instant": sin la animacion de scroll-behavior: smooth del html.
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [current]);

  return (
    <div className="page-bg pt-24 pb-20">
      <div className="aurora">
        <span className="aurora-blob b1" />
        <span className="aurora-blob b2" />
        <span className="aurora-blob b3" />
      </div>

      <div className="container mx-auto px-4 relative z-10">
        {/* Encabezado */}
        <div className="max-w-6xl mx-auto mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="eyebrow">{eyebrow}</span>
            <h1 className="mt-3 text-3xl md:text-4xl font-extrabold tracking-tight text-slate-800 dark:text-white">
              {title}
            </h1>
            {description && (
              <p className="mt-1.5 text-slate-600 dark:text-slate-300 max-w-2xl">{description}</p>
            )}
          </div>
          <div className="text-right">
            <p className="text-xs uppercase tracking-wide text-slate-400 dark:text-slate-500">
              Progreso
            </p>
            <p className="text-2xl font-extrabold text-slate-800 dark:text-white tabular-nums">
              {doneCount}
              <span className="text-slate-400 dark:text-slate-500 text-lg">/{steps.length}</span>
            </p>
          </div>
        </div>

        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-[15rem_1fr] gap-6">
          {/* ---------- Navegacion de pasos ---------- */}
          {/* Fijo al hacer scroll: solo se desplaza el contenido. Si la ventana es
              muy baja, el propio menu tiene su scroll en vez de quedar cortado. */}
          <aside className="lg:sticky lg:top-24 lg:self-start lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto space-y-4 p-1 -m-1">
            <nav aria-label={navLabel} className="glass rounded-2xl p-2">
              <ol className="flex lg:flex-col gap-1 overflow-x-auto">
                {steps.map((s) => {
                  const done = state[s.id];
                  const active = current === s.id;
                  return (
                    <li key={s.id} className="flex-1 lg:flex-none">
                      <NavLink
                        to={`${basePath}/${s.id}`}
                        className={`flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors ${
                          active ? "bg-sky-500/10 ring-1 ring-sky-400/50" : "hover:bg-slate-500/5"
                        }`}
                        aria-current={active ? "step" : undefined}
                      >
                        <StepIcon n={s.n} done={done} active={active} />
                        <span className="min-w-0 hidden sm:block">
                          <span
                            className={`block text-sm font-bold leading-tight ${
                              active
                                ? "text-sky-700 dark:text-sky-300"
                                : "text-slate-700 dark:text-slate-200"
                            }`}
                          >
                            {s.label}
                          </span>
                          <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {s.hint}
                          </span>
                        </span>
                      </NavLink>
                    </li>
                  );
                })}
              </ol>
            </nav>

            <div className="hidden lg:block space-y-3">
              {summary}
              {footer}
            </div>
          </aside>

          {/* ---------- Contenido del paso ---------- */}
          <div className="min-w-0">
            <motion.div
              key={current}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
              className="space-y-5"
            >
              {children}
            </motion.div>

            {/* ---------- Navegacion inferior ---------- */}
            {(prev || next) && (
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
                {prev ? (
                  <button
                    type="button"
                    onClick={() => navigate(`${basePath}/${prev.id}`)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-500/10 transition-colors"
                  >
                    <LuArrowLeft className="w-4 h-4" />
                    {prev.label}
                  </button>
                ) : (
                  <span />
                )}

                {next && (
                  <button
                    type="button"
                    onClick={() => navigate(`${basePath}/${next.id}`)}
                    disabled={nextDisabled}
                    className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-bold text-white bg-gradient-to-r from-sky-500 to-cyan-500 hover:from-sky-600 hover:to-cyan-600 shadow-lg shadow-cyan-500/25 transition-all enabled:hover:-translate-y-0.5 disabled:opacity-40 disabled:cursor-not-allowed"
                    title={nextDisabled ? "Completa este paso para continuar" : undefined}
                  >
                    {next.label}
                    <LuArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}

            <div className="lg:hidden mt-6 space-y-3">
              {summary}
              {footer}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default StepLayout;
