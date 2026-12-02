// ============================================================================
//  ServerFileInput — campo de la CA de "Anadir clientes".
//
//  Se escribe el nombre de la CA o se ARRASTRA un archivo a la zona de abajo
//  (no abre el explorador de archivos) para que la web lea la configuracion:
//    · el .crt de la CA (ca-ovpn.crt de Files) -> nombre, caducidad y el PEM
//      publico, que va en el <ca> de los .ovpn (asi no se toca la CA del router)
//    · un .ovpn que ya conecta -> ademas IP, puerto, protocolo y cifrado
//  Todo se lee en el navegador; de un .ovpn se descartan llave y contrasena.
// ============================================================================
import React, { useState } from "react";
import { readServerFile } from "../../utils/certInfo";
import { sanitizeObjectName } from "../../utils/mikrotikGenerator";
import { TextInput } from "../ui/FormBits";
import { LuCircleCheck, LuFileText } from "react-icons/lu";

const ServerFileInput = ({ session, update, invalid }) => {
  const [dragging, setDragging] = useState(false);
  const [message, setMessage] = useState(null); // { tone, text }

  const read = async (file) => {
    if (!file) return;
    if (file.size > 256 * 1024) {
      setMessage({ tone: "rose", text: "El archivo es demasiado grande para ser un .crt o un .ovpn." });
      return;
    }
    const r = readServerFile(await file.text());
    if (!r.ok) {
      // El .crt de un usuario dice al menos como se llama su CA.
      if (r.issuerCN && !session.existingCa) update({ existingCa: sanitizeObjectName(r.issuerCN) });
      setMessage({ tone: "rose", text: r.error });
      return;
    }
    const patch = {};
    if (r.caPem) {
      patch.existingCaPem = r.caPem;
      patch.existingCaNotAfter = r.caNotAfter ?? "";
      if (r.caCn) patch.existingCa = sanitizeObjectName(r.caCn);
    }
    const got = [];
    if (r.kind === "ovpn") {
      const fields = [
        ["host", "publicIp", "IP"],
        ["port", "port", "puerto"],
        ["proto", "protocol", "protocolo"],
      ];
      for (const [from, to, label] of fields) {
        if (r[from]) {
          patch[to] = r[from];
          got.push(label);
        }
      }
      if (r.cipher) patch.ovpnCipher = r.cipher;
      if (r.auth) patch.ovpnAuth = r.auth;
      if (r.cipher || r.auth) got.push("cifrado");
    }
    update(patch);
    setMessage({
      tone: r.caPem ? "emerald" : "amber",
      text:
        r.kind === "ovpn"
          ? `Leído ${file.name}: ${[r.caPem ? "CA" : null, ...got].filter(Boolean).join(", ") || "nada útil"}.` +
            (r.caPem ? "" : " No trae la CA: sube también su .crt.")
          : `CA "${r.caCn}" cargada de ${file.name}. Irá dentro de los .ovpn: no hace falta exportarla del router.`,
    });
  };

  const clear = () => {
    update({ existingCaPem: "", existingCaNotAfter: "", ovpnCipher: "", ovpnAuth: "" });
    setMessage(null);
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        // Solo al salir del bloque, no al pasar de un hijo a otro.
        if (!e.currentTarget.contains(e.relatedTarget)) setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        read(e.dataTransfer.files?.[0]);
      }}
      className="space-y-2"
    >
      <TextInput
        type="text"
        value={session.existingCa}
        onChange={(e) => update({ existingCa: sanitizeObjectName(e.target.value) })}
        placeholder="ca-ovpn"
        invalid={invalid}
      />
      {/* Zona de arrastre: solo se suelta, no abre el explorador de archivos. */}
      <div
        className={`rounded-xl border-2 border-dashed px-4 py-4 text-center text-sm transition-colors ${
          dragging
            ? "border-sky-400 bg-sky-500/10 text-sky-700 dark:text-sky-300"
            : "border-slate-300 dark:border-white/15 text-slate-500 dark:text-slate-400"
        }`}
      >
        {dragging ? (
          <strong>Suelta el archivo aquí</strong>
        ) : (
          <>
            <LuFileText aria-hidden="true" className="inline w-4 h-4 mr-1.5 -mt-0.5" />
            Arrastra aquí el <strong>.crt de la CA</strong> (de Files) o un <strong>.ovpn</strong> que ya
            conecta para leer su configuración
          </>
        )}
      </div>

      {session.existingCaPem && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
            <LuCircleCheck className="w-3.5 h-3.5" />
            CA cargada{session.existingCaNotAfter ? ` · caduca ${session.existingCaNotAfter}` : ""}
          </span>
          {(session.ovpnCipher || session.ovpnAuth) && (
            <span className="text-slate-500 dark:text-slate-400">
              Cifrado del .ovpn: {[session.ovpnCipher, session.ovpnAuth].filter(Boolean).join(" / ")}
            </span>
          )}
          <button type="button" onClick={clear} className="font-semibold text-rose-600 dark:text-rose-400 underline">
            Quitar
          </button>
        </div>
      )}
      {message && (
        <p
          className={`text-xs ${
            message.tone === "rose"
              ? "text-rose-600 dark:text-rose-400"
              : message.tone === "amber"
                ? "text-amber-700 dark:text-amber-300"
                : "text-emerald-700 dark:text-emerald-300"
          }`}
        >
          {message.text}
        </p>
      )}
    </div>
  );
};

export default ServerFileInput;
