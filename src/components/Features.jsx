// ============================================================================
//  Caracteristicas — organizadas por lo que le importa a quien administra:
//  usuarios y accesos, seguridad, y red y compatibilidad. Cada grupo lleva su
//  titulo fijo a la izquierda (sticky) y sus tarjetas a la derecha. Debajo,
//  los archivos que genera la herramienta y unas cifras que son hechos del
//  producto (no metricas de marketing).
// ============================================================================
import React from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  LuUsers,
  LuUserPlus,
  LuServerCog,
  LuBan,
  LuCalendarClock,
  LuCloudOff,
  LuShieldCheck,
  LuKeyRound,
  LuFileKey,
  LuBrickWall,
  LuCpu,
  LuCalculator,
  LuRoute,
  LuStethoscope,
  LuNetwork,
  LuMonitorSmartphone,
  LuFileCode,
  LuFileArchive,
  LuSparkles,
  LuArrowRight,
  LuLock,
  LuGlobe,
} from "react-icons/lu";

const GROUPS = [
  {
    id: "usuarios",
    icon: LuUsers,
    title: "Usuarios y accesos",
    desc: "Un único servidor en el router y cada persona con su propio certificado: das de alta, quitas y caducas accesos sin tocar a los demás.",
    accent: "from-sky-500 to-cyan-500",
    items: [
      {
        icon: LuUsers,
        title: "Un servidor, muchos usuarios",
        desc: "Todos se conectan al mismo servidor y puerto. Lo único propio de cada uno es su certificado y su contraseña.",
      },
      {
        icon: LuUserPlus,
        title: "Altas sin cortes",
        desc: "El script de alta reutiliza la CA y el perfil existentes: quien ya está conectado no se entera.",
      },
      {
        icon: LuServerCog,
        title: "Servidores que ya funcionan",
        desc: "«Añadir clientes» crea usuarios nuevos firmados con la CA del router y con el perfil de los actuales, sin recrear nada.",
      },
      {
        icon: LuBan,
        title: "Revocación al instante",
        desc: "Borra las credenciales, corta la sesión activa y elimina el certificado de una persona concreta.",
      },
      {
        icon: LuCalendarClock,
        title: "Accesos temporales",
        desc: "Elige la caducidad de los certificados: al vencer, la conexión deja de funcionar sola.",
      },
    ],
  },
  {
    id: "seguridad",
    icon: LuShieldCheck,
    title: "Seguridad",
    desc: "Lo sensible nunca sale de tu equipo, y lo que entra al router está escapado y validado.",
    accent: "from-emerald-500 to-teal-500",
    items: [
      {
        icon: LuCloudOff,
        title: "Sin servidor detrás",
        desc: "Todo se genera en tu navegador. Los certificados que subes y las contraseñas no viajan a ninguna parte.",
      },
      {
        icon: LuShieldCheck,
        title: "Scripts a prueba de inyección",
        desc: "Cada dato se escapa antes de entrar al .rsc: una comilla en una contraseña no puede convertirse en un comando.",
      },
      {
        icon: LuKeyRound,
        title: "Contraseñas robustas",
        desc: "Generador criptográfico, medidor de robustez y la opción de no guardarlas en el navegador.",
      },
      {
        icon: LuFileKey,
        title: ".ovpn sin credenciales",
        desc: "Si vas a mandar el perfil por correo o mensajería, genéralo sin usuario ni contraseña dentro.",
      },
      {
        icon: LuBrickWall,
        title: "Firewall completo",
        desc: "Abre el puerto en input y permite el tránsito en forward, lo que suele faltar cuando conecta pero no navega.",
      },
    ],
  },
  {
    id: "red",
    icon: LuNetwork,
    title: "Red y compatibilidad",
    desc: "Scripts pensados para cada versión de RouterOS y una red comprobada antes de generar nada.",
    accent: "from-indigo-500 to-sky-500",
    items: [
      {
        icon: LuCpu,
        title: "RouterOS 6, 7 y 7.17+",
        desc: "Tres ramas explícitas: servidor único en 6 y 7.0–7.16, multi-instancia a partir de 7.17.",
      },
      {
        icon: LuCalculator,
        title: "Red validada de verdad",
        desc: "Comprueba la red, el pool y el gateway para que no acabes con rangos imposibles o solapados.",
      },
      {
        icon: LuRoute,
        title: "NAT que sí navega",
        desc: "src-nat a la IP pública (también detrás de CGNAT) y la interfaz de salida verificada antes de crear la regla.",
      },
      {
        icon: LuStethoscope,
        title: "Diagnóstico incluido",
        desc: "Un script de solo lectura revisa certificados, perfil, servidor, sesiones, firewall y NAT, y escribe un informe.",
      },
      {
        icon: LuGlobe,
        title: "Site-to-site",
        desc: "Enlaza otro MikroTik como un usuario más del servidor, con las rutas hacia las redes que elijas.",
      },
      {
        icon: LuMonitorSmartphone,
        title: "Multiplataforma",
        desc: "Perfiles .ovpn para Windows, macOS, Linux, Android e iOS con OpenVPN Connect.",
      },
    ],
  },
];

