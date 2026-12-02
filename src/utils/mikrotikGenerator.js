// ============================================================================
//  Generador de configuraciones OpenVPN para MikroTik RouterOS
//  Web OpenVPN - MAAT
//
//  MODELO: UN SERVIDOR OpenVPN EN EL MIKROTIK  +  N USUARIOS
//  --------------------------------------------------------------------------
//  El servidor OVPN del router (con su CA, su certificado, su pool, su perfil
//  PPP y su puerto) se crea UNA sola vez. A partir de ahi cada usuario es
//  unicamente:
//        certificado de cliente firmado por ESA MISMA CA  +  /ppp secret
//  Todos los usuarios se conectan al MISMO servidor y al MISMO puerto.
//  Anadir o revocar un usuario no toca la infraestructura ni afecta al resto.
//
//  Artefactos que produce:
//    1. generateServerScript()      -> .rsc: servidor + usuarios (idempotente)
//    2. generateAddUsersScript()    -> .rsc: SOLO anade usuarios al servidor existente
//    3. generateRevokeUsersScript() -> .rsc: revoca usuarios (corta su acceso)
//    3b. generateDiagnosticScript() -> .rsc: diagnostico de solo lectura
//    3c. generateInspectScript()    -> .rsc: inventario de un servidor YA EXISTENTE
//    4. generateOvpnFile()          -> .ovpn del cliente (Windows/Android/iOS/Linux/Mac)
//    5. generateClientRouterScript()-> .rsc: otro MikroTik como cliente (site-to-site)
//
//  Compatibilidad:
//    - RouterOS 6        -> OpenVPN solo TCP. Cifrados sin sufijo. Servidor unico.
//    - RouterOS 7.0-7.16 -> UDP/TCP, cifrados -cbc/-gcm. Servidor unico ("set").
//    - RouterOS 7.17+    -> servidor multi-instancia ("add name=..."). Varias VPN
//                           independientes pueden convivir en el mismo router.
//
//  SEGURIDAD: todos los valores del usuario pasan por escapeRos()/sanitizeName()
//  antes de entrar al script. Ver rosSafe.js.
// ============================================================================

import {
  escapeRos,
  sanitizeName,
  sanitizeObjectName,
  parseCidr,
  ipToInt,
  intToIp,
  isValidIp,
  networkBounds,
} from "./rosSafe.js";

export * from "./rosSafe.js";

/** Valores por defecto de una VPN nueva. El usuario puede cambiarlos todos. */
export const VPN_DEFAULTS = {
  vpnName: "vpn1",
  port: "1194",
  proto: "udp",
  auth: "SHA1",
  cipher: "AES-256-CBC",
  poolName: "ovpn-pool",
  poolRange: "10.10.10.2-10.10.10.254",
  localAddress: "10.10.10.1",
  network: "10.10.10.0/24",
  netmask: "24",
  dns: "8.8.8.8,1.1.1.1",
  profileName: "ovpn-profile",
  natMode: "srcnat",
  keySize: "2048",
  daysValid: 3650,
  // Interfaz por la que sale Internet. Por defecto la LISTA "WAN", que es la
  // que crea la configuracion de fabrica de MikroTik.
  wanType: "list", // list | interface
  wanName: "WAN",
};

// ============================================================================
//  Interfaz de salida a Internet
// ============================================================================

/**
 * Describe por donde sale Internet, para la regla de NAT.
 *
 * RouterOS 7.24+ exige indicarlo en las reglas de srcnat. Se puede dar una
 * LISTA de interfaces (out-interface-list, recomendado: sigue funcionando si
 * cambias el puerto WAN o anades un segundo enlace) o una interfaz concreta
 * (out-interface: ether1, pppoe-out1, sfp-sfpplus1...).
 *
 * @returns {{type:"list"|"interface", name:string, param:string, label:string}}
 */
export function wanSpec(wanType = VPN_DEFAULTS.wanType, wanName = VPN_DEFAULTS.wanName) {
  const type = wanType === "interface" ? "interface" : "list";
  const name = String(wanName ?? "").trim() || (type === "list" ? "WAN" : "ether1");
  const safe = escapeRos(name);
  return type === "list"
    ? {
        type,
        name,
        param: `out-interface-list="${safe}"`,
        label: `la lista de interfaces "${name}"`,
      }
    : {
        type,
        name,
        param: `out-interface="${safe}"`,
        label: `la interfaz "${name}"`,
      };
}

/**
 * Comprueba en el router que la interfaz (o lista) de salida existe, y para
 * el script con un error claro si no. Se ejecuta ANTES de crear nada.
 */
function wanCheckBlock(wan) {
  const safe = escapeRos(wan.name);
  if (wan.type === "list") {
    return [
      `:if ([:len [/interface list find name="${safe}"]] = 0) do={`,
      `  :error "No existe la lista de interfaces '${safe}'. Creala en Interfaces > Interface List (y anade tu puerto WAN), o indica en la web la interfaz concreta de salida."`,
      "}",
      `:if ([:len [/interface list member find list="${safe}"]] = 0) do={`,
      `  :error "La lista '${safe}' esta vacia: anade tu interfaz de salida a Internet en Interfaces > Interface List > Members."`,
      "}",
      `:put "Salida a Internet: lista '${safe}' OK."`,
      "",
    ];
  }
  return [
    `:if ([:len [/interface find name="${safe}"]] = 0) do={`,
    `  :error "No existe la interfaz '${safe}'. Revisa el nombre exacto en Interfaces (ej. ether1, pppoe-out1)."`,
    "}",
    `:put "Salida a Internet: interfaz '${safe}' OK."`,
    "",
  ];
}

/** Tamano maximo del pool que autogeneramos (aunque la red sea enorme). */
const MAX_POOL_HOSTS = 254;

// ============================================================================
//  Red de la VPN
// ============================================================================

/**
 * Deduce red, mascara, gateway y pool a partir de un CIDR, con matematica real
 * (antes se asumia /24 y con /30 o /16 salian rangos imposibles).
 *
 * @param {string} cidr  Ej. "10.8.0.0/24", "192.168.9.0/30".
 * @returns {{network:string, netmask:string, localAddress:string, poolRange:string,
 *            valid:boolean, error:(string|null), hosts:number}}
 */
export function deriveVpnNetwork(cidr) {
  const fallback = {
    network: VPN_DEFAULTS.network,
    netmask: VPN_DEFAULTS.netmask,
    localAddress: VPN_DEFAULTS.localAddress,
    poolRange: VPN_DEFAULTS.poolRange,
    valid: false,
    error: null,
    hosts: 254,
  };

  const parsed = parseCidr(cidr);
  if (!parsed.ok) return { ...fallback, error: parsed.error };

  const { ip, prefix } = parsed;
  // Direccion de red REAL (no la tecleada) y su broadcast, sin signo.
  const { netInt, broadcast } = networkBounds(ip, prefix);

  const gateway = netInt + 1; // el MikroTik dentro de la VPN
  // El pool arranca en la PRIMERA direccion utilizable por un cliente, que es
  // la siguiente al gateway: asi se aprovecha el rango entero en vez de dejar
  // un hueco arbitrario al principio.
  const poolStart = gateway + 1;
  const lastUsable = broadcast - 1;
  const poolEnd = Math.min(lastUsable, poolStart + MAX_POOL_HOSTS - 1);

  if (poolStart > poolEnd) {
    return {
      ...fallback,
      error:
        "La red es demasiado pequena para repartir IPs. Usa /30 o mayor (recomendado /24).",
    };
  }

  return {
    network: `${intToIp(netInt)}/${prefix}`,
    netmask: String(prefix),
    localAddress: intToIp(gateway),
    poolRange: `${intToIp(poolStart)}-${intToIp(poolEnd)}`,
    valid: true,
    error: null,
    hosts: poolEnd - poolStart + 1,
  };
}

/**
 * Comprueba que un rango "inicio-fin" es coherente y cabe dentro de la red.
 * @returns {string|null} mensaje de error, o null si es valido.
 */
export function validatePoolRange(range, cidr) {
  const value = String(range ?? "").trim();
  const m = value.match(/^([\d.]+)\s*-\s*([\d.]+)$/);
  if (!m) return "Formato esperado: IP_inicio-IP_fin (ej. 10.10.10.10-10.10.10.254).";
  const [, startIp, endIp] = m;
  if (!isValidIp(startIp) || !isValidIp(endIp)) return "El rango contiene una IP no valida.";

  const start = ipToInt(startIp);
  const end = ipToInt(endIp);
  if (start > end) return "La IP inicial del pool es mayor que la final.";

  const parsed = parseCidr(cidr);
  if (!parsed.ok) return null; // el error del CIDR se reporta aparte

  const { netInt, broadcast } = networkBounds(parsed.ip, parsed.prefix);
  if (start <= netInt || end >= broadcast) {
    return `El pool debe quedar dentro de ${intToIp(netInt)}/${parsed.prefix}, sin usar la direccion de red (${intToIp(netInt)}) ni la de broadcast (${intToIp(broadcast)}).`;
  }
  return null;
}

