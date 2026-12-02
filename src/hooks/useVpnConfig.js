// ============================================================================
//  useVpnConfig — todo lo que se deduce de la sesión, en un solo sitio.
//
//  Antes esta logica vivia dentro del componente gigante de la seccion
//  "Servidor". Al partir el flujo en pasos, cada uno necesita las mismas
//  cuentas (validación, nombres de objetos, scripts), así que se extraen aquí.
// ============================================================================
import { useMemo } from "react";
import {
  generateServerScript,
  generateAddUsersScript,
  generateRevokeUsersScript,
  generateDiagnosticScript,
  generateInspectScript,
  deriveVpnNetwork,
  validatePoolRange,
  validateGateway,
  validateClientIp,
  resolveNames,
  parseDnsList,
  isValidHost,
  isValidIp,
  isPrivateIp,
  VPN_DEFAULTS,
} from "../utils/mikrotikGenerator";
import { checkPassword } from "../utils/password";
import { useSession } from "../context/SessionContext";

/**
 * Error de la IP de un usuario nuevo en un servidor existente, o null.
 * Vacia = automatica del pool del perfil (solo si hay perfil). Escrita: dentro
 * de la red y sin ser la del router. Que no este usada ni dentro de un pool lo
 * comprueba el administrador (la web no ve el router); el script, al menos,
 * omite al usuario si la IP ya la tiene otro secret o una conexion activa.
 */
export function clientIpError(ip, session) {
  const value = String(ip ?? "").trim();
  if (!value)
    return session.existingProfile
      ? null
      : "Falta la IP. Escríbela, o indica el perfil PPP para que la reparta su pool.";
  const err = validateClientIp(value, session.vpnNetwork, session.localAddress);
  return err;
}

/** Fecha local en formato YYYY-MM-DD (sin desfase de zona horaria). */
export function toISODate(date) {
  const off = date.getTimezoneOffset();
  return new Date(date.getTime() - off * 60000).toISOString().slice(0, 10);
}

/** Fecha de hoy + n días, en YYYY-MM-DD. */
export function addDaysISO(n) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return toISODate(d);
}

/**
 * Nombres de los objetos del router para esta sesion. En modo "servidor
 * existente" la CA y el perfil pueden tener nombres propios (creados a mano).
 * Todo lo que arme scripts, reparta certificados o muestre archivos debe usar
 * esta funcion, para que nadie se quede con los nombres deducidos.
 */
export function namesForSession(session) {
  const existing = session.serverMode === "existing";
  return resolveNames({
    routerVersion: session.routerVersion,
    vpnName: session.vpnName,
    caName: existing ? session.existingCa : "",
    profileName: existing ? session.existingProfile : "",
    // En un servidor existente los certificados se llaman como el usuario,
    // igual que los que ya tiene (y que el script de anadir).
    plainCerts: existing,
  });
}

export const VALID_PRESETS = [
  { label: "30 días", days: 30 },
  { label: "90 días", days: 90 },
  { label: "1 año", days: 365 },
  { label: "5 años", days: 1825 },
  { label: "10 años", days: 3650 },
];

