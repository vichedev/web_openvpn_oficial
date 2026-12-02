// ============================================================================
//  Manual de usuario.
//
//  Organizado por grupos (empezar, asistente, usar la VPN, servidor existente,
//  extras y ayuda) con un indice lateral fijo que marca la seccion visible
//  (scroll-spy) y un buscador que filtra secciones y preguntas frecuentes.
//  Cada seccion tiene su ancla (/manual#paso-1...), asi se puede enlazar.
// ============================================================================
import React, { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Link, useLocation } from "react-router-dom";
import {
  LuCompass,
  LuServer,
  LuUsers,
  LuSquareTerminal,
  LuFolderDown,
  LuFileKey,
  LuPlug,
  LuUserPlus,
  LuLink,
  LuLifeBuoy,
  LuLightbulb,
  LuChevronDown,
  LuSearch,
  LuX,
  LuBookOpen,
  LuArrowRight,
  LuDownload,
  LuCircleHelp,
} from "react-icons/lu";

// ---------------------------------------------------------------------------
//  Contenido
// ---------------------------------------------------------------------------
const GROUPS = [
  {
    label: "Empezar",
    sections: [
      {
        id: "antes",
        icon: LuCompass,
        title: "Antes de empezar",
        body: [
          "Vas a montar UN servidor OpenVPN dentro de tu MikroTik y a darle de alta tantos usuarios como necesites. Todos se conectan al mismo servidor y al mismo puerto: lo único propio de cada persona es su certificado y su contraseña.",
          "Todo el proceso está en la sección «Asistente», dividido en 4 pasos. Puedes ir y volver entre ellos cuando quieras: la barra lateral marca en verde los que ya están completos y el panel de resumen muestra siempre la configuración actual.",
        ],
        list: [
          "Necesitas acceso al MikroTik por Winbox o WebFig.",
          "Necesitas la IP pública del MikroTik (o un dominio DDNS que apunte a él).",
          "El puerto de OpenVPN debe estar abierto o redirigido hacia el router.",
          "Todo se genera en tu navegador: los certificados y las contraseñas no viajan a ningún servidor.",
        ],
      },
    ],
  },
  {
    label: "Asistente · servidor nuevo",
    sections: [
      {
        id: "paso-1",
        icon: LuServer,
        kicker: "Paso 1",
        title: "Servidor",
        body: [
          "Elige la versión de tu RouterOS y completa los datos. Compruébala en Winbox con /system resource print y mira la línea «version» (así, en inglés, como la muestra el router): elegir la rama equivocada da error de sintaxis al importar el script.",
        ],
        list: [
          "RouterOS 6 — solo TCP, cifrados clásicos, un único servidor OVPN.",
          "RouterOS 7.0 – 7.16 — UDP/TCP, un único servidor (incluye 7.15 y 7.16).",
          "RouterOS 7.17+ — multi-instancia: varias VPN independientes por router.",
          "IP pública o dominio, puerto y protocolo. El botón del dado junto al puerto sortea uno entre 10000 y 49151, fuera de los puertos conocidos y del rango que usa el propio router.",
          "Red VPN: el rango privado que se repartirá entre los usuarios. El botón del dado sortea una red /24 privada evitando las típicas de casa (192.168.0/1/88), que chocarían con la LAN de quien se conecte.",
          "Salida a Internet: por qué interfaz sale el tráfico de la VPN. RouterOS 7.24+ exige indicarlo en la regla de NAT. Elígela en el desplegable (listas como «WAN» o interfaces como ether1, pppoe-out1, lte1) o escribe cualquier otro nombre e indica si es Lista o Interfaz. Lo recomendado es la lista «WAN» (la de fábrica). El script comprueba que exista antes de crear nada.",
          "Caducidad de los certificados: útil para dar accesos temporales.",
        ],
        note: "El gateway y el pool se calculan solos a partir de la red. El pool arranca en la primera dirección utilizable, justo detrás del gateway (red 10.10.10.0/24 → gateway 10.10.10.1, pool 10.10.10.2-10.10.10.254).",
      },
      {
        id: "paso-2",
        icon: LuUsers,
        kicker: "Paso 2",
        title: "Usuarios",
        body: [
          "Añade a cada persona con su nombre y su contraseña. El botón «Generar» crea contraseñas seguras y el medidor avisa si la que escribiste es débil.",
        ],
        list: [
          "El nombre no admite espacios ni acentos: se limpia solo (Juan Pérez → JuanPerez).",
          "La contraseña hace dos cosas: autentica al usuario contra el router Y cifra su llave privada exportada. Mínimo 8 caracteres.",
          "Cada usuario genera dos archivos en el router: NOMBRE.crt y NOMBRE.key.",
          "El certificado CA es el mismo para todos: es lo que permite que un único servidor los valide a todos.",
        ],
        note: "Los contadores de arriba indican cuántos usuarios ya están en el router y cuántos quedan pendientes de aplicar.",
      },
      {
        id: "paso-3",
        icon: LuSquareTerminal,
        kicker: "Paso 3",
        title: "Scripts",
        body: [
          "Aquí obtienes cuatro scripts distintos, cada uno con su momento. Descarga el .rsc, súbelo a Files en WinBox/WebFig y ejecútalo desde New Terminal con /import file-name=<archivo>.rsc",
        ],
        list: [
          "Servidor + usuarios — la primera vez, o si cambiaste la configuración. Es reejecutable: la CA y el servidor no se recrean.",
          "Añadir usuarios — para altas posteriores. Reutiliza la CA y el perfil existentes: quien esté conectado no se entera.",
          "Comprobar la VPN — diagnóstico de solo lectura. Revisa certificados, pool, perfil, servidor, usuarios, sesiones activas, firewall y NAT, y escribe un informe en la terminal.",
          "Revocar acceso — corta el acceso de una persona: borra su /ppp secret, cierra su sesión y elimina su certificado. Al copiarlo o descargarlo, la web ofrece quitarlo de la lista: acéptalo, o el script «Servidor + usuarios» lo volvería a crear.",
        ],
        note: "Importar es mucho más fiable que pegar: el script lleva bloques condicionales :if y al pegarlo el terminal puede quedarse esperando llaves. El firmado tarda de 1 a 3 minutos por usuario en routers pequeños.",
      },
      {
        id: "descargar",
        icon: LuFolderDown,
        kicker: "Entre el 3 y el 4",
        title: "Descargar del router",
        toc: "Descargar del router",
        body: [
          "El script exporta los certificados automáticamente. En Winbox → Files encontrarás el archivo de la CA y, por cada usuario, su .crt y su .key. Arrástralos a tu computadora.",
        ],
        list: [
          "ca-….crt — la Autoridad Certificadora, la MISMA para todos los usuarios.",
          "NOMBRE.crt — el certificado de ese usuario.",
          "NOMBRE.key — su llave privada, cifrada con su contraseña.",
        ],
      },
      {
        id: "paso-4",
        icon: LuFileKey,
        kicker: "Paso 4",
        title: "Perfiles .ovpn",
        body: [
          "Arrastra de golpe TODOS los archivos que descargaste. La web los reparte sola entre tus usuarios por el nombre del archivo, y cada fila indica si esa persona ya está lista o qué le falta.",
          "Pulsa «Generar perfiles» y descárgalos: uno suelto desde su fila, o todos juntos en un ZIP.",
        ],
        list: [
          "Puedes soltar los archivos en varias tandas: se van acumulando.",
          "Las opciones de los perfiles están plegadas en «Ajustes avanzados»: los valores por defecto sirven y su título resume lo elegido.",
          "«Incluir usuario y contraseña dentro del .ovpn»: cómodo, pero quien abra el archivo las verá. Desactívalo si vas a repartirlos por correo o mensajería; OpenVPN las pedirá al conectar y la VPN funciona igual.",
          "«Enviar todo el tráfico por la VPN»: desactívalo para túnel dividido e indica qué redes deben ir por el túnel.",
          "El ZIP incluye además credenciales.csv (tabla de usuarios y contraseñas) y LEEME.txt (instrucciones para quien recibe el perfil).",
        ],
        note: "credenciales.csv lleva las contraseñas en texto plano: ese paquete es para el administrador. A cada persona se le entrega únicamente su archivo .ovpn.",
      },
    ],
  },
  {
    label: "Usar la VPN",
    sections: [
      {
        id: "conectar",
        icon: LuPlug,
        title: "Conectar los dispositivos",
        body: ["Instala OpenVPN Connect desde la sección «Descargas» e importa el archivo .ovpn."],
        list: [
          "Windows / macOS / Linux: OpenVPN Connect u OpenVPN GUI → Import file.",
          "Android / iOS: OpenVPN Connect → Import → desde archivo.",
          "«Private Key Password» es la contraseña de esa MISMA persona: MikroTik exporta la llave privada cifrada y esa clave es la que la abre.",
        ],
        note: "Cada usuario tiene SU propia llave privada, cifrada con SU propia contraseña. La clave de un usuario no abre la llave de otro. Lo único común a todos es el certificado de la CA, que ya va embebido dentro de cada .ovpn.",
      },
    ],
  },
  {
    label: "Servidor existente",
    sections: [
      {
        id: "anadir-clientes",
        icon: LuUserPlus,
        title: "Añadir clientes a un servidor que ya existe",
        toc: "Añadir clientes",
        body: [
          "Si el router ya tiene su servidor OpenVPN funcionando, no hace falta montarlo de nuevo ni pasar por el asistente: usa la sección «Añadir clientes» del menú. Los usuarios nuevos quedan igual que los que ya existen: misma CA, mismo servidor y puerto, mismo perfil y misma red.",
        ],
        list: [
          "Datos del servidor: versión de RouterOS, IP pública, puerto y protocolo, los mismos que usan los clientes actuales.",
          "CA (unidad de firma): la que ya existe; no se recrea ni se reexporta. Escribe su nombre o arrastra su .crt (se leen su nombre y caducidad y queda cargada para los .ovpn) o un .ovpn que ya conecta (además IP, puerto, protocolo y cifrado; su llave y contraseña se descartan).",
          "Red, IP del router y PPP - Profile: la página trae una guía de dónde mirar en Winbox. El perfil está en PPP → Secrets (columna Profile de un usuario que ya funciona); su Local Address en PPP → Profiles es la IP del router; el pool, en IP → Pool.",
          "IP de cada usuario nuevo: vacía = automática, se la da el pool del perfil como a los que ya existen. O una fija: dentro de la red, fuera del pool y que nadie use (PPP → Secrets y Active Connections).",
          "El script comprueba que la CA existe y tiene llave privada, firma a cada usuario con ella y crea su /ppp secret con el mismo perfil (y su IP si es fija). No toca la CA, el servidor, el pool, el firewall ni el NAT.",
          "Si un nombre o una IP ya están en uso en el router, ese usuario se omite en vez de pisar al que ya funciona.",
          "En «Perfiles .ovpn», si subiste la CA, suelta solo el .crt + .key de cada usuario nuevo.",
        ],
        note: "La CA debe tener su llave privada en ESTE router (flag K en System → Certificates). Si solo se importó su .crt, no puede firmar clientes nuevos y el script se detiene sin tocar nada.",
      },
    ],
  },
  {
    label: "Extras",
    sections: [
      {
        id: "site-to-site",
        icon: LuLink,
        title: "Enlazar otra sucursal",
        body: [
          "En el paso 3 hay un bloque plegable «Enlazar otro MikroTik (site-to-site)». El router remoto se conecta como un usuario más del mismo servidor.",
        ],
        list: [
          "Crea un usuario dedicado en el paso 2 (por ejemplo, sucursal-norte).",
          "Elige las redes del lado central que la sucursal debe alcanzar: se crean las rutas por el túnel.",
          "Sube los 3 archivos de ese usuario al router remoto y ejecuta el .rsc.",
        ],
      },
    ],
  },
];