/** El gateway debe estar en la red y NO dentro del pool (si no, conflicto de IP). */
export function validateGateway(gateway, cidr, poolRange) {
  if (!isValidIp(gateway)) return "El gateway debe ser una IPv4 valida.";
  const parsed = parseCidr(cidr);
  if (!parsed.ok) return null;

  const { netInt, broadcast } = networkBounds(parsed.ip, parsed.prefix);
  const g = ipToInt(gateway);
  if (g <= netInt || g >= broadcast) {
    return `El gateway ${gateway} esta fuera de la red ${intToIp(netInt)}/${parsed.prefix}.`;
  }
  const m = String(poolRange ?? "").match(/^([\d.]+)\s*-\s*([\d.]+)$/);
  if (m && isValidIp(m[1]) && isValidIp(m[2])) {
    if (g >= ipToInt(m[1]) && g <= ipToInt(m[2])) {
      return `El gateway ${gateway} esta DENTRO del pool: se lo asignaria a un cliente y chocaria con el router.`;
    }
  }
  return null;
}

/**
 * IP fija de un cliente en un servidor existente: tiene que estar dentro de la
 * red (la que el NAT ya cubre), sin ser la de red, la de broadcast ni la del
 * router. @returns {string|null} mensaje de error, o null si es valida.
 */
export function validateClientIp(ip, cidr, routerIp) {
  const value = String(ip ?? "").trim();
  if (!value) return "Falta la IP.";
  if (!isValidIp(value)) return `${value} no es una IPv4 valida.`;
  const parsed = parseCidr(cidr);
  if (!parsed.ok) return null; // el error de la red se reporta aparte
  const { netInt, broadcast } = networkBounds(parsed.ip, parsed.prefix);
  const n = ipToInt(value);
  if (n <= netInt || n >= broadcast)
    return `${value} está fuera de la red ${intToIp(netInt)}/${parsed.prefix} (o es su dirección de red o de broadcast).`;
  if (value === String(routerIp ?? "").trim()) return `${value} es la IP del router en la red.`;
  return null;
}

/**
 * Siguiente IP libre de la red para un cliente nuevo: la primera despues de la
 * mas alta ya usada (o del router), saltando las ocupadas. null si no queda.
 */
export function suggestClientIp(cidr, routerIp, taken = []) {
  const parsed = parseCidr(cidr);
  if (!parsed.ok) return null;
  const { netInt, broadcast } = networkBounds(parsed.ip, parsed.prefix);
  const used = new Set(
    [routerIp, ...taken].filter((ip) => isValidIp(String(ip ?? "").trim())).map((ip) => ipToInt(ip.trim()))
  );
  const inside = [...used].filter((n) => n > netInt && n < broadcast);
  const start = inside.length ? Math.max(...inside) + 1 : netInt + 1;
  // Primero hacia arriba desde la mas alta; si se acaba la red, desde el principio.
  for (const [from, to] of [
    [start, broadcast - 1],
    [netInt + 1, start - 1],
  ]) {
    for (let n = from; n <= to; n++) if (!used.has(n)) return intToIp(n);
  }
  return null;
}

/** Lista de DNS validos a partir de un texto separado por comas/espacios. */
export function parseDnsList(dns) {
  return String(dns ?? "")
    .split(/[\s,;]+/)
    .map((d) => d.trim())
    .filter((d) => isValidIp(d));
}

// ============================================================================
//  Nombres de los objetos en el router
// ============================================================================

/**
 * Nombres de todos los objetos del servidor VPN.
 *
 * - Servidor unico (v6 / 7.0-7.16): el router solo admite UN servidor OVPN, asi
 *   que usamos nombres fijos. Cambiarlos romperia instalaciones ya desplegadas,
 *   por eso se mantienen tal cual.
 * - Multi-instancia (7.17+): todo cuelga del nombre de la VPN, de modo que
 *   pueden convivir varios servidores VPN independientes en el mismo router.
 *
 * En AMBOS casos un servidor atiende a TODOS sus usuarios: la CA y el perfil
 * son comunes, y cada usuario solo anade su certificado y su /ppp secret.
 *
 * Servidor EXISTENTE: si la CA o el perfil se crearon a mano (o con otra
 * herramienta) no siguen nuestra convencion. caName y profileName permiten
 * indicar los nombres reales; vacios, se usan los deducidos.
 */
export function resolveNames({
  routerVersion = "v7",
  vpnName = VPN_DEFAULTS.vpnName,
  caName = "",
  profileName = "",
  plainCerts = false,
} = {}) {
  const base = baseNames(routerVersion, vpnName);
  const ca = sanitizeObjectName(caName).trim();
  const prof = sanitizeObjectName(profileName).trim();
  return {
    ...base,
    ca: ca || base.ca,
    prof: prof || base.prof,
    // Con una CA propia (ca-ovpn, "CA Matriz"...) los certificados de los
    // usuarios no siguen nuestra convencion de prefijo: se llaman como el
    // usuario, igual que los que ya existen (Daule_Admin.crt, no vpn1-Daule_Admin).
    // Lo mismo en un servidor existente (plainCerts), aunque su CA se detecte.
    certPrefix: ca || plainCerts ? "" : base.certPrefix,
    customCa: Boolean(ca),
    customProfile: Boolean(prof),
  };
}

function baseNames(routerVersion, vpnName) {
  const singleton = routerVersion === "v6" || routerVersion === "v7-legacy";
  const vpn = sanitizeName(vpnName, VPN_DEFAULTS.vpnName, 16);

  if (singleton) {
    return {
      singleton: true,
      vpn,
      ca: "ca-ovpn",
      srv: "srv-ovpn",
      pool: "ovpn-pool",
      prof: "ovpn-profile",
      server: null,
      fw: "OpenVPN-Web",
      fwd: "OpenVPN-Web-FWD",
      nat: "OpenVPN-Web-NAT",
      certPrefix: "",
    };
  }
  return {
    singleton: false,
    vpn,
    ca: `ca-${vpn}`,
    srv: `srv-${vpn}`,
    pool: `pool-${vpn}`,
    prof: `prof-${vpn}`,
    server: `ovpn-${vpn}`,
    fw: `OpenVPN-Web-${vpn}`,
    fwd: `OpenVPN-Web-FWD-${vpn}`,
    nat: `OpenVPN-Web-NAT-${vpn}`,
    certPrefix: `${vpn}-`,
  };
}

/** Nombre del certificado (y de los archivos exportados) de un usuario. */
export function certNameFor(names, userName) {
  return `${names.certPrefix}${sanitizeName(userName, "cliente1")}`;
}

/** Archivos que hay que descargar de Files para ese usuario. */
export function exportedFilesFor(names, userName) {
  const cert = certNameFor(names, userName);
  return { ca: `${names.ca}.crt`, cert: `${cert}.crt`, key: `${cert}.key` };
}

// ============================================================================
//  Bloques de script reutilizables
// ============================================================================

/** Espera activa a que el router termine de firmar un certificado. */
const waitSigned = (name) =>
  `:for i from=1 to=180 do={ :if ([/certificate get [find name=${name}] serial-number] = "") do={ :delay 1s } }`;

/**
 * Bloque que crea (o recrea) UN usuario del servidor VPN: certificado de
 * cliente firmado por la CA del servidor + /ppp secret + exportacion.
 *
 * - skipExisting = false (script del servidor): si el usuario ya existe lo
 *   regenera, sin tocar a los demas.
 * - skipExisting = true (script de anadir): si ya hay un /ppp secret con ese
 *   nombre NO lo toca. Pisarlo le cambiaria la clave y le cortaria la sesion a
 *   alguien que ya funciona, justo lo que este script promete no hacer.
 */
function buildUserBlock({ names, user, days, keySize, skipExisting = false, profileExpr, address = null }) {
  const login = sanitizeName(user.name, "cliente1");
  const L = [];
  const lines = userLines({ names, login, user, days, keySize, profileExpr, address });
  const indent = (n) => (l) => (l ? `${" ".repeat(n)}${l}` : l);

  if (skipExisting) {
    L.push(`# ---- Usuario "${login}"${address ? ` (IP ${address.remote})` : ""} ----`);
    L.push(`:if ([:len [/ppp secret find name="${login}"]] > 0) do={`);
    L.push(
      `  :put "[!!] ${login} ya existe en el router: se omite para no pisar su acceso. Para regenerarlo, revocalo primero."`
    );
    L.push("} else={");
    if (address) {
      // Una IP fija repetida tumbaria a quien ya la usa: otro secret con ella o
      // una conexion activa que la recibio del pool.
      L.push(
        `  :if ([:len [/ppp secret find remote-address=${address.remote}]] > 0 || [:len [/ppp active find address=${address.remote}]] > 0) do={`
      );
      L.push(
        `    :put "[!!] La IP ${address.remote} ya esta en uso en el router: ${login} se omite. Elige otra IP libre."`
      );
      L.push("  } else={");
      L.push(...lines.map(indent(4)));
      L.push("  }");
    } else {
      L.push(...lines.map(indent(2)));
    }
    L.push("}");
    L.push("");
    return L;
  }

  L.push(`# ---- Usuario "${login}" ----`);
  L.push(...lines);
  L.push("");
  return L;
}

