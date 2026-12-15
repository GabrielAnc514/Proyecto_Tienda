(function () {
"use strict";

/* Funciones puras de la tienda (sin base de datos ni DOM).
   Sirven en el navegador y en Node, por eso se pueden probar con "npm test". */

/* Convierte un texto en algo seguro para meterlo con innerHTML */
const escaparHTML = (texto) => String(texto ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")

/* Formato de moneda: 1234.5 -> "S/ 1,234.50" */
const soles = (monto) => "S/ " + Number(monto).toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/* Algoritmo de Luhn: el dígito de control de las tarjetas reales */
const tarjetaValida = (numero) => {
    const digitos = String(numero ?? "").replace(/\D/g, "")
    if (digitos.length < 13 || digitos.length > 19) return false
    let suma = 0
    digitos.split("").reverse().forEach((d, i) => {
        let n = Number(d)
        if (i % 2 === 1) { n *= 2; if (n > 9) n -= 9 }
        suma += n
    })
    return suma % 10 === 0
}

/* Precio que paga el cliente: el rebajado si existe */
const precioFinal = (item) => item.preciorebajado ? item.preciorebajado : item.precio

/* Estado según el stock: 0 = agotado, stock <= mínimo = por reponer */
const estadoStock = (stock, minimo) => stock === 0 ? "agotado" : stock <= minimo ? "por reponer" : "disponible"

/* Lógica del carrito */
const cantidadEnCarrito = (carrito, idproducto) =>
    (carrito.find(item => item.idproducto === idproducto) || { cantidad: 0 }).cantidad

const puedeAgregar = (carrito, idproducto, cantidad, stock) =>
    cantidadEnCarrito(carrito, idproducto) + cantidad <= stock

const agregarAlCarrito = (carrito, nuevoItem, cantidad) => {
    const existe = carrito.some(item => item.idproducto === nuevoItem.idproducto)
    if (!existe) return [...carrito, { ...nuevoItem, cantidad }]
    return carrito.map(item => item.idproducto === nuevoItem.idproducto ? { ...item, cantidad: item.cantidad + cantidad } : item)
}

const totalUnidades = (carrito) => carrito.reduce((suma, item) => suma + item.cantidad, 0)

/* Compra mayorista: 12 unidades o más de un mismo producto */
const productosMayoristas = (carrito, minimo = 12) => carrito.filter(item => item.cantidad >= minimo)

/* En Node se exporta; en el navegador se publica como window.Utils (lo usa js/main.js).
   Todo va dentro de una función para no chocar con los nombres que main.js define (soles, escaparHTML...). */
const api = { escaparHTML, soles, tarjetaValida, precioFinal, estadoStock,
    cantidadEnCarrito, puedeAgregar, agregarAlCarrito, totalUnidades, productosMayoristas }
if (typeof module !== "undefined" && module.exports) module.exports = api
else window.Utils = api
})()