const OUTPUTS = [
  { icon: LuFileCode, name: "servidor-openvpn.rsc", desc: "Servidor completo + usuarios" },
  { icon: LuUserPlus, name: "añadir-usuarios.rsc", desc: "Altas sin tocar el servidor" },
  { icon: LuBan, name: "revocar_usuario.rsc", desc: "Corta un acceso" },
  { icon: LuStethoscope, name: "diagnostico.rsc", desc: "Informe de solo lectura" },
  { icon: LuFileKey, name: "usuario.ovpn", desc: "Un perfil por persona" },
  { icon: LuFileArchive, name: "vpn_…-usuarios.zip", desc: "Todos + credenciales.csv y LEEME.txt" },
];

const FACTS = [
  { value: "3", label: "ramas de RouterOS", icon: LuCpu },
  { value: "0", label: "datos enviados a servidores", icon: LuCloudOff },
  { value: "4", label: "scripts .rsc distintos", icon: LuFileCode },
  { value: "1", label: ".ovpn por persona", icon: LuLock },
];

const fade = (delay = 0) => ({
  initial: { opacity: 0, y: 22 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-60px" },
  transition: { duration: 0.6, delay, ease: [0.2, 0.7, 0.2, 1] },
});

const Features = () => (
  <div className="page-bg pt-28 pb-24">
    <div className="aurora">
      <span className="aurora-blob b1" />
      <span className="aurora-blob b2" />
      <span className="aurora-blob b3" />
    </div>

    <div className="container mx-auto px-4 relative z-10 max-w-6xl">
      {/* ---------- Encabezado ---------- */}
      <motion.header {...fade()} className="text-center mb-16">
        <span className="eyebrow">
          <LuSparkles className="w-3.5 h-3.5" />
          Características
        </span>
        <h1 className="mt-5 text-4xl md:text-6xl font-extrabold tracking-tight text-slate-800 dark:text-white">
          Todo lo que tu VPN <span className="text-gradient">necesita</span>
        </h1>
        <p className="mt-4 text-lg text-slate-600 dark:text-slate-300 max-w-2xl mx-auto">
          Del primer script del servidor al último perfil .ovpn, sin backend y sin comandos a mano.
        </p>

        <nav aria-label="Grupos de características" className="mt-8 flex flex-wrap justify-center gap-2">
          {GROUPS.map(({ id, icon: Icon, title }) => (
            <a
              key={id}
              href={`#${id}`}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-semibold glass-soft text-slate-700 dark:text-slate-200 hover:text-sky-600 dark:hover:text-sky-300 transition-colors"
            >
              <Icon className="w-4 h-4" />
              {title}
            </a>
          ))}
        </nav>
      </motion.header>

      {/* ---------- Grupos ---------- */}
      <div className="space-y-20">
        {GROUPS.map(({ id, icon: GroupIcon, title, desc, accent, items }) => (
          <section key={id} id={id} className="scroll-mt-28 grid lg:grid-cols-[18rem_1fr] gap-8 lg:gap-12">
            <motion.div {...fade()} className="lg:sticky lg:top-28 lg:self-start">
              <span className={`grid place-items-center w-14 h-14 rounded-2xl bg-gradient-to-br ${accent} text-white shadow-lg shadow-sky-500/25`}>
                <GroupIcon className="w-7 h-7" />
              </span>
              <h2 className="mt-5 text-2xl md:text-3xl font-extrabold tracking-tight text-slate-800 dark:text-white">
                {title}
              </h2>
              <p className="mt-3 text-slate-600 dark:text-slate-300 leading-relaxed">{desc}</p>
            </motion.div>

            <div className="grid sm:grid-cols-2 gap-5">
              {items.map(({ icon: Icon, title: t, desc: d }, i) => (
                // La entrada va en el envoltorio: framer deja un transform en
                // linea que anularia el levantamiento de glass-hover.
                <motion.div key={t} {...fade((i % 2) * 0.08)}>
                  <article className="group glass glass-hover rounded-2xl p-6 h-full">
                    <span className="grid place-items-center w-11 h-11 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-300 ring-1 ring-sky-500/20 transition-colors group-hover:bg-sky-500 group-hover:text-white">
                      <Icon className="w-5 h-5" />
                    </span>
                    <h3 className="mt-4 text-lg font-bold text-slate-800 dark:text-white">{t}</h3>
                    <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{d}</p>
                  </article>
                </motion.div>
              ))}
            </div>
          </section>
        ))}
      </div>

      {/* ---------- Lo que generas ---------- */}
      <motion.section {...fade()} className="mt-24 glass glass-topline rounded-3xl p-7 md:p-10">
        <div className="grid lg:grid-cols-[18rem_1fr] gap-8 lg:gap-12 items-start">
          <div>
            <h2 className="text-2xl md:text-3xl font-extrabold tracking-tight text-slate-800 dark:text-white">
              Lo que te llevas
            </h2>
            <p className="mt-3 text-slate-600 dark:text-slate-300 leading-relaxed">
              Scripts para importar en el router y los perfiles para cada persona, listos para descargar.
            </p>
          </div>
          <ul className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {OUTPUTS.map(({ icon: Icon, name, desc }) => (
              <li key={name} className="flex items-center gap-3 rounded-2xl glass-soft p-3.5">
                <span className="grid place-items-center w-10 h-10 shrink-0 rounded-xl bg-slate-900 text-sky-300 dark:bg-white/10">
                  <Icon className="w-5 h-5" />
                </span>
                <span className="min-w-0">
                  <span className="block font-mono text-[13px] font-semibold text-slate-800 dark:text-white truncate">{name}</span>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">{desc}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <dl className="mt-10 pt-8 border-t border-slate-200/70 dark:border-white/10 grid grid-cols-2 md:grid-cols-4 gap-6">
          {FACTS.map(({ value, label, icon: Icon }) => (
            <div key={label} className="text-center">
              <Icon className="mx-auto w-5 h-5 text-sky-500" />
              <dt className="sr-only">{label}</dt>
              <dd className="mt-2 text-4xl font-extrabold text-gradient tabular-nums">{value}</dd>
              <dd className="mt-1 text-xs text-slate-500 dark:text-slate-400">{label}</dd>
            </div>
          ))}
        </dl>
      </motion.section>

      {/* ---------- Llamada a la accion ---------- */}
      <motion.div {...fade()} className="mt-14 flex flex-col sm:flex-row gap-3 justify-center">
        <Link to="/asistente/servidor" className="btn-vpn group">
          Crear mi VPN
          <LuArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
        </Link>
        <Link to="/agregar-clientes/servidor" className="btn-ghost">
          <LuUserPlus className="w-4 h-4 text-sky-600 dark:text-sky-300" />
          Añadir clientes a un servidor existente
        </Link>
      </motion.div>
    </div>
  </div>
);

export default Features;