/**
 * Comandos que dan de alta a un usuario (sin cabecera ni guarda).
 * profileExpr: el perfil PPP entre comillas; null = sin perfil (servidor
 * existente sin perfil indicado: la IP va en el propio secret).
 * address: { local, remote } = IP fija del usuario y la del router en la red.
 */
function userLines({ names, login, user, days, keySize, profileExpr = `"${names.prof}"`, address = null }) {
  const cert = certNameFor(names, login);
  const pass = escapeRos(user.password || "");
  const L = [];

  L.push(`:put "Creando usuario ${login}..."`);
  // Limpieza SOLO de este usuario.
  L.push(`/ppp secret remove [find name="${login}"]`);
  L.push(`:do { /ppp active remove [find name="${login}"] } on-error={}`);
  L.push(`/certificate remove [find name="${cert}"]`);
  L.push(`/file remove [find name="${cert}.crt"]`);
  L.push(`/file remove [find name="${cert}.key"]`);
  // Certificado de cliente firmado por la CA del servidor.
  L.push(
    `/certificate add name="${cert}" common-name="${cert}" days-valid=${days} key-size=${keySize} key-usage=tls-client`
  );
  L.push(`/certificate sign "${cert}" ca="${names.ca}" name="${cert}"`);
  L.push(waitSigned(`"${cert}"`));
  L.push(`/certificate set [find name="${cert}"] trusted=yes`);
  // Credenciales PPP con las que se autentica el cliente.
  const profileParam = profileExpr === null ? "" : ` profile=${profileExpr}`;
  // Con perfil, el secret solo lleva su IP: el local-address (y el DNS, etc.)
  // los pone el perfil, igual que a los usuarios que ya existen. Sin perfil,
  // la IP del router va tambien en el propio secret.
  const viaProfile = address && profileExpr !== null;
  const addressParam = !address
    ? ""
    : viaProfile
      ? ` remote-address=${address.remote}`
      : ` local-address=${address.local} remote-address=${address.remote}`;
  L.push(
    `/ppp secret add name="${login}" password="${pass}" service=ovpn${profileParam}${addressParam} comment="OpenVPN-Web"`
  );
  if (viaProfile) {
    // Un perfil sin local-address dejaria el tunel sin IP del lado del router.
    L.push(
      `:if ([:len [:tostr [/ppp profile get [find name=${profileExpr}] local-address]]] = 0) do={ /ppp secret set [find name="${login}"] local-address=${address.local} }`
    );
  }
  // Exportacion: la .key sale CIFRADA con la contrasena del usuario.
  L.push(`/certificate export-certificate "${cert}" export-passphrase="${pass}" file-name="${cert}"`);
  L.push(`:put "  -> ${cert}.crt y ${cert}.key listos en Files"`);
  return L;
}

/**
 * Bloque que exporta el certificado PUBLICO de la CA a Files.
 *
 * Es imprescindible: ese archivo va en el bloque <ca> de TODOS los .ovpn. Sin
 * el, los usuarios tienen su .crt y su .key pero no hay forma de armar el
 * perfil de conexion. Se exporta sin passphrase porque solo contiene la parte
 * publica (la llave privada de la CA nunca sale del router).
 */
function buildCaExportBlock(names) {
  return [
    "# --- EXPORTAR LA CA (el MISMO archivo para todos los usuarios) ---",
    "# Este .crt es el que se sube en el paso 4 (Perfiles) de la web.",
    `/file remove [find name="${names.ca}.crt"]`,
    `/certificate export-certificate "${names.ca}" file-name="${names.ca}"`,
    `:put "  -> ${names.ca}.crt listo en Files"`,
    "",
  ];
}

/** Cabecera comun de todos los scripts. */
function header(title, names, extra = [], labels = {}) {
  return [
    "# ============================================================",
    `# ${title}`,
    "# Generado por Web OpenVPN - MAAT",
    `# CA: ${labels.ca ?? names.ca}   Perfil: ${labels.prof ?? names.prof}   Servidor: ${labels.server ?? (names.server || "unico (RouterOS 6/7.0-7.16)")}`,
    ...extra.map((l) => `# ${l}`),
    "#",
    "# >>> EJECUTALO CON:  /import file-name=<archivo>.rsc  <<<",
    "# (Contiene bloques condicionales :if; importar es lo fiable, NO pegar.)",
    "# ============================================================",
    "",
  ];
}

/** Normaliza y acota la validez de los certificados. */
function normalizeDays(daysValid) {
  return Math.max(1, Math.min(9999, Math.round(Number(daysValid)) || VPN_DEFAULTS.daysValid));
}

/**
 * Cifrados y algoritmos de autenticacion que habilitamos en el servidor.
 * Se listan TODOS los soportados para que acepte cualquier combinacion que
 * elija el cliente (evita el error "no shared cipher").
 *
 * OJO con ser optimista: si un valor no existe en esa build de RouterOS, el
 * comando 'set' falla ENTERO y el servidor se queda sin configurar. Por eso
 * sha512 solo se ofrece en 7.17+, donde esta garantizado.
 */
export function algorithmsFor(routerVersion) {
  if (routerVersion === "v6") {
    return { cipherList: "aes128,aes192,aes256", authList: "sha1,md5" };
  }
  const cipherList = "aes128-cbc,aes192-cbc,aes256-cbc,aes128-gcm,aes192-gcm,aes256-gcm";
  return {
    cipherList,
    authList: routerVersion === "v7-legacy" ? "sha1,sha256" : "sha1,sha256,sha512",
  };
}

/** Algoritmos de auth que el CLIENTE puede elegir, alineados con el servidor. */
export function clientAuthOptions(routerVersion) {
  if (routerVersion === "v6") return ["SHA1", "MD5"];
  if (routerVersion === "v7-legacy") return ["SHA256", "SHA1"];
  return ["SHA256", "SHA512", "SHA1"];
}

/** Solo permitimos tamanos de clave que RouterOS firma sin problemas. */
function normalizeKeySize(keySize) {
  return /^(1024|2048|4096)$/.test(String(keySize)) ? String(keySize) : "2048";
}

// ============================================================================
//  1. SCRIPT DEL SERVIDOR (servidor + usuarios)
// ============================================================================

/**
 * Script .rsc completo: monta el servidor OpenVPN del MikroTik (certificados,
 * pool, perfil, servidor, firewall y NAT) y da de alta los usuarios indicados.
 *
 * Es IDEMPOTENTE: la infraestructura se crea solo si no existe, asi que se
 * puede reejecutar para anadir usuarios sin romper los ya creados.
 *
 * @param {Object}   opts
 * @param {"v6"|"v7-legacy"|"v7"} opts.routerVersion
 * @param {Array<{name:string,password:string}>} opts.users Usuarios del servidor.
 * @param {"masquerade"|"srcnat"} opts.natMode  masquerade = funciona tambien si
 *        el MikroTik esta detras de otro router/modem (caso mas habitual).
 */