const FAQ = [
  {
    q: "No conecta: se queda en timeout.",
    a: "La IP pública es incorrecta o el puerto está cerrado. Comprueba el reenvío de puertos hacia el MikroTik y que exista una regla en /ip firewall filter (chain=input) que abra ese puerto con el protocolo correcto: si el servidor es UDP, una regla TCP no sirve.",
  },
  {
    q: "Conecta pero se cae enseguida o falla la autenticación.",
    a: "Usuario o contraseña incorrectos. Revisa /ppp secret en el router. Si cambiaste la contraseña de alguien, hay que regenerar su script (para actualizar el /ppp secret y volver a exportar su .key) y su .ovpn: el .key antiguo sigue cifrado con la clave vieja.",
  },
  {
    q: "Me pide «Private Key Password» y no sé cuál es.",
    a: "Es la contraseña de ese usuario, la misma que aparece en la tabla de entrega del paso 4 y en credenciales.csv. Cada usuario tiene la suya: la de una persona no abre la llave de otra.",
  },
  {
    q: "Error de certificado / TLS handshake failed.",
    a: "Sube los 3 archivos de la MISMA exportación y del usuario correcto: el CA es común, pero el .crt y el .key son de cada persona. La web avisa si el nombre del archivo no coincide con el usuario al que se asignó.",
  },
  {
    q: "Conecta pero no hay Internet.",
    a: "Suele ser el NAT. Ejecuta el script «Comprobar la VPN» del paso 3: lista las reglas de srcnat con sus contadores. Si la que cubre la red VPN marca 0 paquetes mientras hay clientes conectados, no está haciendo match. Ojo con los routers que tienen la IP pública en la interfaz «lo» y salen por CGNAT: ahí la regla correcta es src-nat a esa IP pública, no masquerade.",
  },
  {
    q: "Conecta pero no resuelve nombres (no abre páginas).",
    a: "Falta el DNS en el cliente: MikroTik no envía servidores DNS por su cuenta. Rellena «DNS para los clientes» en el paso 1 y vuelve a generar el .ovpn, que los incluye como dhcp-option DNS.",
  },
  {
    q: "En RouterOS 7.17+ falla el handshake con AES-GCM.",
    a: "Es un fallo conocido de RouterOS con AES-*-GCM («cipher final failed»). Genera el .ovpn con un cifrado CBC, que es la opción por defecto de la web.",
  },
  {
    q: "RouterOS 6 no acepta UDP.",
    a: "Es correcto: RouterOS 6 solo soporta OpenVPN sobre TCP. Al elegir esa versión, el script y el .ovpn fuerzan TCP automáticamente.",
  },
  {
    q: "Elegí RouterOS 7.17+ y da error de sintaxis al importar.",
    a: "Tu router es anterior a 7.17: el modelo de varios servidores OVPN llegó en esa versión. Selecciona «RouterOS 7.0 – 7.16» y vuelve a generar el script.",
  },
  {
    q: "La VPN funcionaba y de pronto dejó de conectar.",
    a: "Comprueba la caducidad de los certificados: si elegiste un plazo corto en el paso 1, al vencer dejan de validar. El script «Comprobar la VPN» indica si los certificados siguen presentes y son de confianza.",
  },
];

