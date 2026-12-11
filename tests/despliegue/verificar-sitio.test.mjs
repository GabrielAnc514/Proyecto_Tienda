/* Verificación del sitio ANTES de publicarlo (punto 1: pipeline de integración continua).
   Revisa que la página esté completa y segura para subirla a la nube.
   Se ejecuta con "npm test" (node --test, sin dependencias). Las pruebas unitarias y de
   integración con Jest (punto 3) se suman a este mismo comando. */
import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync, existsSync, readdirSync } from "node:fs"
import { execFileSync } from "node:child_process"
import { join, dirname } from "node:path"
import { fileURLToPath } from "node:url"

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..", "..")
const leer = (ruta) => readFileSync(join(raiz, ruta), "utf8")
const existe = (ruta) => existsSync(join(raiz, ruta))
const archivosJs = () => ["js/main.js", ...readdirSync(join(raiz, "js/pages")).map(f => "js/pages/" + f)]

test("index.html carga los estilos y el JavaScript principal", () => {
    const html = leer("index.html")
    const locales = [...html.matchAll(/(?:href|src)="((?:css|js)\/[^"?]+)/g)].map(m => m[1])
    assert.ok(locales.includes("js/main.js"), "index.html debe cargar js/main.js")
    for (const ruta of locales) assert.ok(existe(ruta), `index.html enlaza ${ruta} y no existe`)
})

test("cada opción del menú apunta a una página y un script que existen", () => {
    const main = leer("js/main.js")
    const rutas = [...main.matchAll(/(?:pagina|codigo):\s*"([^"]+)"/g)].map(m => m[1])
    assert.ok(rutas.length >= 20, "no se encontraron las opciones del menú en main.js")
    const faltan = rutas.filter(r => !existe(r))
    assert.deepEqual(faltan, [], "faltan archivos del menú")
})

test("todo el JavaScript tiene sintaxis válida", () => {
    for (const archivo of archivosJs()) {
        try { execFileSync(process.execPath, ["--check", join(raiz, archivo)], { stdio: "pipe" }) }
        catch (error) { assert.fail(`${archivo}: ${error.stderr}`) }
    }
})

test("no se publica ninguna clave secreta de Supabase", () => {
    for (const archivo of [...archivosJs(), "index.html"]) {
        const texto = leer(archivo)
        assert.doesNotMatch(texto, /sb_secret_[A-Za-z0-9_-]+/, `${archivo} contiene una clave secreta`)
        assert.doesNotMatch(texto, /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/, `${archivo} contiene un token JWT`)
    }
})

test("la página usa la clave pública (publishable) de Supabase", () => {
    assert.match(leer("js/main.js"), /SUPABASE_CLAVE = "sb_publishable_/)
})

test("el código publicado no depende de localhost", () => {
    for (const archivo of [...archivosJs(), "index.html"]) {
        assert.doesNotMatch(leer(archivo), /https?:\/\/(localhost|127\.0\.0\.1)/, `${archivo} apunta a localhost`)
    }
})

test("están los scripts de migración de la base de datos", () => {
    for (const n of ["01_esquema", "02_datos", "05_rol_asesor", "06_monitoreo"]) {
        assert.ok(existe(`supabase/${n}.sql`), `falta supabase/${n}.sql`)
    }
})