export function generateServerScript({
  routerVersion = "v7",
  vpnName = VPN_DEFAULTS.vpnName,
  publicIp = "",
  port = VPN_DEFAULTS.port,
  proto = VPN_DEFAULTS.proto,
  users = [],
  poolRange = VPN_DEFAULTS.poolRange,
  localAddress = VPN_DEFAULTS.localAddress,
  network = VPN_DEFAULTS.network,
  netmask = VPN_DEFAULTS.netmask,
  dns = VPN_DEFAULTS.dns,
  daysValid = VPN_DEFAULTS.daysValid,
  natMode = VPN_DEFAULTS.natMode,
  keySize = VPN_DEFAULTS.keySize,
  wanType = VPN_DEFAULTS.wanType,
  wanName = VPN_DEFAULTS.wanName,
} = {}) {
  const isV6 = routerVersion === "v6";
  const names = resolveNames({ routerVersion, vpnName });
  const wan = wanSpec(wanType, wanName);
  const finalProto = isV6
    ? "tcp"
    : String(proto || "udp").toLowerCase() === "tcp"
      ? "tcp"
      : "udp";
  const days = normalizeDays(daysValid);
  const size = normalizeKeySize(keySize);
  const { cipherList, authList } = algorithmsFor(routerVersion);

  const host = escapeRos(publicIp || "<IP_PUBLICA_DEL_SERVIDOR>");
  const portNum = String(Number(port) || 1194);
  const dnsList = parseDnsList(dns).join(",") || VPN_DEFAULTS.dns;
  const safePool = escapeRos(poolRange);
  const safeLocal = escapeRos(localAddress);
  const safeNet = escapeRos(network);
  const safeMask = String(Number(netmask) || 24);
  const protoParam = isV6 ? "" : ` protocol=${finalProto}`;
  // subject-alt-name ayuda a que los clientes estrictos validen el certificado
  // del servidor. RouterOS 6 no lo admite en todas las builds -> solo en v7.
  const san =
    !isV6 && publicIp
      ? ` subject-alt-name=${isValidIp(publicIp) ? "IP" : "DNS"}:${escapeRos(publicIp)}`
      : "";

  const versionLabel = isV6 ? "6" : routerVersion === "v7-legacy" ? "7.0-7.16" : "7.17+";
  const L = header(`SERVIDOR OpenVPN "${names.vpn}" (RouterOS ${versionLabel})`, names, [
    `Puerto ${portNum}/${finalProto.toUpperCase()}   Red VPN ${network}   Validez ${days} dias`,
    `Un unico servidor OVPN atiende a TODOS los usuarios (${users.length} en este script).`,
    "Reejecutable: la infraestructura solo se crea la primera vez.",
    `Salida a Internet por ${wan.label}.`,
  ]);

  // --- 0. Comprobacion previa -----------------------------------------------
  // La regla de NAT indica por que interfaz sale el trafico (RouterOS 7.24+
  // lo exige). Si esa interfaz o lista no existe, se para AQUI, antes de crear
  // certificados o tocar el firewall: mejor un error claro que media VPN.
  L.push("# --- 0. COMPROBACION PREVIA: interfaz de salida a Internet ---");
  L.push(...wanCheckBlock(wan));

  // --- 1. CA del servidor ----------------------------------------------------
  L.push("# --- 1. AUTORIDAD CERTIFICADORA (solo si aun no existe) ---");
  L.push("# TODOS los usuarios de este servidor se firman con esta MISMA CA: es lo");
  L.push("# que evita el error 'peer certificate verification failure'.");
  L.push(`:if ([:len [/certificate find name="${names.ca}"]] = 0) do={`);
  L.push(`  :put "Creando CA ${names.ca} (puede tardar 1-2 minutos)..."`);
  L.push(
    `  /certificate add name="${names.ca}" common-name="${names.ca}" key-size=${size} key-usage=key-cert-sign,crl-sign days-valid=${days}`
  );
  L.push(`  /certificate sign "${names.ca}" ca-crl-host=${host} name="${names.ca}"`);
  L.push(`  ${waitSigned(`"${names.ca}"`)}`);
  L.push("}");
  L.push("");

  // --- 2. Certificado del servidor ------------------------------------------
  L.push("# --- 2. CERTIFICADO DEL SERVIDOR (solo si aun no existe) ---");
  L.push(`:if ([:len [/certificate find name="${names.srv}"]] = 0) do={`);
  L.push(`  :put "Creando certificado de servidor ${names.srv}..."`);
  L.push(
    `  /certificate add name="${names.srv}" common-name="${names.srv}" days-valid=${days} key-size=${size} key-usage=digital-signature,key-encipherment,tls-server${san}`
  );
  L.push(`  /certificate sign "${names.srv}" ca="${names.ca}" name="${names.srv}"`);
  L.push(`  ${waitSigned(`"${names.srv}"`)}`);
  L.push("}");
  L.push("# Reaseguramos trusted=yes por si una ejecucion anterior se interrumpio.");
  L.push(`/certificate set [find name="${names.ca}"] trusted=yes`);
  L.push(`/certificate set [find name="${names.srv}"] trusted=yes`);
  L.push("");

  // --- 3. Pool y perfil ------------------------------------------------------
  L.push("# --- 3. POOL de IPs y PERFIL PPP (compartidos por todos los usuarios) ---");
  L.push(`:if ([:len [/ip pool find name="${names.pool}"]] = 0) do={`);
  L.push(`  /ip pool add name="${names.pool}" ranges=${safePool}`);
  L.push(`} else={ /ip pool set [find name="${names.pool}"] ranges=${safePool} }`);
  L.push(`:if ([:len [/ppp profile find name="${names.prof}"]] = 0) do={`);
  L.push(
    `  /ppp profile add name="${names.prof}" local-address=${safeLocal} remote-address="${names.pool}" use-encryption=yes change-tcp-mss=yes dns-server=${dnsList}`
  );
  L.push("} else={");
  L.push(
    `  /ppp profile set [find name="${names.prof}"] local-address=${safeLocal} remote-address="${names.pool}" use-encryption=yes change-tcp-mss=yes dns-server=${dnsList}`
  );
  L.push("}");
  L.push("");

  // --- 4. Servidor OVPN ------------------------------------------------------
  L.push("# --- 4. SERVIDOR OpenVPN (uno solo, para todos los usuarios) ---");
  if (names.singleton) {
    L.push("# RouterOS 6 / 7.0-7.16: el router admite UN solo servidor OVPN ('set').");
    L.push(
      `/interface ovpn-server server set enabled=yes certificate="${names.srv}" require-client-certificate=yes auth=${authList} cipher=${cipherList}${protoParam} default-profile="${names.prof}" netmask=${safeMask} mode=ip port=${portNum}`
    );
  } else {
    L.push("# RouterOS 7.17+: multi-instancia. Este servidor atiende a todos los");
    L.push("# usuarios de esta VPN; otras VPN del router quedan intactas.");
    L.push(`:if ([:len [/interface ovpn-server server find name="${names.server}"]] = 0) do={`);
    L.push(
      `  /interface ovpn-server server add name="${names.server}" certificate="${names.srv}" require-client-certificate=yes auth=${authList} cipher=${cipherList} protocol=${finalProto} default-profile="${names.prof}" netmask=${safeMask} mode=ip port=${portNum} disabled=no`
    );
    L.push("} else={");
    L.push(
      `  /interface ovpn-server server set [find name="${names.server}"] certificate="${names.srv}" require-client-certificate=yes auth=${authList} cipher=${cipherList} protocol=${finalProto} default-profile="${names.prof}" netmask=${safeMask} mode=ip port=${portNum} disabled=no`
    );
    L.push("}");
  }
  L.push("");

  // --- 5. Firewall -----------------------------------------------------------
  L.push("# --- 5. FIREWALL ---");
  L.push("# 5a. Abrir el puerto del servidor (chain=input).");
  L.push(`/ip firewall filter remove [find comment="${names.fw}"]`);
  L.push(
    `/ip firewall filter add chain=input action=accept protocol=${finalProto} dst-port=${portNum} comment="${names.fw}"`
  );
  L.push(`/ip firewall filter move [find comment="${names.fw}"] destination=0`);
  L.push("# 5b. Permitir que el trafico de los clientes ATRAVIESE el router");
  L.push("#     (chain=forward). Sin esto, con el firewall por defecto de MikroTik");
  L.push("#     la VPN conecta pero el cliente NO navega ni ve la LAN.");
  L.push(`/ip firewall filter remove [find comment="${names.fwd}"]`);
  L.push(
    `/ip firewall filter add chain=forward action=accept src-address=${safeNet} comment="${names.fwd}"`
  );
  L.push(
    `/ip firewall filter add chain=forward action=accept dst-address=${safeNet} connection-state=established,related comment="${names.fwd}"`
  );
  L.push(`/ip firewall filter move [find comment="${names.fwd}"] destination=0`);
  L.push("");

  // --- 6. NAT ----------------------------------------------------------------
  //
  //  La salida a Internet de los clientes VPN se hace SIEMPRE con src-nat a la
  //  IP publica indicada, y la regla se coloca la PRIMERA de la cadena.
  //
  //  Por que src-nat y no masquerade: masquerade traduce a la IP de la interfaz
  //  de salida. En un router cuya IP publica vive en la interfaz "lo" y que sale
  //  por un enganche CGNAT, esa IP de salida no tiene retorno: los paquetes se
  //  van y no vuelve ninguno (la VPN conecta pero no hay Internet). src-nat fija
  //  la IP publica real, que es la unica que el ISP enruta de vuelta.
  //
  //  Va en destination=0 para que ninguna regla anterior se le adelante. Es
  //  seguro porque filtra por src-address=<red VPN>: solo captura el trafico de
  //  los clientes VPN; el resto sigue cayendo en las reglas de mas abajo.
  L.push("# --- 6. NAT: salida a Internet para los clientes VPN ---");
  L.push(`/ip firewall nat remove [find comment="${names.nat}"]`);

  // RouterOS exige una IP en to-addresses: con un dominio DDNS no hay src-nat
  // posible y no queda mas remedio que masquerade.
  const puedeSrcNat = Boolean(publicIp) && isValidIp(publicIp);

  if (natMode === "none") {
    L.push("# Elegiste NO crear regla de NAT: el router ya tiene la suya y se");
    L.push("# encargara del trafico de la VPN. Si los clientes conectan pero no");
    L.push("# navegan, revisa esa regla existente.");
  } else if (natMode === "masquerade" || !puedeSrcNat) {
    if (!puedeSrcNat && natMode !== "masquerade") {
      L.push(`# AVISO: "${host}" no es una IP, y RouterOS necesita una IP en`);
      L.push("# to-addresses. Se usa masquerade como unica alternativa. Si tu IP");
      L.push("# publica es fija, escribela en la web y regenera este script.");
    } else {
      L.push("# Modo masquerade: traduce a la IP de la interfaz de salida.");
      L.push("# Solo es correcto si esa interfaz tiene una IP con retorno.");
    }
    L.push(
      `/ip firewall nat add chain=srcnat action=masquerade src-address=${safeNet} ${wan.param} comment="${names.nat}"`
    );
  } else {
    L.push(`# src-nat a ${host}: es la IP que el ISP enruta de vuelta hacia este`);
    L.push("# router, aunque este configurada en la interfaz 'lo' y la salida sea");
    L.push("# un enganche CGNAT.");
    L.push(`# Sale por ${wan.label} (RouterOS 7.24+ exige indicar la interfaz).`);
    L.push(
      `/ip firewall nat add chain=srcnat action=src-nat to-addresses=${host} src-address=${safeNet} ${wan.param} comment="${names.nat}"`
    );
  }

  // La regla va la PRIMERA: filtra por src-address, asi que solo captura el
  // trafico de la VPN y no altera el resto de la cadena.
  if (natMode !== "none") {
    L.push(`/ip firewall nat move [find comment="${names.nat}"] destination=0`);
    L.push("# Queda en la posicion 0: es la primera regla de srcnat que se evalua.");
  }
  L.push(':put "Servidor OpenVPN listo."');
  L.push("");

  // --- 7. Exportar la CA -----------------------------------------------------
  L.push("# --- 7. CERTIFICADO DE LA CA ---");
  L.push(...buildCaExportBlock(names));

  // --- 8. Usuarios -----------------------------------------------------------
  L.push(`# --- 8. USUARIOS DE ESTE SERVIDOR (${users.length}) ---`);
  if (!users.length) {
    L.push("# (Ningun usuario en este script: anadelos desde la web y reejecuta,");
    L.push("#  o usa el script 'Anadir usuarios'.)");
    L.push("");
  }
  for (const user of users) {
    L.push(...buildUserBlock({ names, user, days, keySize: size }));
  }

  L.push(':put "=== TODO LISTO ==="');
  L.push(`:put "Descarga de Files: ${names.ca}.crt y el .crt/.key de cada usuario."`);
  return L.join("\n") + "\n";
}

