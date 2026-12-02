// Tests de la lectura de certificados y del aviso de CA distinta. npm test
import { test } from "node:test";
import assert from "node:assert/strict";

import { inspectCertificate, readServerFile } from "../src/utils/certInfo.js";
import { buildUserStatus, classifyFiles } from "../src/utils/certMatcher.js";
import { resolveNames } from "../src/utils/mikrotikGenerator.js";
import { CA_OFICINA, CLIENT_ANA, CA_MATRIZ, CLIENT_DAULE } from "./fixtures/certs.js";

const FAKE_KEY = "-----BEGIN ENCRYPTED PRIVATE KEY-----\nAAAA\n-----END ENCRYPTED PRIVATE KEY-----";

test("lee el CN, el emisor y la caducidad de un certificado", () => {
  const ca = inspectCertificate(CA_OFICINA);
  assert.equal(ca.subjectCN, "ca-oficina");
  assert.equal(ca.selfSigned, true);
  assert.ok(ca.notAfter instanceof Date && ca.notAfter.getFullYear() >= 2036);

  const ana = inspectCertificate(CLIENT_ANA);
  assert.equal(ana.subjectCN, "oficina-ana");
  assert.equal(ana.issuerCN, "ca-oficina");
  assert.equal(ana.selfSigned, false);

  assert.equal(inspectCertificate(CA_MATRIZ).subjectCN, "CA Matriz");
  assert.equal(inspectCertificate("no es un certificado"), null);
  assert.equal(inspectCertificate("-----BEGIN CERTIFICATE-----\n@@@\n-----END CERTIFICATE-----"), null);
});

test("el reparto detecta un .crt que NO firmo la CA del servidor", () => {
  const users = [{ id: "u1", name: "ana", password: "ClaveSegura1" }];
  const assignment = {
    ca: { name: "ca.crt", text: CA_MATRIZ },
    byUser: { u1: { cert: { name: "oficina-ana.crt", text: CLIENT_ANA }, key: { name: "k", text: FAKE_KEY } } },
  };
  const [mal] = buildUserStatus(users, assignment, true);
  assert.equal(mal.ready, false);
  assert.ok(mal.missing.some((m) => m.includes("ca-oficina")), "debe nombrar la CA que lo firmo");

  const [bien] = buildUserStatus(users, { ...assignment, ca: { name: "ca.crt", text: CA_OFICINA } }, true);
  assert.equal(bien.ready, true);
});

test("el .crt de un usuario existente no se confunde con la CA", () => {
  const users = [{ id: "u1", name: "Daule_Ventas", password: "ClaveNueva9" }];
  const names = resolveNames({ routerVersion: "v7", caName: "ca-ovpn" });
  const r = classifyFiles([{ name: "Daule_Admin.crt", text: CLIENT_DAULE }], names, users);
  assert.equal(r.ca, null);
  assert.ok(r.warnings.some((w) => w.includes("Daule_Admin.crt")));
});

test("subir el .crt de la CA lee su nombre, su caducidad y el PEM", () => {
  const r = readServerFile(CA_OFICINA);
  assert.equal(r.ok, true);
  assert.equal(r.kind, "ca");
  assert.equal(r.caCn, "ca-oficina");
  assert.match(r.caNotAfter, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(r.caPem.includes("BEGIN CERTIFICATE"));
});

test("subir el .crt de un usuario avisa y dice cual es su CA", () => {
  const r = readServerFile(CLIENT_ANA);
  assert.equal(r.ok, false);
  assert.equal(r.issuerCN, "ca-oficina");
  assert.ok(r.error.includes("ca-oficina"));
  assert.equal(readServerFile(FAKE_KEY).ok, false);
});

test("subir un .ovpn lee servidor y CA, pero nunca la llave ni la contrasena", () => {
  const ovpn = [
    "client",
    "dev tun",
    "proto tcp-client",
    "remote 177.234.251.34 23418",
    "cipher AES-256-CBC",
    "auth SHA256",
    "<auth-user-pass>\nana\nSecretoDeAna9\n</auth-user-pass>",
    `<ca>\n${CA_OFICINA}\n</ca>`,
    `<cert>\n${CLIENT_ANA}\n</cert>`,
    `<key>\n${FAKE_KEY}\n</key>`,
  ].join("\r\n");
  const r = readServerFile(ovpn);
  assert.equal(r.ok, true);
  assert.equal(r.kind, "ovpn");
  assert.equal(r.host, "177.234.251.34");
  assert.equal(r.port, "23418");
  assert.equal(r.proto, "tcp");
  assert.equal(r.cipher, "AES-256-CBC");
  assert.equal(r.auth, "SHA256");
  assert.equal(r.caCn, "ca-oficina");
  const dump = JSON.stringify(r);
  assert.ok(!dump.includes("PRIVATE KEY"));
  assert.ok(!dump.includes("SecretoDeAna9"));
  // El <ca> es el de la CA, no el <cert> del usuario.
  assert.ok(!dump.includes("oficina-ana"));
});
