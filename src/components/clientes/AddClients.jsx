// ============================================================================
//  AddClients — anadir usuarios a un servidor OpenVPN que YA existe.
//
//  Seccion propia, fuera del asistente de servidor nuevo: aqui no se crea
//  infraestructura. El administrador escribe lo que ya tiene el router:
//
//    · IP publica, puerto y version  -> a donde se conectan los .ovpn
//    · la CA (unidad de firma)       -> con ella se firman los nuevos
//    · la red y la IP del router     -> cada usuario nuevo lleva una IP fija
//                                       de esa red, la que el NAT ya cubre
//
//  La CA se puede arrastrar (.crt o .ovpn) para leer su configuracion. Para la
//  red y las IP, un icono (WhereToFind) abre una guia de donde mirar en Winbox.
//  Con eso se generan el script (CA + /ppp secret con el perfil de los que ya
//  existen y su IP) y los .ovpn.
//
//  Mismo diseño por pasos que el asistente (ui/StepLayout), sin scroll largo:
//  /agregar-clientes/servidor -> usuarios -> script -> perfiles.
//  Tiene su propia sesion (ver App: SessionProvider con storageKey
//  "ovpn-existing"), separada del asistente.
// ============================================================================
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import Swal from "sweetalert2";
import { sanitizeObjectName, suggestClientIp, isValidIp } from "../../utils/mikrotikGenerator";
import { useVpnConfig, addDaysISO, VALID_PRESETS, clientIpError } from "../../hooks/useVpnConfig";
import ServerFileInput from "./ServerFileInput";
import { FinishSessionLink } from "../wizard/FinishSession";
import StepLayout, { SummaryCard } from "../ui/StepLayout";
import UserManager from "../UserManager";
import ClientForm from "../ClientForm";
import { Field, TextInput, SelectField, Callout, ScriptBox } from "../ui/FormBits";
import { LuBan, LuCircleCheck, LuCompass, LuInfo, LuOctagonX, LuShieldCheck, LuTriangleAlert } from "react-icons/lu";

const VERSIONS = [
  { id: "v6", label: "RouterOS 6" },
  { id: "v7-legacy", label: "RouterOS 7.0 – 7.16" },
  { id: "v7", label: "RouterOS 7.17+" },
];

/** Pasos de esta seccion: cada uno es /agregar-clientes/<id>. */
const STEPS = [
  { id: "servidor", n: 1, label: "Servidor", hint: "CA, IP, puerto y red" },
  { id: "usuarios", n: 2, label: "Usuarios", hint: "Los nuevos y su IP" },
  { id: "script", n: 3, label: "Script", hint: "Aplicar en el router" },
  { id: "perfiles", n: 4, label: "Perfiles", hint: "Archivos .ovpn" },
];

/** Tarjeta del paso actual. */
const Section = ({ title, description, children }) => (
  <section className="glass glass-topline rounded-2xl overflow-hidden">
    <header className="px-5 md:px-6 py-5 border-b border-slate-200/70 dark:border-white/10">
      <div className="min-w-0">
        <h2 className="text-lg font-bold text-slate-800 dark:text-white leading-tight">{title}</h2>
        {description && (
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400 leading-snug">
            {description}
          </p>
      )}
      </div>
    </header>
    <div className="px-5 md:px-6 py-5 space-y-5">{children}</div>
  </section>
);

/** Donde encontrar en el router cada dato que pide la pagina. */
const WHERE = [
  ["Puerto y protocolo", "PPP → OVPN Servers (7.17+) o PPP → Interface → botón OVPN Server (6 / 7.0–7.16)", "/interface ovpn-server server print"],
  ["CA (unidad de firma)", "System → Certificates: la que tiene flags K y A (llave privada y autoridad). Su .crt suele estar en Files", "/certificate print"],
  ["PPP - Profile", "PPP → Secrets, columna Profile de un usuario que ya funciona (ej. prof-…)", "/ppp secret print"],
  ["Red e IP del router", "PPP → Profiles → ese perfil: Local Address = IP del router; la máscara, en el servidor OVPN (Netmask). La red también está en IP → Firewall → NAT, Src. Address de la regla srcnat", "/ppp profile print"],
  ["Pool (IP automáticas)", "IP → Pool: el rango del Remote Address del perfil. No uses esas IP como fijas", "/ip pool print"],
  ["IP ya ocupadas", "PPP → Secrets (columna Remote Address) y PPP → Active Connections (Address)", "/ppp active print"],
];