// ============================================================================
//  2. SCRIPT PARA ANADIR USUARIOS AL SERVIDOR YA CREADO
// ============================================================================

/**
 * Script .rsc que SOLO da de alta usuarios en el servidor existente. No toca
 * CA, servidor, pool, perfil, firewall ni NAT: los usuarios que ya estaban
 * siguen conectados y funcionando.
 */
export function generateAddUsersScript({
  routerVersion = "v7",
  vpnName = VPN_DEFAULTS.vpnName,
  caName = "",
  profileName = "",
  users = [],
  daysValid = VPN_DEFAULTS.daysValid,
  keySize = VPN_DEFAULTS.keySize,
  localAddress = "",
  network = "",
  // "always": borra y reexporta el .crt de la CA (asistente). "if-missing": lo
  // exporta solo si no esta en Files. "never": ya se tiene (se subio a la web).
  exportCa = "always",
} = {}) {
  // Con localAddress es un servidor EXISTENTE: cada usuario lleva su IP fija
  // en la red que ya tiene el router (la que el NAT ya cubre), y el router es
  // localAddress dentro de esa red. Sin el, el asistente: perfil compartido.
  const fixed = isValidIp(localAddress);
  // En un servidor existente los certificados se llaman como el usuario, igual
  // que los que ya tiene (Daule_Admin, no vpn1-Daule_Admin).
  const names = resolveNames({ routerVersion, vpnName, caName, profileName, plainCerts: fixed });
  const days = normalizeDays(daysValid);
  const size = normalizeKeySize(keySize);
  const safeLocal = fixed ? escapeRos(localAddress) : "";
  // Perfil: en el asistente, el de la VPN. En un servidor existente, solo si
  // se escribio uno; si no, la IP de cada secret basta.
  const useProfile = !fixed || names.customProfile;

  const L = header(
    `ANADIR ${users.length} USUARIO(S) al servidor OpenVPN`,
    names,
    fixed
      ? [
          useProfile
            ? `Red ${network || "de la VPN"}: perfil ${names.prof}; IP fija o, sin ella, la del pool del perfil.`
            : `Red ${network || "de la VPN"}: el router es ${safeLocal} y cada usuario nuevo lleva su IP fija.`,
          "No toca la CA, el servidor, el pool, el firewall ni el NAT: solo anade usuarios.",
        ]
      : [
          "Usa la CA y el perfil que ya existen: no toca el servidor ni al resto de usuarios.",
          "Requiere que el servidor ya este creado en este router.",
        ],
    fixed && !useProfile ? { prof: "ninguno (IP fija en cada usuario)" } : {}
  );

  L.push("# --- Comprobacion previa: la CA (unidad de firma) debe existir ---");
  L.push(`:if ([:len [/certificate find name="${names.ca}"]] = 0) do={`);
  L.push(
    `  :error "No existe la CA '${names.ca}'. ${fixed ? "Revisa el nombre en System > Certificates." : "Ejecuta primero el script del SERVIDOR o revisa el nombre."}"`
  );
  L.push("}");
  // La CA es la unidad de firma: sin su llave privada no puede firmar a nadie.
  // Pasa si se importo solo el .crt (por ejemplo, desde otro router).
  L.push(`:if ([/certificate get [find name="${names.ca}"] private-key] = false) do={`);
  L.push(
    `  :error "La CA '${names.ca}' no tiene llave privada en este router: no puede firmar certificados nuevos."`
  );
  L.push("}");
  if (useProfile) {
    L.push(`:if ([:len [/ppp profile find name="${names.prof}"]] = 0) do={`);
    L.push(
      `  :error "No existe el perfil '${names.prof}'. ${fixed ? "Revisa el nombre en PPP > Profiles o deja el campo vacio." : "Ejecuta primero el script del SERVIDOR o revisa el nombre."}"`
    );
    L.push("}");
  }
  L.push(
    `:put "CA '${names.ca}' OK: los usuarios nuevos se firman con esa CA${useProfile ? ` y usan el perfil '${names.prof}'` : ""}."`
  );
  if (fixed) {
    // Concatenado (no "$[...]"): el nombre de la CA va entre comillas.
    L.push(
      `:put ("  La CA caduca: " . [/certificate get [find name="${names.ca}"] invalid-after] . ". Los certificados nuevos dejan de valer en esa fecha.")`
    );
  }
  L.push("");

  // El .crt de la CA hace falta para el .ovpn de los usuarios nuevos. En un
  // servidor existente no se toca: si ya se subio a la web no se exporta, y si
  // no, solo se exporta cuando no esta en Files (nunca se borra el que hay).
  if (exportCa === "always") L.push(...buildCaExportBlock(names));
  else if (exportCa === "if-missing") {
    L.push("# --- CA: se usa la que ya existe; solo se exporta si falta su .crt en Files ---");
    L.push(`:if ([:len [/file find name="${names.ca}.crt"]] = 0) do={`);
    L.push(`  /certificate export-certificate "${names.ca}" file-name="${names.ca}"`);
    L.push(`  :put "  -> ${names.ca}.crt exportado a Files (no estaba)"`);
    L.push("}");
    L.push("");
  }

  for (const user of users) {
    // Sin IP: con perfil, la reparte su pool (igual que a los que ya existen);
    // sin perfil no habria de donde sacarla, asi que se omite.
    const hasIp = isValidIp(String(user.ip ?? "").trim());
    if (fixed && !hasIp && (!useProfile || String(user.ip ?? "").trim())) {
      const login = sanitizeName(user.name, "cliente1");
      L.push(`# ---- Usuario "${login}": sin IP valida, se omite ----`);
      L.push(`:put "[!!] ${login} no tiene una IP valida: se omite."`);
      L.push("");
      continue;
    }
    L.push(
      ...buildUserBlock({
        names,
        user,
        days,
        keySize: size,
        skipExisting: true,
        profileExpr: useProfile ? undefined : null,
        address: fixed && hasIp ? { local: safeLocal, remote: escapeRos(user.ip.trim()) } : null,
      })
    );
  }

  L.push(':put "Usuarios anadidos correctamente."');
  return L.join("\n") + "\n";
}

// ============================================================================
//  3. SCRIPT DE REVOCACION
// ============================================================================

/**
 * Corta el acceso de uno o varios usuarios: elimina su /ppp secret (que es lo
 * que realmente bloquea el login), cierra su sesion activa y borra/revoca su
 * certificado y los archivos exportados. El servidor y el resto de usuarios
 * siguen funcionando.
 */
export function generateRevokeUsersScript({
  routerVersion = "v7",
  vpnName = VPN_DEFAULTS.vpnName,
  caName = "",
  users = [],
  plainCerts = false,
} = {}) {
  // caName / plainCerts importan: con una CA propia o en un servidor existente
  // los certificados no llevan prefijo.
  const names = resolveNames({ routerVersion, vpnName, caName, plainCerts });

  const L = header(`REVOCAR ${users.length} USUARIO(S) del servidor OpenVPN`, names, [
    "Elimina credenciales, sesion activa, certificado y archivos exportados.",
    "El servidor y el resto de usuarios quedan intactos.",
  ]);

  L.push("# NOTA: el servidor OpenVPN de MikroTik no publica CRL a los clientes,");
  L.push("# asi que lo que corta el acceso de verdad es borrar el /ppp secret.");
  L.push("# Aun asi revocamos y borramos el certificado para dejarlo todo limpio.");
  L.push("");

  for (const user of users) {
    const login = sanitizeName(user.name, "cliente1");
    const cert = certNameFor(names, login);
    L.push(`# ---- Revocar "${login}" ----`);
    L.push(`/ppp secret remove [find name="${login}"]`);
    L.push(`:do { /ppp active remove [find name="${login}"] } on-error={}`);
    L.push(`:do { /certificate issued-revoke [find name="${cert}"] } on-error={}`);
    L.push(`/certificate remove [find name="${cert}"]`);
    L.push(`/file remove [find name="${cert}.crt"]`);
    L.push(`/file remove [find name="${cert}.key"]`);
    L.push(`:put "Usuario ${login} revocado."`);
    L.push("");
  }

  L.push(':put "Revocacion completada."');
  return L.join("\n") + "\n";
}