export function useVpnConfig() {
  const ctx = useSession();
  const { session, users } = ctx;

  const isV6 = session.routerVersion === "v6";
  const isExisting = session.serverMode === "existing";
  const { routerVersion, vpnName, serverMode, existingCa, existingProfile } = session;
  const names = useMemo(
    () => namesForSession({ routerVersion, vpnName, serverMode, existingCa, existingProfile }),
    [routerVersion, vpnName, serverMode, existingCa, existingProfile]
  );

  // --- Caducidad de los certificados ---------------------------------------
  const todayISO = toISODate(new Date());
  const effectiveValidUntil = session.validUntil || addDaysISO(3650);
  const validDays = Math.round(
    (new Date(`${effectiveValidUntil}T00:00:00`) - new Date(`${todayISO}T00:00:00`)) / 86400000
  );

  // --- Red de la VPN --------------------------------------------------------
  const net = useMemo(() => deriveVpnNetwork(session.vpnNetwork), [session.vpnNetwork]);

  // --- Validacion -----------------------------------------------------------
  // Se separan los errores del SERVIDOR de los de USUARIOS para que cada paso
  // del asistente sepa si esta completo por si mismo.
  const serverErrors = useMemo(() => {
    const e = {};
    if (!session.publicIp.trim()) e.publicIp = "Indica la IP pública o el dominio del MikroTik.";
    else if (!isValidHost(session.publicIp.trim()))
      e.publicIp = "No parece una IPv4 ni un dominio valido (ej. 181.188.203.190 o vpn.midominio.ec).";

    const p = Number(session.port);
    if (!session.port) e.port = "Indica el puerto de OpenVPN.";
    else if (!Number.isInteger(p) || p < 1 || p > 65535) e.port = "El puerto va de 1 a 65535.";

    if (session.dns.trim() && parseDnsList(session.dns).length === 0)
      e.dns = "Ningun DNS valido. Escribe IPs separadas por coma (ej. 8.8.8.8,1.1.1.1).";

    if (validDays < 1) e.validUntil = "La fecha de caducidad debe ser posterior a hoy.";

    // Servidor existente: el pool, el firewall y el NAT ya estan en el router y
    // no se tocan. Importan la CA con la que firmar y la red en la que van las
    // IP fijas de los nuevos (con la IP del router dentro de ella).
    if (isExisting) {
      if (!session.existingCa.trim())
        e.existingCa = "Escribe el nombre de la CA (unidad de firma) tal como aparece en System → Certificates, o sube su .crt.";
      else if (session.existingCaNotAfter && session.existingCaNotAfter <= todayISO)
        e.existingCa = `La CA caducó el ${session.existingCaNotAfter}: ya no puede firmar certificados válidos.`;
      if (!session.vpnNetwork.trim())
        e.vpnNetwork = "Indica la red de la VPN que ya tiene el router (ej. 10.10.10.0/24).";
      else if (net.error) e.vpnNetwork = net.error;
      if (!session.localAddress.trim())
        e.localAddress = "Indica la IP del router en esa red (el local-address, normalmente la .1).";
      else {
        const gwErr = validateGateway(session.localAddress.trim(), session.vpnNetwork, "");
        if (gwErr) e.localAddress = gwErr;
      }
      return e;
    }

    if (net.error) e.vpnNetwork = net.error;

    const poolErr = validatePoolRange(session.poolRange, session.vpnNetwork);
    if (poolErr) e.poolRange = poolErr;

    const gwErr = validateGateway(session.localAddress, session.vpnNetwork, session.poolRange);
    if (gwErr) e.localAddress = gwErr;

    // RouterOS 7.24+ exige indicar por que interfaz sale el NAT.
    if (!String(session.wanName ?? "").trim())
      e.wanName =
        session.wanType === "interface"
          ? "Indica la interfaz de salida a Internet (ej. ether1, pppoe-out1)."
          : "Indica la lista de interfaces de salida (normalmente WAN).";
    else if (/["\\$]/.test(session.wanName))
      e.wanName = "El nombre no puede llevar comillas, barras ni $.";
    return e;
  }, [session, net, validDays, isExisting, todayISO]);

  const userErrors = useMemo(() => {
    if (!users.length) return { users: "Añade al menos un usuario al servidor." };
    if (isExisting) {
      for (const u of users.filter((x) => !x.deployed)) {
        const ipErr = clientIpError(u.ip, session);
        if (ipErr) return { users: `IP de "${u.name}": ${ipErr}`, ip: { [u.id]: ipErr } };
      }
      const seen = new Map();
      for (const u of users) {
        const ip = (u.ip || "").trim();
        if (!ip) continue;
        if (seen.has(ip))
          return {
            users: `La IP ${ip} está repetida: "${seen.get(ip)}" y "${u.name}".`,
            ip: { [u.id]: "IP repetida" },
          };
        seen.set(ip, u.name);
      }
    }
    const bad = users.find((u) => checkPassword(u.password || "").error);
    if (bad)
      return {
        users: `La contraseña de "${bad.name}" no es valida: ${checkPassword(bad.password || "").error}`,
      };
    return {};
  }, [users, isExisting, session]);

  const serverOk = Object.keys(serverErrors).length === 0;
  const usersOk = Object.keys(userErrors).length === 0;

  // --- Avisos que no bloquean ----------------------------------------------
  const warnings = useMemo(() => {
    const w = [];
    if (isExisting) {
      // En este modo no se crea NAT ni nada de red: solo importan los avisos
      // que afectan a los .ovpn y a la firma.
      if (session.publicIp && isValidIp(session.publicIp) && isPrivateIp(session.publicIp))
        w.push(
          `${session.publicIp} es una IP privada. Los clientes deben usar la MISMA IP o dominio publico que ya usan los usuarios actuales.`
        );
      if (isV6 && session.protocol === "udp")
        w.push("RouterOS 6 solo soporta TCP en OpenVPN: los perfiles usaran TCP.");
      const caEnd = session.existingCaNotAfter;
      if (caEnd && caEnd > todayISO && effectiveValidUntil > caEnd)
        w.push(`La CA caduca el ${caEnd}: los usuarios nuevos dejarán de conectar ese día, aunque su certificado diga otra cosa.`);
      return w;
    }
    if (session.publicIp && isValidIp(session.publicIp) && isPrivateIp(session.publicIp))
      w.push(
        `${session.publicIp} es una IP privada. Si el MikroTik esta detras de un modem, tendrás que redirigir el puerto ${session.port} hacia el router.`
      );
    if (session.natMode === "srcnat" && session.publicIp && !isValidIp(session.publicIp))
      w.push(
        "Has indicado un dominio, no una IP. RouterOS necesita una IP en to-addresses, así que el script usará masquerade. Escribe la IP pública fija si la tienes."
      );
    if (session.natMode === "masquerade")
      w.push(
        "Masquerade traduce a la IP de la interfaz de salida. Si tu IP pública esta en la interfaz 'lo' y sales por CGNAT, esa IP no tiene retorno: usa src-nat."
      );
    if (isV6 && session.protocol === "udp")
      w.push("RouterOS 6 solo soporta TCP en OpenVPN: el script forzara TCP.");
    return w;
  }, [session, isV6, isExisting, todayISO, effectiveValidUntil]);

  // --- Scripts --------------------------------------------------------------
  const scriptOpts = useMemo(
    () => ({
      routerVersion: session.routerVersion,
      vpnName: session.vpnName,
      publicIp: session.publicIp.trim(),
      port: session.port || VPN_DEFAULTS.port,
      proto: isV6 ? "tcp" : session.protocol,
      network: net.valid ? net.network : session.vpnNetwork,
      netmask: net.netmask,
      localAddress: session.localAddress,
      poolRange: session.poolRange,
      dns: session.dns,
      daysValid: validDays,
      natMode: session.natMode,
      keySize: session.keySize,
      wanType: session.wanType,
      wanName: session.wanName,
    }),
    [session, isV6, net, validDays]
  );

  const allUsers = useMemo(
    () => users.map((u) => ({ name: u.name, password: u.password })),
    [users]
  );
  // Los "nuevos" son los que aún no se han incluido en ningun script.
  const pendingUsers = useMemo(() => users.filter((u) => !u.deployed), [users]);

  const fullScript = useMemo(
    () => generateServerScript({ ...scriptOpts, users: allUsers }),
    [scriptOpts, allUsers]
  );

  const addScript = useMemo(
    () =>
      generateAddUsersScript({
        routerVersion: session.routerVersion,
        vpnName: session.vpnName,
        // Solo los nombres ESCRITOS: uno deducido no debe pasar por "CA propia"
        // (quitaria el prefijo de los certificados y, en un servidor existente,
        // se exigiria una CA que quiza no es la del router).
        caName: names.customCa ? names.ca : "",
        profileName: names.customProfile ? names.prof : "",
        users: pendingUsers.map((u) => ({ name: u.name, password: u.password, ip: u.ip })),
        daysValid: validDays,
        keySize: session.keySize,
        // Servidor existente: cada usuario con su IP fija en la red del router.
        localAddress: isExisting ? session.localAddress.trim() : "",
        network: isExisting && net.valid ? net.network : "",
        // La CA que ya existe no se toca: si su .crt se subio a la web no hace
        // falta exportarlo; si no, solo se exporta cuando falta en Files.
        exportCa: !isExisting ? "always" : session.existingCaPem ? "never" : "if-missing",
      }),
    [
      session.routerVersion,
      session.vpnName,
      session.keySize,
      session.localAddress,
      session.existingCaPem,
      net,
      isExisting,
      names,
      pendingUsers,
      validDays,
    ]
  );

  const inspectScript = useMemo(
    () => generateInspectScript({ routerVersion: session.routerVersion }),
    [session.routerVersion]
  );

  const diagnosticScript = useMemo(
    () =>
      generateDiagnosticScript({
        routerVersion: session.routerVersion,
        vpnName: session.vpnName,
        port: session.port || VPN_DEFAULTS.port,
        proto: isV6 ? "tcp" : session.protocol,
        network: net.valid ? net.network : session.vpnNetwork,
      }),
    [session, isV6, net]
  );

  /** Script de revocación para los usuarios indicados. */
  const buildRevokeScript = (targets) =>
    generateRevokeUsersScript({
      routerVersion: session.routerVersion,
      vpnName: session.vpnName,
      caName: names.customCa ? names.ca : "",
      plainCerts: isExisting,
      users: targets.map((u) => ({ name: u.name })),
    });

  return {
    ...ctx,
    isV6,
    isExisting,
    names,
    net,
    todayISO,
    effectiveValidUntil,
    validDays,
    serverErrors,
    userErrors,
    serverOk,
    usersOk,
    warnings,
    fullScript,
    addScript,
    diagnosticScript,
    inspectScript,
    pendingUsers,
    buildRevokeScript,
  };
}
