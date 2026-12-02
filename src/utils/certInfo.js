// ============================================================================
//  certInfo.js — lectura minima de certificados X.509 (sin dependencias).
//
//  Lee el CN del sujeto y del emisor y la caducidad de un .crt con un lector
//  ASN.1 minimo. Sirve para avisar, al armar los .ovpn, si el .crt de un
//  usuario lo firmo OTRA CA (no conectaria: peer certificate verification
//  failure) y para no confundir el .crt de un usuario con el de la CA.
// ============================================================================

const PEM_CERT_RE = /-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/;

/** Primer bloque PEM de certificado del texto, o null. */
export function extractCertPem(text) {
  const m = String(text ?? "").match(PEM_CERT_RE);
  return m ? m[0].replace(/\r\n/g, "\n") : null;
}

function pemToDer(pem) {
  const b64 = pem
    .replace(/-----(BEGIN|END) CERTIFICATE-----/g, "")
    .replace(/\s+/g, "");
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Lee una cabecera TLV de DER. */
function readTlv(bytes, offset) {
  const tag = bytes[offset];
  let len = bytes[offset + 1];
  let start = offset + 2;
  if (len & 0x80) {
    const n = len & 0x7f;
    if (n === 0 || n > 4) throw new Error("longitud DER no soportada");
    len = 0;
    for (let i = 0; i < n; i++) len = len * 256 + bytes[start + i];
    start += n;
  }
  const end = start + len;
  if (end > bytes.length) throw new Error("DER truncado");
  return { tag, start, end };
}

/** Hijos directos de un TLV construido (SEQUENCE, SET, [n]). */
function children(bytes, tlv) {
  const list = [];
  let off = tlv.start;
  while (off < tlv.end) {
    const child = readTlv(bytes, off);
    list.push(child);
    off = child.end;
  }
  return list;
}

const OID_CN = [0x55, 0x04, 0x03]; // 2.5.4.3 commonName

/** Common Name de un Name X.501 (SEQUENCE OF SET OF {OID, valor}). */
function commonName(bytes, nameTlv) {
  for (const rdn of children(bytes, nameTlv)) {
    for (const atv of children(bytes, rdn)) {
      const [oid, value] = children(bytes, atv);
      if (!oid || !value || oid.tag !== 0x06) continue;
      const o = bytes.subarray(oid.start, oid.end);
      if (o.length === 3 && OID_CN.every((b, i) => o[i] === b)) {
        return new TextDecoder().decode(bytes.subarray(value.start, value.end));
      }
    }
  }
  return null;
}

/** UTCTime / GeneralizedTime -> Date. */
function readTime(bytes, tlv) {
  const s = new TextDecoder().decode(bytes.subarray(tlv.start, tlv.end));
  const m =
    tlv.tag === 0x17
      ? s.match(/^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?Z$/)
      : s.match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?Z$/);
  if (!m) return null;
  let year = Number(m[1]);
  if (tlv.tag === 0x17) year += year < 50 ? 2000 : 1900;
  return new Date(
    Date.UTC(year, Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6] || 0))
  );
}

/**
 * Datos basicos de un certificado PEM.
 * @returns {{subjectCN:string|null, issuerCN:string|null, notAfter:Date|null, selfSigned:boolean}|null}
 *          null si no se puede leer.
 */