// ============================================================================
//  3b. SCRIPT DE DIAGNOSTICO
// ============================================================================

/**
 * Script .rsc que NO cambia nada: revisa la VPN y escribe un informe en la
 * terminal. Nace de un caso real en el que la VPN conectaba pero no daba
 * Internet, y hacia falta mirar seis sitios distintos para dar con el motivo.
 *
 * Comprueba, en este orden: certificados, pool, perfil, servidor, usuarios,
 * sesiones activas, firewall y NAT.
 */
export function generateDiagnosticScript({
  routerVersion = "v7",
  vpnName = VPN_DEFAULTS.vpnName,
  port = VPN_DEFAULTS.port,
  proto = VPN_DEFAULTS.proto,
  network = VPN_DEFAULTS.network,
} = {}) {
  const names = resolveNames({ routerVersion, vpnName });
  const isV6 = routerVersion === "v6";
  const finalProto = isV6 ? "tcp" : String(proto || "udp").toLowerCase() === "tcp" ? "tcp" : "udp";
  const portNum = String(Number(port) || 1194);
  const safeNet = escapeRos(network);

  const L = [];
  L.push("# ============================================================");
  L.push(`# DIAGNOSTICO de la VPN "${names.vpn}"`);
  L.push("# Generado por Web OpenVPN - MAAT");
  L.push("#");
  L.push("# SOLO LEE: no modifica nada del router. Ejecutalo con la VPN");
  L.push("# conectada para que tambien revise la sesion activa.");
  L.push("#");
  L.push("# >>> /import file-name=<archivo>.rsc  <<<");
  L.push("# ============================================================");
  L.push("");
  // Usa variables (:local): todo dentro de un bloque { } para que sobrevivan
  // entre lineas al importar.
  L.push("{");
  L.push(':put "=================================================="');
  L.push(`:put "  DIAGNOSTICO VPN ${names.vpn}"`);
  L.push(':put "=================================================="');
  L.push("");

  // 1. Certificados
  L.push(':put "--- 1. CERTIFICADOS ---"');
  L.push(`:if ([:len [/certificate find name="${names.ca}"]] > 0) do={`);
  L.push(`  :local caOk [/certificate get [find name="${names.ca}"] trusted]`);
  L.push(`  :put "  [OK] CA ${names.ca} existe (trusted=$caOk)"`);
  L.push(`  :if ($caOk = false) do={ :put "  [!!] La CA NO es de confianza -> peer certificate verification failure" }`);
  L.push(`} else={ :put "  [!!] FALTA la CA ${names.ca}. Ejecuta el script del servidor." }`);
  L.push(`:if ([:len [/certificate find name="${names.srv}"]] > 0) do={`);
  L.push(`  :put "  [OK] Certificado de servidor ${names.srv} existe"`);
  L.push(`} else={ :put "  [!!] FALTA el certificado de servidor ${names.srv}" }`);
  L.push(`:if ([:len [/file find name="${names.ca}.crt"]] > 0) do={`);
  L.push(`  :put "  [OK] ${names.ca}.crt esta en Files (es el que se sube a la web)"`);
  L.push(`} else={ :put "  [!!] ${names.ca}.crt NO esta en Files -> exportalo o no podras crear .ovpn" }`);
  L.push("");

  // 2. Pool y perfil
  L.push(':put "--- 2. POOL Y PERFIL ---"');
  L.push(`:if ([:len [/ip pool find name="${names.pool}"]] > 0) do={`);
  L.push(`  :put "  [OK] Pool ${names.pool}: $[/ip pool get [find name="${names.pool}"] ranges]"`);
  L.push(`} else={ :put "  [!!] FALTA el pool ${names.pool}" }`);
  L.push(`:if ([:len [/ppp profile find name="${names.prof}"]] > 0) do={`);
  L.push(`  :put "  [OK] Perfil ${names.prof} -> local-address=$[/ppp profile get [find name="${names.prof}"] local-address]"`);
  L.push(`  :put "       dns-server=$[/ppp profile get [find name="${names.prof}"] dns-server]"`);
  L.push(`} else={ :put "  [!!] FALTA el perfil ${names.prof}" }`);
  L.push("");

  // 3. Servidor
  L.push(':put "--- 3. SERVIDOR OpenVPN ---"');
  if (names.singleton) {
    L.push(':local srvOn [/interface ovpn-server server get enabled]');
    L.push(':local srvPort [/interface ovpn-server server get port]');
    L.push(':put "  Servidor unico: enabled=$srvOn puerto=$srvPort"');
    L.push(':if ($srvOn = false) do={ :put "  [!!] El servidor esta DESHABILITADO" }');
  } else {
    L.push(`:if ([:len [/interface ovpn-server server find name="${names.server}"]] > 0) do={`);
    L.push(`  :local sPort [/interface ovpn-server server get [find name="${names.server}"] port]`);
    L.push(`  :local sProto [/interface ovpn-server server get [find name="${names.server}"] protocol]`);
    L.push(`  :local sOff [/interface ovpn-server server get [find name="${names.server}"] disabled]`);
    L.push(`  :put "  [OK] ${names.server}: puerto=$sPort protocolo=$sProto disabled=$sOff"`);
    L.push(`  :if ($sOff = true) do={ :put "  [!!] El servidor esta DESHABILITADO" }`);
    L.push(`} else={ :put "  [!!] FALTA el servidor ${names.server}" }`);
  }
  L.push("");

  // 4. Usuarios y sesiones
  L.push(':put "--- 4. USUARIOS Y SESIONES ---"');
  L.push(`:local nUsers [:len [/ppp secret find profile="${names.prof}"]]`);
  L.push(':put "  Usuarios dados de alta en este perfil: $nUsers"');
  L.push(':if ($nUsers = 0) do={ :put "  [!!] No hay ningun /ppp secret con este perfil: nadie podra autenticar" }');
  L.push(`:foreach u in=[/ppp secret find profile="${names.prof}"] do={`);
  L.push('  :put "    - $[/ppp secret get $u name] (ultimo acceso: $[/ppp secret get $u last-logged-out])"');
  L.push("}");
  L.push(":local nAct [:len [/ppp active find]]");
  L.push(':put "  Sesiones activas ahora: $nAct"');
  L.push(":foreach a in=[/ppp active find] do={");
  L.push('  :local ip [/ppp active get $a address]');
  L.push('  :put "    - $[/ppp active get $a name] con IP $ip"');
  // Pertenencia real a la subred con el operador 'in' de RouterOS: comparar los
  // tres primeros octetos solo valia para /24 y daba falsos avisos con /16 o /30.
  L.push(`  :if (!([:toip $ip] in ${safeNet})) do={`);
  L.push(`    :put "      [!!] Esa IP NO es de la red ${safeNet}: las reglas de NAT y firewall"`);
  L.push('    :put "           filtradas por esa red no le aplicaran. Revisa que el usuario"');
  L.push(`    :put "           use el perfil ${names.prof}."`);
  L.push("  }");
  L.push("}");
  L.push("");

  // 5. Firewall
  L.push(':put "--- 5. FIREWALL ---"');
  L.push(
    `:local fwIn [/ip firewall filter find chain=input action=accept protocol=${finalProto} dst-port=${portNum}]`
  );
  L.push(":if ([:len $fwIn] > 0) do={");
  L.push(`  :put "  [OK] Hay regla de input que abre ${portNum}/${finalProto.toUpperCase()}"`);
  L.push("} else={");
  L.push(`  :put "  [??] No veo una regla input que abra ${portNum}/${finalProto.toUpperCase()}."`);
  L.push('  :put "       Si la VPN conecta, otra regla lo permite; si no conecta, este es el motivo."');
  L.push("}");
  L.push(`:local nDrop [:len [/ip firewall filter find chain=forward action=drop]]`);
  L.push(':put "  Reglas drop en la cadena forward: $nDrop"');
  L.push(`:put "     Si el cliente conecta pero no navega, comprueba que ninguna atrape ${safeNet}"`);
  L.push("");

  // 6. NAT — el punto donde fallo el caso real
  L.push(':put "--- 6. NAT (salida a Internet) ---"');
  L.push(":local nNat [:len [/ip firewall nat find chain=srcnat]]");
  L.push(':put "  Reglas en srcnat: $nNat"');
  L.push(':if ($nNat = 0) do={');
  L.push('  :put "  [!!] No hay NINGUNA regla de NAT: los clientes VPN no podran salir a Internet."');
  L.push("}");
  L.push(":local idx 0");
  L.push(":foreach n in=[/ip firewall nat find chain=srcnat] do={");
  L.push('  :local acc [/ip firewall nat get $n action]');
  L.push('  :local pkt [/ip firewall nat get $n packets]');
  L.push('  :local cmt [/ip firewall nat get $n comment]');
  L.push('  :put "    [$idx] action=$acc packets=$pkt  $cmt"');
  L.push("  :set idx ($idx + 1)");
  L.push("}");
  L.push(':put "  Como leerlo:"');
  L.push(':put "   - La PRIMERA regla que coincida es la que manda."');
  L.push(`:put "   - Si la que cubre ${safeNet} tiene packets=0 mientras hay clientes"`);
  L.push('  :put "     conectados, no esta haciendo match y por eso no navegan."');
  L.push('  :put "   - Con la IP publica en la interfaz \'lo\' y salida por CGNAT, la regla"');
  L.push('  :put "     correcta es src-nat a esa IP publica, NO masquerade."');
  L.push("");
  L.push(':put "=================================================="');
  L.push(':put "  FIN DEL DIAGNOSTICO"');
  L.push(':put "=================================================="');
  L.push("}");

  return L.join("\n") + "\n";
}

