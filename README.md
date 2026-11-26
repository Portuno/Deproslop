# Mesa

PWA de teléfono para Lautaro. Dos pestañas: **Deprocast** (cómo va el repo) y **Slop Stop** (votás slop o no, una tarjeta por vez). Se instala desde el navegador. No usa Play Store, FCM ni login de Google.

Pensada para un Huawei nova 13 Pro (~6,7") con Huawei Browser, Firefox o un Chromium. Los datos ya cargados quedan en el teléfono (IndexedDB + service worker) y se pueden mirar sin red.

## Instalar en Android sin servicios de Google

Hace falta una URL **https**. En `http://` la instalación solo funciona en localhost.

1. Abrí la URL en **Huawei Browser** (es Chromium y no pide Google Play).
2. Menú (tres puntos o las tres rayas) → **Agregar a pantalla de inicio** / **Añadir a** → **Pantalla de inicio**.
3. Dejá el nombre **Mesa** y confirmá.
4. Abrila desde el ícono nuevo. Si todavía ves la barra de direcciones, no quedó instalada: repetí el paso desde el menú de la página, no desde Favoritos.

Firefox también puede ofrecer “Instalar”. El destino **Compartir → Mesa** (Web Share Target) es fiable en Huawei Browser y en Chromium. En Firefox a veces no aparece: para mandar posts de X, LinkedIn o Instagram, instalá con Huawei Browser.

No hay que aceptar notificaciones ni crear una cuenta.

## Deprocast

Muestra [LautaroVarona/Deprocast](https://github.com/LautaroVarona/Deprocast): módulos (el catálogo de `src/lib/deprocast/modules.ts`), carpetas de primer nivel, la línea de commits de `main`, qué falta (rumbo, módulos ausentes, issues y PR) y los cambios abiertos.

El repo es **privado**. `api.github.com` sin token responde 404. Mesa entonces usa, en este orden:

1. La API en vivo, si pegaste un token en Ajustes.
2. La última respuesta que ya guardó en IndexedDB.
3. `public/deprocast-snapshot.json`, cortado el **26 nov 2026** (módulos, 11 commits de `main`, 2 PR abiertos, huecos de `rumbo.md`). No trae mails ni secretos.

El token es fine-grained, solo lectura, solo ese repo: **Contents**, **Issues**, **Pull requests** y **Metadata**. Se guarda en IndexedDB y Mesa lo manda únicamente a `api.github.com` (`Authorization: Bearer`). No va en el build ni en el proxy.

## Slop Stop

Una tarjeta. Izquierda o el botón **Slop** = slop. Derecha o **No** = no. **↺** deshace el último voto. Los votos (id, fuente, url, texto, voto, fecha) sobreviven a recargar.

**Cifras** cuenta por fuente y el % de slop. **JSON** y **CSV** bajan el archivo (el CSV lleva BOM para que Excel no rompa tildes).

### Fuentes

| Fuente | Cómo entra |
| --- | --- |
| Reddit | JSON/RSS público de los subreddits que configures. Default: `LocalLLaMA`, `programming`, `MachineLearning`. |
| YouTube | RSS `feeds/videos.xml?channel_id=UC…`. Opcional: YouTube Data API con una key pegada en Ajustes (esa llamada va directo a `googleapis.com`, que sí deja CORS). |
| PaperTok | [papertok.app](https://papertok.app) es un feed de papers sobre arXiv, OpenAlex, PubMed y otros. No publica un feed para terceros. Mesa usa la API pública de arXiv (`export.arxiv.org/api/query`) con las categorías que elijas (`cs.AI`, `cs.CL`, `cs.LG` por defecto) y etiqueta la tarjeta como PaperTok. |
| X, LinkedIn, Instagram | No hay feed público gratis y no se scrapea nada detrás de login. Dos caminos: **Compartir** el post hacia Mesa (con la PWA instalada) o pegar enlace/texto en Cola. El adapter está separado para enchufar después una API oficial con token. |

Los adapters viven en `src/feeds.ts` y el parser en `shared/parse-feed.mjs`.

### CORS

`api.github.com` acepta CORS. Reddit, el RSS de YouTube y arXiv **no**: el navegador no puede leerlos directo. Mesa pide `GET /api/feed?url=…` al mismo origen. Ese proxy solo deja pasar esas tres familias de URL (allowlist en `shared/feed-allowlist.mjs`). No reenvía cookies ni sigue redirecciones.

- `npm run dev` y `npm run preview` ya traen el proxy.
- En Vercel, `api/feed.js` hace lo mismo.
- En un host solo estático (GitHub Pages, un bucket) **no hay proxy**. El mazo cae a `public/feed-seed.json` (YouTube y arXiv del build) y a lo que hayas pegado o ya votado. Para feeds en vivo el arreglo mínimo es desplegar este mismo repo en Vercel, sin base de datos.

Desde el entorno donde se armó la semilla, Reddit respondió **403 HTML** (bloqueo de IP de datacenter, no un captcha ni un login). YouTube y arXiv respondieron 200. Si el proxy corre en una red que Reddit acepta, los subreddits andan sin token.

## Desarrollo

Node 22+.

```bash
npm ci
npm run dev
```

Abre `http://127.0.0.1:43127`. Para probar la instalación de verdad (manifest, service worker, íconos):

```bash
npm test
npm run seed   # refresca public/feed-seed.json
npm run build
npm run preview
```

`npm test` cubre la allowlist, el parser, el CSV y el snapshot.

## Publicar

El build de `dist/` es estático, más la función `api/feed.js` si el host la ejecuta.

En Vercel: importá el repo, framework Vite, sin variables de entorno. La reescritura de `vercel.json` manda el resto de las rutas a `index.html` para que `/compartir` (el share target) abra la app.

Sin Vercel, cualquier estático sirve la semilla y Deprocast offline. Los feeds en vivo piden el proxy.