export function inspectCertificate(pem) {
  try {
    const block = extractCertPem(pem);
    if (!block) return null;
    const bytes = pemToDer(block);
    const cert = readTlv(bytes, 0);
    const [tbs] = children(bytes, cert);
    const fields = children(bytes, tbs);
    // [0] version es opcional: si esta, todo se desplaza una posicion.
    const i = fields[0].tag === 0xa0 ? 1 : 0;
    const issuer = fields[i + 2];
    const validity = fields[i + 3];
    const subject = fields[i + 4];
    const [, notAfter] = children(bytes, validity);
    const subjectCN = commonName(bytes, subject);
    const issuerCN = commonName(bytes, issuer);
    const sameName =
      bytes.subarray(subject.start, subject.end).join() ===
      bytes.subarray(issuer.start, issuer.end).join();
    return {
      subjectCN,
      issuerCN,
      notAfter: notAfter ? readTime(bytes, notAfter) : null,
      selfSigned: sameName,
    };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
//  Archivo del servidor existente: el .crt de la CA o un .ovpn que ya conecta
// ---------------------------------------------------------------------------

const isoDay = (d) =>
  d instanceof Date && !Number.isNaN(d.getTime()) ? d.toISOString().slice(0, 10) : null;

/**
 * Lee lo que se suelta en el campo de la CA de "Anadir clientes":
 *
 *  - el .crt de la CA        -> su nombre (CN), su caducidad y el PEM publico
 *                               (va en el <ca> de los .ovpn: no hay que volver
 *                               a exportarlo del router)
 *  - un .ovpn que ya conecta -> ademas IP/dominio, puerto, protocolo, cifrado
 *  - el .crt de un usuario   -> se avisa: lo firmo la CA "X", sube esa
 *
 * PRIVACIDAD: de un .ovpn NUNCA se devuelven la llave privada ni el usuario o
 * la contrasena: solo la CA publica y los ajustes de conexion.
 *
 * @returns {{ok:boolean, error?:string, kind?:"ca"|"ovpn", caPem?:string|null,
 *   caCn?:string|null, caNotAfter?:string|null, host?:string, port?:string,
 *   proto?:"udp"|"tcp", cipher?:string, auth?:string}}
 */
export function readServerFile(text) {
  const raw = String(text ?? "");
  const isOvpn = /^\s*(remote|client|dev\s+tun|<ca>)/im.test(raw);
  const caPem = extractCertPem(isOvpn ? (raw.match(/<ca>([\s\S]*?)<\/ca>/i)?.[1] ?? "") : raw);
  const info = caPem ? inspectCertificate(caPem) : null;

  if (!isOvpn) {
    if (!caPem) {
      if (/PRIVATE KEY-----/.test(raw))
        return { ok: false, error: "Es una llave privada (.key). Sube el .crt de la CA o un .ovpn." };
      return { ok: false, error: "No es un certificado ni un .ovpn." };
    }
    if (!info) return { ok: false, error: "No se pudo leer el certificado." };
    if (!info.selfSigned)
      return {
        ok: false,
        error: `Es el certificado de un usuario (${info.subjectCN ?? "?"}), no de la CA. Lo firmó la CA "${info.issuerCN ?? "?"}": sube ese .crt.`,
        issuerCN: info.issuerCN ?? null,
      };
    return { ok: true, kind: "ca", caPem, caCn: info.subjectCN ?? null, caNotAfter: isoDay(info.notAfter) };
  }

  // .ovpn: una directiva por linea; se ignoran comentarios y bloques inline.
  const lines = raw
    .replace(/<(cert|key|tls-auth|tls-crypt|auth-user-pass)>[\s\S]*?<\/\1>/gi, "")
    .replace(/<ca>[\s\S]*?<\/ca>/gi, "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !/^[#;]/.test(l));
  const directive = (name) => {
    const l = lines.find((x) => x.toLowerCase().startsWith(`${name} `));
    return l ? l.split(/\s+/).slice(1) : null;
  };

  const out = { ok: true, kind: "ovpn", caPem: info ? caPem : null };
  if (info) {
    out.caCn = info.subjectCN ?? null;
    out.caNotAfter = isoDay(info.notAfter);
  }
  const remote = directive("remote");
  if (remote?.[0] && /^[A-Za-z0-9.-]{1,253}$/.test(remote[0])) out.host = remote[0];
  const port = remote?.[1] ?? directive("port")?.[0];
  if (/^\d{1,5}$/.test(port ?? "") && Number(port) >= 1 && Number(port) <= 65535) out.port = String(Number(port));
  const proto = (remote?.[2] ?? directive("proto")?.[0] ?? "").toLowerCase();
  if (proto.startsWith("tcp")) out.proto = "tcp";
  else if (proto.startsWith("udp")) out.proto = "udp";
  const cipher = directive("cipher")?.[0];
  if (/^[A-Za-z0-9-]{1,32}$/.test(cipher ?? "")) out.cipher = cipher.toUpperCase();
  const auth = directive("auth")?.[0];
  if (/^[A-Za-z0-9-]{1,16}$/.test(auth ?? "")) out.auth = auth.toUpperCase();
  return out;
}