// ============================================================================
//  3c. INVENTARIO DE UN SERVIDOR EXISTENTE
// ============================================================================

/**
 * Script .rsc de SOLO LECTURA para un router que ya tiene su servidor OpenVPN.
 * Lista lo que hace falta para anadirle clientes sin recrear nada:
 *
 *   - Las CA del router y si conservan su llave privada (sin ella no firman).
 *   - Los perfiles PPP.
 *   - El servidor OVPN: puerto, protocolo, certificado y perfil por defecto.
 *   - Los usuarios OpenVPN que ya existen (para no repetir nombres).
 *
 * Con eso el administrador escribe en la web el nombre exacto de la CA y del
 * perfil, y la misma IP publica y puerto que ya usan sus clientes.
 */
/**
 * Lineas que muestran que CA firmo el certificado de un servidor: es la CA con
 * la que hay que firmar a los clientes nuevos. Solo lee.
 */
function signedByLines(certExpr, indent) {
  return [
    `${indent}:local sc ${certExpr}`,
    `${indent}:local sca ""`,
    `${indent}:do { :set sca [:tostr [/certificate get [find name=$sc] ca]] } on-error={}`,
    `${indent}:if ($sca = "") do={ :do { :set sca ("emisor " . [:tostr [/certificate get [find name=$sc] issuer]]) } on-error={ :set sca "?" } }`,
    `${indent}:put "${indent}  firmado por la CA: $sca  <- con esta se firman los clientes nuevos"`,
  ];
}

export function generateInspectScript({ routerVersion = "v7" } = {}) {
  const singleton = routerVersion === "v6" || routerVersion === "v7-legacy";
  const L = [];
  L.push("# ============================================================");
  L.push("# INSPECCIONAR el servidor OpenVPN que ya existe");
  L.push("# Generado por Web OpenVPN - MAAT");
  L.push("#");
  L.push("# SOLO LEE: no modifica nada del router.");
  L.push("# >>> /import file-name=<archivo>.rsc  <<<");
  L.push("# ============================================================");
  L.push("");
  // Usa variables (:local): todo dentro de un bloque { }.
  L.push("{");
  L.push(':put "=================================================="');
  L.push(':put "  SERVIDOR OPENVPN EXISTENTE"');
  L.push(':put "  RouterOS $[/system resource get version]"');
  L.push(':put "=================================================="');
  L.push("");

  // 1. Autoridades certificadoras
  L.push(':put "--- 1. AUTORIDADES CERTIFICADORAS (la unidad de firma) ---"');
  L.push(":local nCa 0");
  L.push(":foreach c in=[/certificate find] do={");
  L.push('  :local ku [:tostr [/certificate get $c key-usage]]');
  L.push('  :if ([:typeof [:find $ku "key-cert-sign"]] != "nil") do={');
  L.push("    :set nCa ($nCa + 1)");
  L.push('    :local cn [/certificate get $c name]');
  L.push('    :local pk [/certificate get $c private-key]');
  L.push('    :put "  CA: $cn"');
  L.push('    :put "      llave privada=$pk  trusted=$[/certificate get $c trusted]  caduca=$[/certificate get $c invalid-after]"');
  L.push('    :if ($pk = false) do={ :put "      [!!] Sin llave privada: NO puede firmar clientes nuevos en este router." }');
  L.push("  }");
  L.push("}");
  L.push(':if ($nCa = 0) do={ :put "  [!!] No hay ninguna CA: este router no tiene servidor que reutilizar. Usa el modo Servidor nuevo." }');
  L.push("");

  // 2. Servidor OVPN
  L.push(':put "--- 2. SERVIDOR OpenVPN ---"');
  if (singleton) {
    L.push(':put "  enabled=$[/interface ovpn-server server get enabled]  puerto=$[/interface ovpn-server server get port]"');
    if (routerVersion !== "v6") {
      L.push(':put "  protocolo=$[/interface ovpn-server server get protocol]"');
    }
    L.push(':put "  certificado=$[/interface ovpn-server server get certificate]"');
    L.push(...signedByLines("[:tostr [/interface ovpn-server server get certificate]]", "  "));
    L.push(':put "  perfil por defecto=$[/interface ovpn-server server get default-profile]"');
  } else {
    L.push(":foreach s in=[/interface ovpn-server server find] do={");
    L.push('  :put "  $[/interface ovpn-server server get $s name]: puerto=$[/interface ovpn-server server get $s port] protocolo=$[/interface ovpn-server server get $s protocol] disabled=$[/interface ovpn-server server get $s disabled]"');
    L.push('  :put "      certificado=$[/interface ovpn-server server get $s certificate]  perfil por defecto=$[/interface ovpn-server server get $s default-profile]"');
    L.push(...signedByLines("[:tostr [/interface ovpn-server server get $s certificate]]", "    "));
    L.push("}");
    L.push(':if ([:len [/interface ovpn-server server find]] = 0) do={ :put "  [!!] No hay ningun servidor OVPN." }');
  }
  L.push("");

  // 3. Perfiles PPP
  L.push(':put "--- 3. PERFILES PPP ---"');
  L.push(":foreach p in=[/ppp profile find] do={");
  L.push('  :put "  $[/ppp profile get $p name]  local-address=$[/ppp profile get $p local-address]  remote-address=$[/ppp profile get $p remote-address]"');
  L.push("}");
  L.push("");

  // 4. Usuarios OpenVPN existentes
  L.push(':put "--- 4. USUARIOS OpenVPN QUE YA EXISTEN ---"');
  L.push(":local nU 0");
  L.push(":foreach u in=[/ppp secret find] do={");
  L.push("  :local sv [/ppp secret get $u service]");
  L.push('  :if ($sv = "ovpn" || $sv = "any") do={');
  L.push("    :set nU ($nU + 1)");
  L.push('    :put "  $[/ppp secret get $u name]  perfil=$[/ppp secret get $u profile]  ip=$[/ppp secret get $u remote-address]"');
  L.push("  }");
  L.push("}");
  L.push(':put "  Total: $nU. No repitas estos nombres ni estas IP."');
  L.push(':put "  Conectados ahora (IP en uso):"');
  L.push(':foreach a in=[/ppp active find] do={ :put "    $[/ppp active get $a name]  $[/ppp active get $a address]" }');
  L.push("");

  L.push(':put "=================================================="');
  L.push(':put "  En la web escribe: la CA que firmo el servidor (con llave"');
  L.push(':put "  privada), la red y la IP del router en ella (local-address"');
  L.push(':put "  del perfil) y una IP libre para cada usuario nuevo."');
  L.push(':put "=================================================="');
  L.push("}");
  return L.join("\n") + "\n";
}

// ============================================================================
//  4. ARCHIVO CLIENTE .ovpn
// ============================================================================

/** Limpia un PEM: normaliza saltos de linea y quita espacios sobrantes. */
function cleanPem(text, placeholder) {
  if (!text || !String(text).trim()) return placeholder;
  return String(text).replace(/\r\n/g, "\n").trim();
}

/** RouterOS 6 solo soporta TCP en OpenVPN. */
function normalizeProto(version, proto) {
  const p = String(proto || "udp").toLowerCase();
  if (Number(version) === 6) return "tcp";
  return p === "tcp" ? "tcp" : "udp";
}

/**
 * Genera el contenido de un archivo .ovpn listo para importar en OpenVPN
 * Connect / OpenVPN GUI.
 *
 * @param {boolean}  opts.embedCredentials  false => el .ovpn NO lleva usuario ni
 *        contrasena (mas seguro si el archivo se envia por correo/WhatsApp).
 * @param {boolean}  opts.redirectGateway   true = todo el trafico por la VPN;
 *        false = tunel dividido, solo las redes de opts.routes.
 * @param {string[]} opts.routes            Redes remotas en tunel dividido.
 */
