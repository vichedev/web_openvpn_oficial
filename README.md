# Web OpenVPN — Generador de VPN para MikroTik

Aplicación web que monta **un servidor OpenVPN en un router MikroTik** y le da de
alta **todos los usuarios que necesites**. Genera los scripts de RouterOS y los
archivos `.ovpn` de cada cliente en unos clics.

**Todo ocurre en el navegador**: no hay backend, y ni los certificados que subes
ni las contraseñas salen de tu equipo.

## Modelo: un servidor, N usuarios

El MikroTik levanta **un único servidor OpenVPN** (una CA, un certificado de
servidor, un pool, un perfil PPP y un puerto). Cada usuario es solo:

```
certificado de cliente firmado por esa MISMA CA   +   /ppp secret
```

Todos se conectan al mismo servidor y al mismo puerto. Añadir o revocar un
usuario no toca la infraestructura ni afecta a los que ya están conectados.

> Compartir la CA es lo que evita el clásico `peer certificate verification
> failure`: el servidor solo puede presentar un certificado, así que todos los
> clientes deben estar firmados por la misma autoridad.

## Qué genera

| Sección | Artefacto |
|---------|-----------|
| **1. Servidor** (`/asistente/servidor`) | Datos del MikroTik: IP, puerto, protocolo, red VPN, salida a Internet, caducidad. |
| **2. Usuarios** (`/asistente/usuarios`) | Alta, edición y contraseñas de cada persona. |
| **3. Scripts** (`/asistente/scripts`) | `.rsc` con el servidor completo (certificados, pool, perfil PPP, servidor OVPN, firewall, NAT) **+ los usuarios**. Es idempotente: reejecutarlo no recrea la CA. |
| | `.rsc` de **solo añadir usuarios**: reutiliza la CA y el perfil existentes, sin tocar el servidor. |
| | `.rsc` de **revocación**: borra credenciales, corta la sesión activa y elimina el certificado de un usuario. |
| | `.rsc` de **diagnóstico**: revisa la VPN y escribe un informe (no modifica nada). |
| | `.rsc` para usar **otro MikroTik como cliente** (site-to-site). |
| **4. Perfiles** (`/asistente/perfiles`) | Los `.ovpn` de **todos** los usuarios de una vez: se sueltan los certificados juntos, se reparten solos y se descargan en un ZIP. |
| **Manual** (`/manual`) | Manual de usuario completo dentro de la web. |
| **Añadir clientes** (`/agregar-clientes/…`) | Sección aparte para un servidor que **ya existe**, en 4 pasos con el mismo diseño que el asistente (Servidor → Usuarios → Script → Perfiles): usuarios nuevos firmados con su CA, con el perfil de los existentes. Ver [Servidor existente](#servidor-existente). |

Las rutas antiguas `/certificados` y `/configuracion` redirigen a los pasos 1 y 4.

## Servidor existente

Para un router que **ya tiene** su servidor OpenVPN, la sección **Añadir
clientes** (`/agregar-clientes`, [AddClients.jsx](src/components/clientes/AddClients.jsx))
no recrea nada. Usa el mismo diseño por pasos que el asistente
([StepLayout.jsx](src/components/ui/StepLayout.jsx)), con sus rutas
`/agregar-clientes/servidor`, `usuarios`, `script` y `perfiles`, pero va fuera
del asistente y tiene **su propia sesión**
(`SessionProvider` con `storageKey="ovpn-existing"` y `mode="existing"`), así
que no se mezcla con una VPN que se esté creando en el asistente.

- **CA:** se escribe su nombre o se sube su `.crt` / un `.ovpn` que ya conecta
  ([ServerFileInput.jsx](src/components/clientes/ServerFileInput.jsx),
  `readServerFile` en [certInfo.js](src/utils/certInfo.js), con un lector ASN.1
  mínimo). Del `.crt` salen nombre, caducidad y el PEM público, que va en los
  `.ovpn`; del `.ovpn`, además IP, puerto, protocolo y cifrado. Llaves y
  contraseñas se descartan.
- **Red, IP del router y perfil** se escriben a mano. La página trae una guía
  (`WhereToFind`) de dónde está cada dato en Winbox y su comando de terminal.
- **Usuarios:** con el **perfil de los existentes** y su IP fija
  (`remote-address`) o, vacía, una del pool del perfil. Las IP fijas se validan
  (`clientIpError`: dentro de la red, sin ser la del router y sin repetirse);
  sin perfil se proponen con `suggestClientIp`.
- El script (`generateAddUsersScript` con `localAddress`) se detiene si la CA no
  existe o **no tiene llave privada**, **no toca la CA** (`exportCa`
  `"never"` / `"if-missing"`: nunca la borra ni la reexporta), y **omite** a un
  usuario cuyo nombre o IP ya estén en uso. Los certificados se llaman como el
  usuario, sin prefijo. No toca servidor, pool, firewall ni NAT.

## Versiones de RouterOS

Tres ramas explícitas, porque la sintaxis del servidor OVPN cambia:

| Rama | Versiones | Servidor OVPN |
|------|-----------|---------------|
| `v6` | RouterOS 6.x | Único, `set enabled=yes`. Solo TCP, cifrados sin sufijo. |
| `v7-legacy` | RouterOS 7.0 – 7.16 | Único, `set enabled=yes` con `protocol=`. UDP/TCP. |
| `v7` | RouterOS 7.17+ | Multi-instancia, `add name=… disabled=no`. Varias VPN por router. |

El modelo multi-instancia llegó en **7.17**, no en 7.15: elegir la rama
equivocada da error de sintaxis al importar.

## Seguridad

- **Escapado de RouterOS**: todo valor que entra en un `.rsc` pasa por
  `escapeRos()` ([src/utils/rosSafe.js](src/utils/rosSafe.js)). Una comilla en
  una contraseña no puede cerrar la cadena y convertirse en un comando.
- **Nombres saneados**: los identificadores se limitan a `[A-Za-z0-9._-]`.
- **Contraseñas**: generador con `crypto.getRandomValues`, medidor de robustez y
  opción de no persistirlas en `sessionStorage`.
- **`.ovpn` sin credenciales**: opción para no embeber usuario y contraseña, útil
  si el archivo se envía por correo o mensajería.
- **Validación de certificados**: se comprueba que cada archivo subido es del
  tipo que dice ser antes de generar nada.
- **Firewall completo**: el script abre el puerto (`chain=input`) **y** permite
  el tránsito (`chain=forward`), que es lo que suele faltar cuando la VPN
  conecta pero no navega.
- **NAT con `src-nat` a la IP pública** (modo por defecto): la regla traduce a la
  IP pública indicada, que es la única con retorno cuando el router la tiene en
  loopback y sale por CGNAT (`masquerade` traduciría a la IP del enganche y la
  VPN conectaría sin Internet). Va en la posición 0 de `srcnat`, pero filtra por
  `src-address=<red VPN>`, así que solo afecta al tráfico de la VPN. Con un
  dominio DDNS no hay IP para `to-addresses` y se usa `masquerade`. También se
  puede elegir `masquerade` o no crear regla.
- **Interfaz de salida**: RouterOS 7.24+ exige `out-interface-list` u
  `out-interface` en la regla de NAT. Se elige en la web (por defecto la lista
  `WAN`) y el script comprueba que exista antes de crear nada.

## Desarrollo

Proyecto **React 19 + Vite 7 + Tailwind CSS 4**. Animaciones con **GSAP** en la
portada (solo el núcleo: sin ScrollTrigger ni MotionPath, bucles pausados fuera
de pantalla y sin animación con «reducir movimiento») y **framer-motion** en el
resto. Iconos de **react-icons**: Lucide (`react-icons/lu`) para la interfaz y
`fa6` para los logos de las plataformas; la interfaz no usa emojis.

```bash
npm install      # instalar dependencias
npm run dev      # servidor de desarrollo
npm test         # tests del generador (node:test, sin dependencias)
npm run lint     # análisis estático
npm run build    # build de producción
npm run check    # lint + tests + build
```

## Estructura

```
src/
├── components/
│   ├── clientes/               # añadir clientes a un servidor existente
│   │   ├── AddClients.jsx      # la página completa (/agregar-clientes)
│   │   └── ServerFileInput.jsx # CA: nombre, o arrastrar su .crt / un .ovpn
│   ├── wizard/                 # asistente de 4 pasos (servidor nuevo)
│   │   ├── StepServer.jsx      # paso 1: datos del servidor
│   │   ├── WanPicker.jsx       # selector de la salida a Internet (NAT)
│   │   ├── StepUsers.jsx       # paso 2: usuarios
│   │   ├── StepScripts.jsx     # paso 3: .rsc (servidor, añadir, diagnóstico, revocar)
│   │   ├── StepProfiles.jsx    # paso 4: perfiles .ovpn
│   │   └── WizardLayout.jsx    # barra lateral, resumen y navegación
│   ├── Hero.jsx                # portada: titular, llamadas a la acción y dos caminos
│   ├── hero/
│   │   └── NetworkScene.jsx    # escena animada (GSAP): router, túneles, terminal
│   ├── Features.jsx            # características por grupos
│   ├── Downloads.jsx           # OpenVPN Connect: sistema detectado y pasos
│   ├── Footer.jsx              # pie: llamada a la acción, enlaces y contacto por correo
│   ├── UserManager.jsx         # alta, edición y revocación de usuarios
│   ├── ClientForm.jsx          # .ovpn de todos los usuarios (por lotes)
│   ├── SiteToSiteForm.jsx      # otro MikroTik como cliente (dentro del paso 3)
│   ├── Manual.jsx              # manual: índice fijo, buscador y solución de problemas
│   └── ui/
│       ├── FormBits.jsx        # campos, toggles, visor de scripts
│       └── StepLayout.jsx      # diseño por pasos (asistente y añadir clientes)
├── context/
│   └── SessionContext.jsx      # servidor + lista de usuarios (sessionStorage)
├── hooks/
│   └── useVpnConfig.js         # validación y scripts derivados de la sesión
└── utils/
    ├── mikrotikGenerator.js    # generadores de .rsc y .ovpn
    ├── rosSafe.js              # escapado y validación (IP, CIDR, nombres)
    ├── password.js             # generación y evaluación de contraseñas
    ├── certMatcher.js          # reparte los certificados subidos entre los usuarios
    ├── certInfo.js             # lee un .crt (CN, emisor, caducidad) o un .ovpn
    ├── handoff.js              # credenciales.csv y LEEME.txt del paquete
    ├── contact.js              # correo de contacto (menú y pie)
    └── zip.js                  # empaquetado ZIP sin dependencias
tests/
├── generator.test.js           # generador de scripts y .ovpn
├── batch.test.js               # reparto de certificados y ZIP
├── certs.test.js               # lectura de certificados y aviso de CA distinta
├── fixtures/certs.js           # certificados públicos de prueba
└── password.test.js            # generación y validación de contraseñas
```

## Despliegue

Incluye `Dockerfile` multi-etapa, `docker-compose.yml` y configuración de nginx
(usuario sin privilegios, gzip, cabeceras de seguridad y caché de assets).

```bash
docker compose up -d --build   # publica en http://localhost:8584
```

Dentro del contenedor nginx escucha en el **8080** (un usuario sin privilegios no
puede abrir el 80); el compose lo publica en el 8584.