const FLOW = [
  { id: "paso-1", n: 1, icon: LuServer, title: "Servidor", desc: "Datos del MikroTik, una sola vez." },
  { id: "paso-2", n: 2, icon: LuUsers, title: "Usuarios", desc: "Todas las personas que se conectarán." },
  { id: "paso-3", n: 3, icon: LuSquareTerminal, title: "Scripts", desc: "Se importan en el router." },
  { id: "paso-4", n: 4, icon: LuFileKey, title: "Perfiles", desc: "Un .ovpn por persona." },
];

const FAQ_ID = "problemas";

// ---------------------------------------------------------------------------
//  Utilidades
// ---------------------------------------------------------------------------
/** Minusculas y sin acentos: "Configuración" encuentra "configuracion". */
const fold = (s) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

const sectionText = (s) => fold([s.kicker, s.title, ...s.body, ...(s.list ?? []), s.note ?? ""].join(" "));

// ---------------------------------------------------------------------------
//  Piezas
// ---------------------------------------------------------------------------
const Section = ({ s }) => {
  const Icon = s.icon;
  return (
    <motion.section
      id={s.id}
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ duration: 0.5 }}
      className="scroll-mt-28 glass rounded-3xl p-6 md:p-8"
    >
      <header className="flex items-start gap-4">
        <span className="grid place-items-center w-12 h-12 shrink-0 rounded-2xl bg-gradient-to-br from-sky-500 to-cyan-500 text-white shadow-lg shadow-sky-500/25">
          <Icon className="w-6 h-6" />
        </span>
        <div className="min-w-0">
          {s.kicker && (
            <p className="text-xs font-bold uppercase tracking-wider text-sky-600 dark:text-sky-300">{s.kicker}</p>
          )}
          <h3 className="text-xl md:text-2xl font-extrabold tracking-tight text-slate-800 dark:text-white">{s.title}</h3>
        </div>
      </header>

      <div className="mt-5 space-y-3">
        {s.body.map((p) => (
          <p key={p} className="text-slate-600 dark:text-slate-300 leading-relaxed">
            {p}
          </p>
        ))}
      </div>

      {s.list && (
        <ul className="mt-5 space-y-2.5">
          {s.list.map((li) => (
            <li key={li} className="flex gap-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              <span aria-hidden="true" className="mt-2 w-1.5 h-1.5 shrink-0 rounded-full bg-sky-500" />
              <span>{li}</span>
            </li>
          ))}
        </ul>
      )}

      {s.note && (
        <div className="mt-6 flex gap-3 rounded-2xl border border-sky-200 dark:border-sky-500/25 bg-sky-50/80 dark:bg-sky-500/10 p-4 text-sm text-sky-900 dark:text-sky-200 leading-relaxed">
          <LuLightbulb aria-hidden="true" className="w-5 h-5 shrink-0 text-amber-500" />
          <p>{s.note}</p>
        </div>
      )}
    </motion.section>
  );
};