export function generateOvpnFile({
  version = 7,
  remote,
  port = VPN_DEFAULTS.port,
  proto = VPN_DEFAULTS.proto,
  username = "",
  password = "",
  auth = VPN_DEFAULTS.auth,
  cipher = VPN_DEFAULTS.cipher,
  caCert = "",
  clientCert = "",
  clientKey = "",
  redirectGateway = true,
  routes = [],
  dns = VPN_DEFAULTS.dns,
  embedCredentials = true,
}) {
  const finalProto = normalizeProto(version, proto);
  const isGcm = /gcm/i.test(cipher);
  const isV6 = Number(version) === 6;
  const host = remote && remote.trim() ? remote.trim() : "<IP_DEL_SERVIDOR>";

  const lines = [
    "# ============================================================",
    "# Configuracion OpenVPN generada por Web OpenVPN - MAAT",
    `# Compatible con MikroTik RouterOS ${version}`,
    "# ============================================================",
    "client",
    "dev tun",
    `proto ${finalProto}`,
    `remote ${host} ${port}`,
    "nobind",
    "persist-key",
    "persist-tun",
    "resolv-retry infinite",
    "remote-cert-tls server",
    `auth ${auth}`,
  ];

  // RouterOS 7 negocia TLS 1.2: forzar el minimo evita degradar a TLS 1.0/1.1.
  if (!isV6) lines.push("tls-version-min 1.2");

  const dataCiphers = (list) => [...new Set(list)].join(":");

  // Compatibilidad de cifrado:
  //  - RouterOS 6: NO negocia cifrado (sin NCP) -> hay que FORZARLO.
  //  - RouterOS 7 + CBC: ofrecemos SOLO CBC. RouterOS 7.17+ tiene un bug de
  //    descifrado con AES-*-GCM ("cipher final failed") que rompe el handshake.
  //  - RouterOS 7 + GCM: elegido expresamente; GCM con CBC de respaldo.
  if (isV6) {
    lines.push(`cipher ${cipher}`);
    lines.push(`data-ciphers ${cipher}`);
    lines.push(`data-ciphers-fallback ${cipher}`);
  } else if (isGcm) {
    lines.push(
      `data-ciphers ${dataCiphers([cipher, "AES-256-GCM", "AES-128-GCM", "AES-256-CBC", "AES-128-CBC"])}`
    );
    lines.push("data-ciphers-fallback AES-256-CBC");
  } else {
    lines.push(`cipher ${cipher}`);
    lines.push(`data-ciphers ${dataCiphers([cipher, "AES-256-CBC", "AES-128-CBC"])}`);
    lines.push(`data-ciphers-fallback ${cipher}`);
  }

  // NO usamos 'auth-nocache': OpenVPN Connect lo rechaza al reconectar con
  // "Required credentials are missing for the reconnection attempt".
  lines.push("mute 10");
  lines.push("verb 3");

  if (redirectGateway) {
    lines.push("redirect-gateway def1");
  } else {
    lines.push("# Tunel dividido: solo estas redes van por la VPN.");
    for (const r of routes) {
      const parsed = parseCidr(r);
      if (!parsed.ok) continue;
      const { netInt, size } = networkBounds(parsed.ip, parsed.prefix);
      const mask = intToIp((~(size - 1) >>> 0));
      lines.push(`route ${intToIp(netInt)} ${mask}`);
    }
  }

  // DNS del cliente. El servidor OVPN de MikroTik NO hace push de DNS: el
  // 'dns-server' del perfil PPP no llega al PC/movil. Si tunelizamos todo y no
  // fijamos DNS aqui, el cliente conecta pero no resuelve nombres.
  if (redirectGateway) {
    for (const d of parseDnsList(dns)) lines.push(`dhcp-option DNS ${d}`);
  }
  lines.push("");

  if (embedCredentials && username) {
    lines.push("<auth-user-pass>");
    lines.push(username);
    lines.push(password || "");
    lines.push("</auth-user-pass>");
  } else {
    lines.push("# Las credenciales NO van dentro del archivo: OpenVPN las pedira");
    lines.push("# al conectar. Es lo recomendado si el .ovpn se envia por correo.");
    lines.push("auth-user-pass");
  }
  lines.push("");

  lines.push("<ca>");
  lines.push(cleanPem(caCert, "# >>> Pega aqui el contenido de ca.crt <<<"));
  lines.push("</ca>");
  lines.push("");
  lines.push("<cert>");
  lines.push(cleanPem(clientCert, "# >>> Pega aqui el contenido de client.crt <<<"));
  lines.push("</cert>");
  lines.push("");
  lines.push("# NOTA: MikroTik exporta la llave .key CIFRADA con la contrasena del");
  lines.push("# usuario. Al conectar, OpenVPN pedira esa misma contrasena (Private Key).");
  lines.push("<key>");
  lines.push(cleanPem(clientKey, "# >>> Pega aqui el contenido de client.key <<<"));
  lines.push("</key>");

  return lines.join("\n") + "\n";
}

// ============================================================================
//  5. OTRO MIKROTIK COMO CLIENTE (site-to-site)
// ============================================================================

/**
 * Script .rsc para que OTRO MikroTik se conecte como cliente OpenVPN al
 * servidor. Util para enlazar dos sucursales.
 */
export function generateClientRouterScript({
  version = 7,
  remote,
  port = VPN_DEFAULTS.port,
  proto = VPN_DEFAULTS.proto,
  username = "<USUARIO_PPP>",
  password = "<CLAVE_PPP>",
  auth = VPN_DEFAULTS.auth,
  cipher = VPN_DEFAULTS.cipher,
  caFilename = "ca.crt",
  clientCertFilename = "client.crt",
  clientKeyFilename = "client.key",
  interfaceName = "ovpn-out",
  addDefaultRoute = false,
  remoteNetworks = [],
} = {}) {
  const isV6 = Number(version) === 6;
  const finalProto = normalizeProto(version, proto);
  const host = escapeRos(remote && remote.trim() ? remote.trim() : "<IP_DEL_SERVIDOR>");
  const iface = sanitizeName(interfaceName, "ovpn-out");
  const user = escapeRos(username);
  const pass = escapeRos(password);

  const a = String(auth).toLowerCase();
  let c = String(cipher).toLowerCase().replace(/-cbc$/, "").replace(/-gcm$/, "");
  if (!isV6) c = c + "-cbc"; // RouterOS 7 requiere el sufijo.

  // Nombre con el que RouterOS registra el certificado importado.
  const importedCert = clientCertFilename.replace(/\.(crt|cer)$/i, "") + ".crt_0";

  const L = [];
  L.push("# ============================================================");
  L.push(`# CLIENTE OpenVPN (site-to-site) - MikroTik RouterOS ${version}`);
  L.push("# Generado por Web OpenVPN - MAAT");
  L.push("# ============================================================");
  L.push("");
  L.push("# --- 1. Sube los 3 archivos a Files y luego importalos ---");
  L.push(`#    Archivos: ${caFilename}, ${clientCertFilename}, ${clientKeyFilename}`);
  L.push(`/certificate import file-name=${caFilename} passphrase=""`);
  L.push(`/certificate import file-name=${clientCertFilename} passphrase=""`);
  L.push("# La llave privada va cifrada con la contrasena del usuario VPN:");
  L.push(`/certificate import file-name=${clientKeyFilename} passphrase="${pass}"`);
  L.push("");
  L.push("# Comprueba el nombre real del certificado importado:");
  L.push("#   /certificate print");
  L.push(`# Suele quedar como ${importedCert}. Ajustalo abajo si no coincide.`);
  L.push("");

  L.push("# --- 2. Crear la interfaz cliente OpenVPN ---");
  L.push(`/interface ovpn-client remove [find name="${iface}"]`);
  const params = [
    `add name="${iface}"`,
    `connect-to=${host}`,
    `port=${port}`,
    !isV6 ? `protocol=${finalProto}` : "",
    `user="${user}"`,
    `password="${pass}"`,
    `certificate="${importedCert}"`,
    `auth=${a}`,
    `cipher=${c}`,
    "mode=ip",
    `add-default-route=${addDefaultRoute ? "yes" : "no"}`,
    !isV6 ? "verify-server-certificate=yes" : "",
    "disabled=no",
  ]
    .filter(Boolean)
    .join(" ");
  L.push(`/interface ovpn-client ${params}`);
  L.push("");

  const validNets = remoteNetworks
    .map((n) => parseCidr(n))
    .filter((p) => p.ok);
  if (validNets.length) {
    L.push("# --- 3. Rutas hacia las redes del otro extremo ---");
    for (const p of validNets) {
      const { netInt } = networkBounds(p.ip, p.prefix);
      L.push(`/ip route add dst-address=${intToIp(netInt)}/${p.prefix} gateway="${iface}"`);
    }
    L.push("");
  }

  L.push("# --- 4. Comprobar el estado de la conexion ---");
  L.push("/interface ovpn-client print");
  L.push(`/interface ovpn-client monitor "${iface}" once`);

  return L.join("\n") + "\n";
}

// ----------------------------------------------------------------------------
//  Alias retrocompatibles (no romper imports antiguos)
// ----------------------------------------------------------------------------
export const generateRsc = generateClientRouterScript;
export const generateTerminalCommands = generateClientRouterScript;
