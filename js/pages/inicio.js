(() => {
    const categoriasInicio = document.getElementById("categorias-inicio")
    const filtrosDestacados = document.getElementById("filtros-destacados")
    const destacadosInicio = document.getElementById("destacados-inicio")
    const CANTIDAD_DESTACADOS = 10

    /* Copias optimizadas de las fotos de categoría, servidas desde nuestro propio
       dominio. La base guarda JPEG de 1200x540 alojados en servicios.campus.pe que
       pesaban 2,157 KB entre las ocho, para tarjetas que no pasan de 263 px de ancho.
       No se toca la base: si una categoría no tiene copia local, se usa su foto original. */
    const CATEGORIAS_LOCALES = new Set(
        ["bebidas", "carnes", "condimentos", "frutas", "granos", "lacteos", "pescados", "reposteria"])

    /* De "https://.../categorias/carnes.jpg" saca "carnes", o null si no hay copia local */
    const copiaLocal = (url) => {
        const m = /\/categorias\/([a-z0-9_-]+)\.(?:jpe?g|png|webp)$/i.exec(url || "")
        const base = m && m[1].toLowerCase()
        return base && CATEGORIAS_LOCALES.has(base) ? base : null
    }

    const imagenCategoria = (c) => {
        const base = copiaLocal(c.foto)
        const alt = escaparHTML(c.nombre)
        if (!base) return `<img src="${c.foto || IMAGEN_SIN_FOTO}" alt="${alt}" width="640" height="288" loading="lazy" decoding="async">`
        return `<img src="img/categorias/${base}-640.webp"
                            srcset="img/categorias/${base}-320.webp 320w, img/categorias/${base}-640.webp 640w"
                            sizes="(min-width: 992px) 25vw, 50vw"
                            width="640" height="288" loading="lazy" decoding="async" alt="${alt}">`
    }
    const COLUMNAS = "idproducto, nombre, precio, preciorebajado, imagenchica, stock, stock_minimo"  // sin costo (no es público)

    /* ---------- Compra por categorías: foto + nombre ---------- */
    obtenerDatos(db.from("categorias").select("idcategoria, nombre, foto").order("nombre"))
        .then(categorias => {
            categoriasInicio.innerHTML = categorias.map(c => `
                <div class="col">
                    <a class="tarjeta-categoria" data-categoria="${c.idcategoria}">
                        ${imagenCategoria(c)}
                        <span>${escaparHTML(c.nombre)}</span>
                    </a>
                </div>`).join("")
            categoriasInicio.querySelectorAll("[data-categoria]").forEach(a =>
                a.addEventListener("click", () => verCategoria(Number(a.dataset.categoria))))

            // Píldoras: "Todos" + una por categoría
            filtrosDestacados.innerHTML = `<button type="button" class="activo" data-categoria="">Todos</button>` +
                categorias.map(c => `<button type="button" data-categoria="${c.idcategoria}">${escaparHTML(c.nombre)}</button>`).join("")
            filtrosDestacados.querySelectorAll("button").forEach(boton =>
                boton.addEventListener("click", () => {
                    filtrosDestacados.querySelectorAll("button").forEach(b => b.classList.toggle("activo", b === boton))
                    leerDestacados(boton.dataset.categoria ? Number(boton.dataset.categoria) : null)
                }))
        })
        .catch(error => {
            console.error(error)
            categoriasInicio.innerHTML = `<div class="col-12">${mensajeError("No se pudieron cargar las categorías.")}</div>`
        })

    /* ---------- Productos destacados ----------
       "Todos": los de mayor descuento (con stock). Una categoría: sus productos con stock, ofertas primero. */
    const leerDestacados = (idcategoria) => {
        let consulta = db.from("productos").select(COLUMNAS).gt("stock", 0)
        if (idcategoria) consulta = consulta.eq("idcategoria", idcategoria)
        obtenerDatos(consulta)
            .then(data => {
                const descuento = (p) => p.preciorebajado ? 1 - p.preciorebajado / p.precio : 0
                const productos = data.sort((a, b) => descuento(b) - descuento(a)).slice(0, CANTIDAD_DESTACADOS)
                destacadosInicio.innerHTML = productos.length ? productos.map(tarjetaProducto).join("") :
                    `<p class="text-body-secondary">No hay productos disponibles en esta categoría.</p>`
                activarBotonesAgregar(destacadosInicio, productos)
            })
            .catch(error => {
                console.error(error)
                destacadosInicio.innerHTML = `<div class="col-12">${mensajeError("No se pudieron cargar los productos.")}</div>`
            })
    }

    leerDestacados(null)
})()