const FaqItem = ({ item, open, onToggle }) => (
  <div className="glass rounded-2xl overflow-hidden">
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      className="w-full flex items-center justify-between gap-4 p-4 md:p-5 text-left font-semibold text-slate-800 dark:text-white hover:bg-sky-500/5 transition-colors"
    >
      <span className="flex items-center gap-3">
        <LuCircleHelp aria-hidden="true" className="w-5 h-5 shrink-0 text-sky-500" />
        {item.q}
      </span>
      <LuChevronDown
        aria-hidden="true"
        className={`w-5 h-5 shrink-0 text-slate-400 transition-transform duration-300 ${open ? "rotate-180" : ""}`}
      />
    </button>
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.25 }}
        >
          <p className="px-4 md:px-5 pb-5 pl-12 md:pl-[3.25rem] text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {item.a}
          </p>
        </motion.div>
      )}
    </AnimatePresence>
  </div>
);

// ---------------------------------------------------------------------------
//  Pagina
// ---------------------------------------------------------------------------
const Manual = () => {
  const location = useLocation();
  const [query, setQuery] = useState("");
  const [openFaq, setOpenFaq] = useState(null);
  const [active, setActive] = useState(GROUPS[0].sections[0].id);

  const q = fold(query.trim());
  const groups = useMemo(
    () =>
      GROUPS.map((g) => ({ ...g, sections: g.sections.filter((s) => !q || sectionText(s).includes(q)) })).filter(
        (g) => g.sections.length > 0,
      ),
    [q],
  );
  const faq = useMemo(() => FAQ.filter((f) => !q || fold(`${f.q} ${f.a}`).includes(q)), [q]);
  const nothing = groups.length === 0 && faq.length === 0;

  // Enlace directo (/manual#problemas): la SPA no salta sola al ancla.
  useEffect(() => {
    const id = decodeURIComponent(location.hash.slice(1));
    if (!id) return;
    const t = setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" }), 80);
    return () => clearTimeout(t);
  }, [location.hash]);

  // Indice: marca la seccion que esta en la franja superior de la pantalla.
  useEffect(() => {
    const ids = [...groups.flatMap((g) => g.sections.map((s) => s.id)), ...(faq.length ? [FAQ_ID] : [])];
    const els = ids.map((id) => document.getElementById(id)).filter(Boolean);
    const io = new IntersectionObserver(
      (entries) => {
        const hit = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (hit) setActive(hit.target.id);
      },
      { rootMargin: "-20% 0px -65% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [groups, faq.length]);

  const tocLink = (id, label, Icon) => (
    <a
      href={`#${id}`}
      className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm transition-colors ${
        active === id
          ? "bg-sky-500/10 text-sky-700 dark:text-sky-300 font-semibold ring-1 ring-sky-400/40"
          : "text-slate-600 dark:text-slate-300 hover:bg-slate-500/5"
      }`}
      aria-current={active === id ? "location" : undefined}
    >
      <Icon className="w-4 h-4 shrink-0" />
      <span className="truncate">{label}</span>
    </a>
  );

  return (
    <div className="page-bg pt-28 pb-24">
      <div className="aurora">
        <span className="aurora-blob b1" />
        <span className="aurora-blob b2" />
        <span className="aurora-blob b3" />
      </div>

      <div className="container mx-auto px-4 relative z-10 max-w-6xl">
        {/* ---------- Encabezado + buscador ---------- */}
        <motion.header
          initial={{ opacity: 0, y: 22 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="text-center mb-12"
        >
          <span className="eyebrow">
            <LuBookOpen className="w-3.5 h-3.5" />
            Guía completa
          </span>
          <h1 className="mt-5 text-4xl md:text-6xl font-extrabold tracking-tight text-slate-800 dark:text-white">
            Manual de <span className="text-gradient">usuario</span>
          </h1>
          <p className="mt-4 text-lg text-slate-600 dark:text-slate-300 max-w-2xl mx-auto">
            Un servidor OpenVPN en tu MikroTik y todos los usuarios que necesites, paso a paso.
          </p>

          <div className="mt-8 max-w-xl mx-auto relative">
            <LuSearch aria-hidden="true" className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar: NAT, Private Key Password, 7.17, CGNAT…"
              aria-label="Buscar en el manual"
              className="input-vpn !pl-12 !pr-11 !py-3.5 !rounded-2xl shadow-lg shadow-sky-500/10"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Borrar búsqueda"
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <LuX className="w-4 h-4" />
              </button>
            )}
          </div>
        </motion.header>

        <div className="grid lg:grid-cols-[16rem_1fr] gap-8">
          {/* ---------- Indice (fijo al hacer scroll) ---------- */}
          <aside className="hidden lg:block lg:sticky lg:top-24 lg:self-start lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto p-1 -m-1">
            <nav aria-label="Índice del manual" className="glass rounded-2xl p-3 space-y-4">
              {groups.map((g) => (
                <div key={g.label}>
                  <p className="px-3 mb-1 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    {g.label}
                  </p>
                  {g.sections.map((s) => (
                    <div key={s.id}>{tocLink(s.id, s.toc ?? (s.kicker ? `${s.kicker} · ${s.title}` : s.title), s.icon)}</div>
                  ))}
                </div>
              ))}
              {faq.length > 0 && (
                <div>
                  <p className="px-3 mb-1 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    Ayuda
                  </p>
                  {tocLink(FAQ_ID, "Solución de problemas", LuLifeBuoy)}
                </div>
              )}
            </nav>
          </aside>

          {/* ---------- Contenido ---------- */}
          <div className="min-w-0 space-y-12">
            {/* Resumen del asistente (solo sin busqueda) */}
            {!q && (
              <motion.div
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.15 }}
                className="glass glass-topline rounded-3xl p-6 md:p-8"
              >
                <h2 className="text-lg font-bold text-slate-800 dark:text-white">El asistente en 4 pasos</h2>
                <ol className="mt-5 grid sm:grid-cols-2 xl:grid-cols-4 gap-3">
                  {FLOW.map(({ id, n, icon: Icon, title, desc }) => (
                    <li key={id}>
                      <a href={`#${id}`} className="group flex h-full flex-col rounded-2xl glass-soft p-4 transition-colors hover:border-sky-400/50">
                        <span className="flex items-center justify-between">
                          <span className="grid place-items-center w-10 h-10 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-300 transition-colors group-hover:bg-sky-500 group-hover:text-white">
                            <Icon className="w-5 h-5" />
                          </span>
                          <span className="text-3xl font-extrabold text-slate-200 dark:text-white/10 tabular-nums">{n}</span>
                        </span>
                        <span className="mt-3 font-bold text-slate-800 dark:text-white">{title}</span>
                        <span className="text-xs text-slate-500 dark:text-slate-400 leading-snug">{desc}</span>
                      </a>
                    </li>
                  ))}
                </ol>
              </motion.div>
            )}

            {nothing && (
              <div className="glass rounded-3xl p-10 text-center">
                <LuSearch className="mx-auto w-8 h-8 text-slate-400" />
                <p className="mt-3 font-semibold text-slate-700 dark:text-slate-200">Nada coincide con «{query}»</p>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Prueba con otra palabra, por ejemplo «NAT» o «certificado».</p>
              </div>
            )}

            {groups.map((g) => (
              <div key={g.label} className="space-y-5">
                <h2 className="text-xs font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">{g.label}</h2>
                {g.sections.map((s) => (
                  <Section key={s.id} s={s} />
                ))}
              </div>
            ))}

            {/* ---------- Solucion de problemas ---------- */}
            {faq.length > 0 && (
              <section id={FAQ_ID} className="scroll-mt-28 space-y-5">
                <div className="flex items-center gap-3">
                  <span className="grid place-items-center w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-lg shadow-amber-500/25">
                    <LuLifeBuoy className="w-6 h-6" />
                  </span>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">Ayuda</p>
                    <h2 className="text-xl md:text-2xl font-extrabold tracking-tight text-slate-800 dark:text-white">
                      Solución de problemas
                    </h2>
                  </div>
                </div>
                <div className="space-y-3">
                  {faq.map((item) => (
                    <FaqItem
                      key={item.q}
                      item={item}
                      open={openFaq === item.q || Boolean(q)}
                      onToggle={() => setOpenFaq(openFaq === item.q ? null : item.q)}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* ---------- Llamada a la accion ---------- */}
            <div className="flex flex-col sm:flex-row gap-3 justify-center pt-4">
              <Link to="/asistente/servidor" className="btn-vpn group">
                Empezar el asistente
                <LuArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
              </Link>
              <Link to="/descargas" className="btn-ghost">
                <LuDownload className="w-4 h-4 text-sky-600 dark:text-sky-300" />
                Descargar OpenVPN Connect
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Manual;