/**
 * Icono "?" que abre la guia en un recuadro flotante (clic fuera o Esc cierra).
 * Va dentro de un contenedor "relative" (el del campo): el icono se coloca
 * arriba a la derecha y el recuadro se abre desde el borde IZQUIERDO del campo
 * hacia la derecha, para que la tarjeta de la seccion no lo recorte.
 */
const WhereToFind = () => {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label="¿Dónde encuentro estos datos en el router?"
        title="¿Dónde encuentro estos datos en el router?"
        className={`absolute top-0 right-0 grid place-items-center w-6 h-6 rounded-full text-xs font-bold border transition-colors ${
          open
            ? "bg-sky-500 border-sky-500 text-white"
            : "border-sky-400/60 text-sky-600 dark:text-sky-300 hover:bg-sky-500/10"
        }`}
      >
        ?
      </button>
      {open && (
        <div
          role="dialog"
          aria-label="¿Dónde encuentro estos datos en el router?"
          className="absolute left-0 top-8 z-30 w-[min(34rem,calc(100vw-4rem))] rounded-xl border border-sky-300/60 dark:border-sky-500/30 bg-white dark:bg-slate-900 shadow-xl p-4 text-left text-sm text-slate-700 dark:text-slate-200"
        >
          <p className="font-bold text-sky-700 dark:text-sky-300 mb-2">
            <LuCompass className="inline w-4 h-4 mr-1.5 -mt-0.5" />
            ¿Dónde encuentro estos datos en el router?
          </p>
          <ul className="space-y-1.5">
            {WHERE.map(([what, where, cmd]) => (
              <li key={what}>
                <strong>{what}:</strong> {where}.{" "}
                <span className="whitespace-nowrap text-xs opacity-80">
                  Terminal: <code>{cmd}</code>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};

const AddClients = () => {
  const {
    session,
    users,
    names,
    net,
    isV6,
    updateSession,
    addUser,
    updateUser,
    removeUser,
    serverErrors,
    serverOk,
    userErrors,
    usersOk,
    warnings,
    effectiveValidUntil,
    validDays,
    addScript,
    inspectScript,
    pendingUsers,
    buildRevokeScript,
    markServerDeployed,
    markUsersDeployed,
  } = useVpnConfig();
  const { paso } = useParams();
  const [touched, setTouched] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState(null);

  const update = (patch) => {
    setTouched(true);
    updateSession(patch);
  };
  const err = (k) => (touched ? serverErrors[k] : undefined);

  const routerIp = session.localAddress.trim();
  const hasProfile = Boolean(session.existingProfile);
  const canSuggest = net.valid && !serverErrors.vpnNetwork && isValidIp(routerIp);

  // Siguiente IP de la red sin usar en esta lista. Solo sin perfil: con perfil
  // la web no conoce su pool y podria proponer una IP de dentro.
  const suggestFrom = (taken) => {
    if (!canSuggest) return null;
    const ip = suggestClientIp(session.vpnNetwork, routerIp, taken.filter(Boolean));
    return ip && !clientIpError(ip, session) ? ip : null;
  };

  // Error de IP de cada usuario (formato, red, repetida).
  const ipErrors = useMemo(() => {
    const out = {};
    const seen = new Map();
    for (const u of users) {
      const ip = (u.ip || "").trim();
      const e = clientIpError(ip, session);
      if (e) out[u.id] = e;
      else if (ip && seen.has(ip)) out[u.id] = `Repetida con "${seen.get(ip)}".`;
      if (ip) seen.set(ip, u.name);
    }
    return out;
  }, [users, session]);

  const markApplied = () => {
    markServerDeployed();
    markUsersDeployed(users.map((u) => u.id));
  };

  // Con perfil, la IP queda vacia (automatica del pool, como los que ya
  // existen). Sin perfil hace falta una: se propone la siguiente de la red.
  const handleAdd = (u) =>
    addUser({ ...u, ip: hasProfile ? "" : (suggestFrom(users.map((x) => x.ip)) ?? "") });

  const fillEmptyIps = () => {
    const taken = users.map((u) => u.ip).filter(Boolean);
    for (const u of users) {
      if (u.deployed || (u.ip || "").trim()) continue;
      const ip = suggestFrom(taken);
      if (!ip) break;
      taken.push(ip);
      updateUser(u.id, { ip });
    }
  };

  const handleRemove = async (user) => {
    const res = await Swal.fire({
      title: `Quitar a "${user.name}"?`,
      html:
        "<p>Se quita de esta lista. <strong>No toca el router:</strong> si ya lo creaste allí, " +
        "usa <em>Revocar</em> para cortarle el acceso de verdad.</p>",
      icon: "question",
      showCancelButton: true,
      confirmButtonText: "Quitar",
      cancelButtonText: "Cancelar",
      confirmButtonColor: "#E11D48",
      background: "#F9FAFB",
      customClass: { popup: "rounded-2xl shadow-xl" },
    });
    if (res.isConfirmed) removeUser(user.id);
  };

  const emptyIps = users.filter((u) => !u.deployed && !(u.ip || "").trim()).length;

  const index = STEPS.findIndex((s) => s.id === paso);
  if (index < 0) return <Navigate to="/agregar-clientes/servidor" replace />;
  const current = STEPS[index].id;
  const state = {
    servidor: serverOk,
    usuarios: usersOk && users.length > 0,
    script: Boolean(session.serverDeployed),
    perfiles: Boolean(session.profilesGenerated),
  };
  // Como en el asistente: no se avanza con el paso actual incompleto.
  const nextDisabled =
    (current === "servidor" && !serverOk) || (current === "usuarios" && !state.usuarios);

  const proto = isV6 ? "TCP" : session.protocol.toUpperCase();
  const summary = (
    <SummaryCard
      rows={[
        { label: "Servidor", value: session.publicIp || "—", warn: !session.publicIp },
        { label: "Puerto", value: `${session.port || "—"}/${proto}` },
        { label: "CA", value: session.existingCa || "—", warn: !session.existingCa },
        { label: "Red VPN", value: net.valid ? net.network : session.vpnNetwork || "—" },
        { label: "Perfil", value: session.existingProfile || "ninguno" },
        { label: "Usuarios", value: users.length, warn: users.length === 0 },
      ]}
    />
  );

  return (
    <StepLayout
      eyebrow="Servidor existente"
      navLabel="Pasos para añadir clientes"
      title="Añadir clientes a un servidor existente"
      description="Los usuarios nuevos se firman con la CA del router y se conectan a su IP pública y puerto, en la red que el NAT ya deja salir. No se crea ni se modifica nada más."
      steps={STEPS}
      state={state}
      current={current}
      basePath="/agregar-clientes"
      summary={summary}
      footer={<FinishSessionLink to="/agregar-clientes/servidor" />}
      prev={STEPS[index - 1]}
      next={STEPS[index + 1]}
      nextDisabled={nextDisabled}
    >
      {/* 1. Datos del servidor */}
      {current === "servidor" && (
        <Section
          title="Datos del servidor"
          description={
            <>
              Los que ya tiene el router y usan los clientes actuales. ¿Vas a montar una VPN desde
              cero?{" "}
              <Link to="/asistente/servidor" className="font-semibold text-sky-600 dark:text-sky-400 hover:underline">
                Usa el asistente de servidor nuevo
              </Link>
              .
            </>
          }
        >
          <div>
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200 mb-2">
              Versión de RouterOS
            </p>
            <div role="radiogroup" className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {VERSIONS.map((v) => {
                const active = session.routerVersion === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => updateSession({ routerVersion: v.id })}
                    className={`rounded-xl border px-3 py-2 text-sm font-semibold transition-all ${
                      active
                        ? "border-sky-400 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                        : "border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-sky-300"
                    }`}
                  >
                    {v.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <Field label="IP pública o dominio" error={err("publicIp")}>
              <TextInput
                type="text"
                value={session.publicIp}
                onChange={(e) => update({ publicIp: e.target.value })}
                placeholder="181.188.203.190"
                invalid={Boolean(err("publicIp"))}
              />
            </Field>
            <Field label="Puerto" hint="El del servidor OVPN, ya abierto en el firewall." error={err("port")}>
              <TextInput
                type="number"
                value={session.port}
                onChange={(e) => update({ port: e.target.value })}
                placeholder="1194"
                min="1"
                max="65535"
                invalid={Boolean(err("port"))}
              />
            </Field>
            <Field label="Protocolo" hint={isV6 ? "RouterOS 6 solo admite TCP." : undefined}>
              {isV6 ? (
                <div className="input-vpn opacity-70">TCP (único en RouterOS 6)</div>
              ) : (
                <select
                  value={session.protocol}
                  onChange={(e) => update({ protocol: e.target.value })}
                  className="input-vpn"
                >
                  <option value="udp">UDP</option>
                  <option value="tcp">TCP</option>
                </select>
              )}
            </Field>
          </div>

          <Field
            label="CA (unidad de firma)"
            hint="La que ya existe en el router: no se recrea ni se exporta de nuevo. Escribe su nombre (System → Certificates, con flag K) o arrastra su .crt / un .ovpn a la zona de abajo."
            error={err("existingCa")}
          >
            <ServerFileInput session={session} update={update} invalid={Boolean(err("existingCa"))} />
          </Field>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="relative">
              {/* La guia va en un icono junto a la etiqueta, fuera del <label>. */}
              <WhereToFind />
              <Field
                label="Red de la VPN"
                hint="La que ya usan los clientes y cubre el NAT (src-address de la regla)."
                error={err("vpnNetwork")}
              >
                <TextInput
                  type="text"
                  value={session.vpnNetwork}
                  onChange={(e) => update({ vpnNetwork: e.target.value.trim() })}
                  onBlur={() => {
                    // La IP del router suele ser la primera de la red: se propone.
                    if (!routerIp && net.valid) updateSession({ localAddress: net.localAddress });
                  }}
                  placeholder="10.10.10.0/24"
                  invalid={Boolean(err("vpnNetwork"))}
                />
              </Field>
            </div>
            <Field
              label="IP del router en esa red"
              hint="El local-address del perfil PPP del servidor. Normalmente la .1."
              error={err("localAddress")}
            >
              <TextInput
                type="text"
                value={session.localAddress}
                onChange={(e) => update({ localAddress: e.target.value.trim() })}
                placeholder={net.valid ? net.localAddress : "10.10.10.1"}
                invalid={Boolean(err("localAddress"))}
              />
            </Field>
            <Field
              label="DNS para los clientes"
              hint="Se escriben en el .ovpn: MikroTik no los envía solo."
              error={err("dns")}
            >
              <TextInput
                type="text"
                value={session.dns}
                onChange={(e) => update({ dns: e.target.value })}
                placeholder="8.8.8.8,1.1.1.1"
                invalid={Boolean(err("dns"))}
              />
            </Field>
            <Field
              label="PPP - Profile"
              hint="El de los que ya existen (PPP → Secrets, columna Profile). Los nuevos quedan iguales; sin IP escrita, su pool les da una."
            >
              <TextInput
                type="text"
                value={session.existingProfile}
                onChange={(e) => updateSession({ existingProfile: sanitizeObjectName(e.target.value) })}
                placeholder="prof-vpn1"
              />
            </Field>
            <Field label="Los certificados nuevos caducan el" error={err("validUntil")}>
              <TextInput
                type="date"
                value={effectiveValidUntil}
                min={addDaysISO(1)}
                onChange={(e) => update({ validUntil: e.target.value })}
                invalid={Boolean(err("validUntil"))}
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {VALID_PRESETS.map((p) => {
                  const presetDate = addDaysISO(p.days);
                  const active = effectiveValidUntil === presetDate;
                  return (
                    <button
                      key={p.days}
                      type="button"
                      onClick={() => updateSession({ validUntil: presetDate })}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                        active
                          ? "bg-sky-500 border-sky-500 text-white"
                          : "border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-sky-500/10"
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
            </Field>
            <SelectField
              label="Tamaño de clave"
              value={session.keySize}
              onChange={(e) => updateSession({ keySize: e.target.value })}
              options={[
                { value: "2048", label: "2048 bits (recomendado)" },
                { value: "4096", label: "4096 bits (firma lenta)" },
              ]}
              hint={`${validDays} días de validez.`}
            />
          </div>

          {warnings.length > 0 && (
            <Callout tone="amber" icon={LuTriangleAlert} title="Ten en cuenta">
              <ul className="list-disc list-inside space-y-1">
                {warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </Callout>
          )}
          {!serverOk && touched && (
            <Callout tone="rose" icon={LuOctagonX} title="Faltan datos">
              <ul className="list-disc list-inside space-y-1">
                {Object.values(serverErrors).map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            </Callout>
          )}

          <details className="rounded-xl border border-slate-200 dark:border-white/10 p-4">
            <summary className="cursor-pointer text-sm font-bold text-slate-700 dark:text-slate-200">
              ¿No recuerdas algún dato? Inspecciona el router
              <span className="ml-2 text-xs font-normal text-slate-500 dark:text-slate-400">
                script de solo lectura
              </span>
            </summary>
            <div className="mt-4">
              <ScriptBox
                title="Inspeccionar el servidor existente"
                subtitle="No cambia nada. Lista las CA (y si pueden firmar), el servidor OVPN con su puerto y la CA que lo firmó, los perfiles PPP con su red, y los usuarios con las IP que ya están en uso."
                script={inspectScript}
                fileName="inspeccionar-openvpn.rsc"
                tone="emerald"
              />
            </div>
          </details>
        </Section>
      )}

      {/* 2. Usuarios nuevos */}
      {current === "usuarios" && (
        <Section
          title="Usuarios nuevos"
          description="Solo los que vas a crear. Con perfil, su IP puede quedar automática (del pool)."
        >
          <UserManager
            users={users}
            names={names}
            onAdd={handleAdd}
            onUpdate={updateUser}
            onRemove={handleRemove}
            onRevoke={(u) => setRevokeTarget(u.name)}
          />

          {users.length > 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-white/10 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                    IP fija de cada usuario
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {hasProfile
                      ? "Vacía = automática: la reparte el pool del perfil, como a los que ya existen. "
                      : "Sin perfil, cada usuario necesita su IP. "}
                    Si escribes una fija: dentro de{" "}
                    {net.valid ? <code>{net.network}</code> : "la red"}, fuera del pool (IP → Pool) y
                    que nadie la use (PPP → Secrets y Active Connections).
                  </p>
                </div>
                {!hasProfile && emptyIps > 0 && canSuggest && (
                  <button
                    type="button"
                    onClick={fillEmptyIps}
                    className="px-3 py-1.5 rounded-lg text-xs font-bold border border-sky-400/60 text-sky-700 dark:text-sky-300 hover:bg-sky-500/10"
                  >
                    Proponer IP libres
                  </button>
                )}
              </div>
              <ul className="space-y-2">
                {users.map((u) => (
                  <li key={u.id} className="grid grid-cols-1 sm:grid-cols-[1fr_12rem] gap-2 items-start">
                    <span className="pt-2 text-sm font-semibold text-slate-700 dark:text-slate-200 truncate">
                      {u.name}
                      {u.deployed && (
                        <span className="ml-2 text-xs font-normal text-emerald-600 dark:text-emerald-400">
                          ya en el script
                        </span>
                      )}
                    </span>
                    <div>
                      <TextInput
                        type="text"
                        aria-label={`IP de ${u.name}`}
                        value={u.ip || ""}
                        disabled={u.deployed}
                        onChange={(e) => updateUser(u.id, { ip: e.target.value.replace(/[^\d.]/g, "") })}
                        placeholder={hasProfile ? "automática (pool)" : "10.10.10.50"}
                        invalid={Boolean(ipErrors[u.id]) && !u.deployed}
                      />
                      {ipErrors[u.id] && !u.deployed && (
                        <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{ipErrors[u.id]}</p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {users.length > 0 && !usersOk && userErrors.users && (
            <Callout tone="amber" icon={LuTriangleAlert} title="Antes de continuar">
              {userErrors.users}
            </Callout>
          )}
        </Section>
      )}

      {/* 3. Script */}
      {current === "script" && (
        <Section
          title="Script para el router"
          description="Súbelo a Files e impórtalo. Comprueba la CA antes de crear nada."
        >
          {!serverOk || !usersOk ? (
            <Callout tone="blue" icon={LuInfo} title="Completa los pasos anteriores">
              {!serverOk
                ? "Faltan datos del servidor (paso 1)."
                : userErrors.users || "Añade al menos un usuario nuevo (paso 2)."}
            </Callout>
          ) : pendingUsers.length > 0 ? (
            <>
              <Callout tone="blue" icon={LuShieldCheck} title="Qué hace este script">
                <ul className="list-disc list-inside space-y-1">
                  <li>
                    <strong>Misma unidad de firma:</strong> firma a los nuevos con la CA{" "}
                    <code>{names.ca}</code>. Antes comprueba que exista y conserve su llave
                    privada, y muestra cuándo caduca.
                  </li>
                  <li>
                    <strong>Misma red:</strong>{" "}
                    {names.customProfile ? (
                      <>
                        usan el perfil <code>{names.prof}</code>, igual que los que ya existen, con
                        su IP fija o, si la dejas vacía, una de su pool.
                      </>
                    ) : (
                      <>
                        cada usuario con su IP fija en <code>{net.network}</code> y el router en{" "}
                        <code>{routerIp}</code>.
                      </>
                    )}{" "}
                    Esa red ya la cubre el NAT.
                  </li>
                  <li>
                    <strong>La CA no se toca:</strong>{" "}
                    {session.existingCaPem
                      ? "ya la subiste, así que no se exporta de nuevo."
                      : "solo se exporta su .crt a Files si no está allí."}
                  </li>
                  <li>
                    Si un nombre o una IP ya están en uso en el router, ese usuario se omite en
                    vez de pisar al que ya funciona.
                  </li>
                  <li>No crea ni modifica el servidor, el pool, el firewall ni el NAT.</li>
                </ul>
              </Callout>
              <ScriptBox
                title={`Añadir ${pendingUsers.length} usuario(s)`}
                subtitle={`Importa con: /import file-name=añadir-clientes.rsc — el firmado tarda 1-3 minutos por usuario.`}
                script={addScript}
                fileName="añadir-clientes.rsc"
                tone="emerald"
                onUse={markApplied}
              />
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Después, en <strong>Files</strong> descarga de cada usuario nuevo su{" "}
                <code>.crt</code> y su <code>.key</code>
                {session.existingCaPem ? " (la CA ya está cargada)" : <> y el <code>{names.ca}.crt</code></>}.
              </p>
            </>
          ) : (
            <Callout tone="emerald" icon={LuCircleCheck} title="Script generado para todos">
              Ya copiaste o descargaste el script con todos los usuarios de la lista. Si añades
              otro en el paso 2, aparecerá aquí.
            </Callout>
          )}

          {revokeTarget && (
            <div className="space-y-3">
              <Callout tone="rose" icon={LuBan} title={`Revocar a ${revokeTarget}`}>
                Borra su <code>/ppp secret</code>, cierra su sesión y elimina su certificado. El
                resto de usuarios sigue funcionando.{" "}
                <button
                  type="button"
                  onClick={() => setRevokeTarget(null)}
                  className="font-semibold underline"
                >
                  Cerrar
                </button>
              </Callout>
              <ScriptBox
                title={`Revocar a ${revokeTarget}`}
                script={buildRevokeScript([{ name: revokeTarget }])}
                fileName={`revocar_${revokeTarget}.rsc`}
                tone="rose"
              />
            </div>
          )}
        </Section>
      )}

      {/* 4. Perfiles */}
      {current === "perfiles" && (
        <Section
          title="Perfiles .ovpn"
          description={`Apuntan a ${session.publicIp || "la IP pública"}:${session.port || "puerto"} y llevan la CA ${names.ca}.`}
        >
          {users.length > 0 ? (
            <ClientForm />
          ) : (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Añade usuarios en el paso 2 y aplica el script: después suelta aquí sus archivos.
            </p>
          )}
        </Section>
      )}
    </StepLayout>
  );
};

export default AddClients;
