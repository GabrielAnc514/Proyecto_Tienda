# Punto 2 · Auditoría de rendimiento con Lighthouse

Auditoría de las páginas **Inicio** y **Tienda** en móvil y escritorio, plan de
optimización, ejecución y medición posterior.

---

## 1. Metodología

| | |
|---|---|
| Herramienta | Lighthouse 13.8.0 (CLI) |
| Navegador | Google Chrome for Testing 158.0.8127.107, headless |
| Perfil móvil | Preset por defecto: Moto G Power, 4G lento simulado, 4x de CPU |
| Perfil escritorio | `--preset=desktop` |
| Corridas | 3 por combinación; se reporta la **mediana** y se adjunta el reporte de esa corrida |
| Origen | Servidor local del proyecto (`npm start`, http://localhost:5500) |

### Por qué se midió en local y no contra CloudFront

El enunciado pide que el "después" use **las mismas condiciones** que el "antes".
El sitio desplegado todavía corre la versión anterior, así que medir el antes en
CloudFront y el después en local compararía dos entornos distintos y la
diferencia no sería atribuible a las mejoras. Midiendo las dos tomas en el mismo
servidor local, con el mismo navegador y el mismo throttling simulado, la
variación sí es atribuible a los cambios.

Una vez desplegada la rama, conviene repetir las cuatro corridas contra
CloudFront para tener además la cifra de producción.

### La Tienda no tenía URL propia

`irAPagina()` solo cambiaba el contenido en memoria: la URL se quedaba siempre
en `/`. Lighthouse audita URLs, así que la Tienda no era auditable como página.
Se agregaron enlaces profundos (`/#tienda`) en un **commit habilitador previo**,
que no cuenta como una de las optimizaciones. Las dos tomas, antes y después,
se hicieron con ese routing ya puesto.

### Limitaciones

- 24 de las 101 fotos de producto se alojan en 17 CDNs de retailers externos
  (Wong, Plaza Vea, Falabella y otros) que el entorno de medición no alcanza.
  El peso de Tienda queda levemente subestimado, **igual en el antes y en el
  después**, así que la comparación se mantiene válida.
- Lighthouse usa throttling simulado, no una red real.

---

## 2. Línea base y resultados


### Performance

| Escenario | Antes | Después (3 mejoras) | Después (4 mejoras) | Variación |
|---|---:|---:|---:|---:|
| Inicio · móvil | 76 | 90 | 90 | +18% |
| Inicio · escritorio | 94 | 100 | 99 | +5% |
| Tienda · móvil | 78 | 92 | 90 | +15% |
| Tienda · escritorio | 75 | 98 | 98 | +31% |

### LCP (s)

| Escenario | Antes | Después (3 mejoras) | Después (4 mejoras) | Variación |
|---|---:|---:|---:|---:|
| Inicio · móvil | 5.18 | 3.22 | 3.14 | -39% |
| Inicio · escritorio | 1.03 | 0.73 | 0.75 | -27% |
| Tienda · móvil | 4.06 | 3.16 | 3.16 | -22% |
| Tienda · escritorio | 0.97 | 1.02 | 1.03 | +6% |

### CLS

| Escenario | Antes | Después (3 mejoras) | Después (4 mejoras) | Variación |
|---|---:|---:|---:|---:|
| Inicio · móvil | 0.018 | 0.000 | 0.000 | -97% |
| Inicio · escritorio | 0.129 | 0.001 | 0.001 | -99% |
| Tienda · móvil | 0.142 | 0.000 | 0.000 | -100% |
| Tienda · escritorio | 0.833 | 0.002 | 0.002 | -100% |

### Peso total (KB)

| Escenario | Antes | Después (3 mejoras) | Después (4 mejoras) | Variación |
|---|---:|---:|---:|---:|
| Inicio · móvil | 3,423 | 2,951 | 973 | -72% |
| Inicio · escritorio | 3,424 | 3,055 | 1,167 | -66% |
| Tienda · móvil | 803 | 616 | 616 | -23% |
| Tienda · escritorio | 926 | 738 | 738 | -20% |

### Cómo leer la columna "Después (3 mejoras)"

Son las tres acciones que pedía el enunciado. La cuarta columna agrega la
optimización de las fotos de categoría, que es donde estaba el grueso del peso.
Cada mejora está en su propio commit, así que la cuarta se puede descartar sin
tocar las otras tres.

---

## 3. El enunciado partía de un dato equivocado

El enunciado decía que el banner era el **55% de los bytes de Inicio**. Medido,
era el **10%**. El desglose real de los 3,423 KB de la línea base:

| Recurso | Peso | % |
|---|---:|---:|
| 8 fotos de categoría (`servicios.campus.pe`) | 2,158 KB | 63% |
| Miniaturas de producto | ~400 KB | 12% |
| Banner `banner-inicio.webp` | 355 KB | 10% |
| Font Awesome (CSS + fuentes) | 224 KB | 6% |
| Bootstrap + Supabase + Poppins | ~180 KB | 5% |

Por eso el plan ataca primero los íconos y el banner, que es lo que pedía el
enunciado, y agrega una cuarta acción sobre las fotos de categoría, que era el
problema real.

El enunciado también atribuía el CLS a imágenes sin `width` y `height`. Las
fotos ya tenían `aspect-ratio` en el CSS (1/1 en producto, 4/3 en categoría);
el salto venía de otro lado, explicado en la Mejora 3.

---

## 4. Plan de optimización ejecutado

### Mejora 1 · Cargar solo el Font Awesome que el sitio usa
**Commit:** `Mejora 1: cargar solo el Font Awesome que el sitio usa`

**Causa.** `css/style.css` empezaba con `@import url(".../all.min.css")`. El
`@import` encadena descargas en serie: el navegador baja `style.css`, recién al
leer la primera línea descubre que necesita otros 88 KB de CSS, y ese CSS pide
las fuentes. Tres viajes, todos bloqueando el pintado. Además `all.min.css`
declara las tres familias, así que se bajaba `fa-brands-400.woff2` (113 KB) sin
usar ni un ícono de marcas, y definía 1,375 íconos para los 76 que el sitio usa.

**Acción.** Los íconos pasan a `<link>` en `index.html`, en paralelo con
`style.css` y con `preload` de la fuente solid. Se generó
`css/fa/fa-subset.css` con las clases base y utilitarias más las 76 reglas
vivas, y las fuentes se recortaron con `pyftsubset`. El paquete de 47 MB dejó
de subirse a S3.

**Efecto esperado.** Menos bytes y menos cascada bloqueante: mejor FCP y LCP.

| | Antes | Después |
|---|---:|---:|
| CSS de íconos | 88 KB | 25 KB |
| Fuente solid | 117 KB | 7.4 KB |
| Fuente regular | 19 KB | 2.6 KB |
| **Total** | **224 KB** | **35 KB** |

Los 76 nombres salieron de un extractor que también expande los íconos armados
en tiempo de ejecución, como `fa-arrow-${sube ? "up" : "down"}`. Se verificó que
los 76 tengan regla en el CSS y glifo en el `cmap` de la fuente.

### Mejora 2 · Comprimir y redimensionar el banner
**Commit:** `Mejora 2: comprimir y redimensionar el banner, y servirlo por tamaños`

**Causa.** `banner-inicio.webp` medía 1983x793 y pesaba 355 KB, y se usaba dos
veces en la misma página. El contenedor del hero no pasa de 1140 px y el banner
mayorista ocupa media columna: se enviaban entre 1.7 y 5 veces los píxeles
mostrados. Encima el hero es el elemento LCP y no declaraba prioridad.

**Acción.** Cuatro variantes (640, 960, 1280 y 1920 px) en WebP calidad 74, con
`srcset` y `sizes`. El hero lleva `fetchpriority="high"` y **no** lleva
`loading="lazy"`, porque diferir el elemento LCP lo empeora. El banner mayorista,
al final de la página, sí queda diferido. `width` y `height` en ambos.

**Efecto esperado.** Menos bytes en la imagen más pesada que controlamos y un
LCP que arranca antes: 355 KB a 103 KB en escritorio y a 69 KB en móvil.

### Mejora 3 · Reservar el espacio del contenido asíncrono
**Commit:** `Mejora 3: reservar el espacio del contenido que llega por fetch (CLS)`

**Causa.** El CLS de Tienda en escritorio era **0.833**, cuando el umbral de
"bueno" es 0.1. No eran las imágenes: ya tenían `aspect-ratio`. El salto venía
de los contenedores vacíos. `<main>` nace vacío y se llena cuando llega el HTML
de la sección; dentro, `#cuadricula-productos`, `#categorias-inicio` y
`#destacados-inicio` nacen vacíos y se llenan cuando responde Supabase. Hasta
ese momento el pie queda pegado al encabezado, y al llegar los datos lo empuja
2,200 px en escritorio y 4,300 px en móvil.

**Acción.** Reglas `:empty` con la altura que ocupa el contenido ya cargado,
**medida** en móvil y escritorio, no estimada. Primero hubo que hacer que los
contenedores fueran realmente `:empty`: tenían saltos de línea adentro, y un
salto de línea ya cuenta como hijo, así que `:empty` nunca llegaba a aplicar.
Para el catálogo, cuyo alto cambia según el filtro, se reserva `90vh` en vez de
una altura fija.

**Efecto esperado.** CLS cerca de cero en las cuatro combinaciones.

### Mejora 4 · Fotos de categoría desde el propio dominio
**Commit:** `Mejora 4: servir las fotos de categoría optimizadas desde el propio dominio`

**Causa.** Las ocho fotos de categoría eran JPEG de 1200x540 alojados en
`servicios.campus.pe`, servidos a tarjetas de 263 px de ancho. Entre las ocho,
2,157 KB, el 63% de la página. `carnes.jpg` sola pesaba 336 KB.

**Acción.** Copias en `img/categorias/` en WebP calidad 76, en dos tamaños (320
y 640 px) con `srcset`, más `width` y `height`. El mapeo vive en el código, no
en la base: `imagenCategoria()` deduce la copia local del nombre de archivo que
ya trae `categorias.foto`. **No se tocó ninguna fila de Supabase**, que es data
compartida. Si una categoría no tiene copia local, se usa su foto original.

**Efecto esperado.** Las ocho fotos pasan de 2,157 KB a 267 KB en la página.

---

## 5. Reportes adjuntos

Mediana de 3 corridas en cada caso.

| Archivo | Escenario |
|---|---|
| `antes-inicio-movil.html` | Inicio · móvil · antes |
| `antes-inicio-escritorio.html` | Inicio · escritorio · antes |
| `antes-tienda-movil.html` | Tienda · móvil · antes |
| `antes-tienda-escritorio.html` | Tienda · escritorio · antes |
| `despues3-*.html` | Después de las 3 mejoras del enunciado |
| `despues4-*.html` | Después de las 4 mejoras |

## 6. Pendiente

- Desplegar la rama y repetir las cuatro corridas contra CloudFront.
- Las miniaturas de producto (~400 KB en Inicio) siguen viniendo de 18 dominios
  ajenos. Cada uno cuesta su propia resolución DNS, conexión TCP y handshake
  TLS. Darles el mismo tratamiento que a las categorías es la siguiente mejora
  natural.
