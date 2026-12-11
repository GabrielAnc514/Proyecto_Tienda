# Punto 1 · Despliegue en la nube con pipeline de integración continua

**URL pública:** https://d2x693yhjyx6g1.cloudfront.net
**Pipeline:** `.github/workflows/ci.yml` (GitHub Actions)
**Infraestructura:** `infra/aws/despliegue.yml` (AWS CloudFormation, cuenta del equipo, región `us-east-1`)

## Objetivo

Que la tienda esté publicada en la nube con HTTPS y que cada cambio que llega a `master` se pruebe solo y, **solo si todas las pruebas pasan**, se publique automáticamente. Si algo falla, no se publica y la página sigue con la última versión buena.

## Cómo funciona

```
push / pull request a master
        │
        ▼
 Instalar (npm ci) ──► Pruebas (npm test) ──✗──► se detiene en rojo, NO publica
                                  │
                                  ✓ (y es push a master)
                                  ▼
               Publicar: subir a S3 ──► limpiar caché de CloudFront ──► verificar que la URL responde 200
```

| Pieza | Qué hace |
|---|---|
| **GitHub Actions** | Ejecuta el pipeline en cada push y pull request a `master`. En un pull request solo prueba. |
| **npm test** | Verifica la página antes de publicarla: que existan todos los archivos del menú, que el JavaScript no tenga errores de sintaxis, que no haya claves secretas ni direcciones `localhost`. Las pruebas unitarias y de integración (punto 3) se suman a este mismo comando. |
| **Amazon S3** | Guarda los archivos de la página. El bucket es **privado**: solo CloudFront puede leerlo. |
| **Amazon CloudFront** | Entrega la página al público con HTTPS, caché y cabeceras de seguridad. |
| **OIDC (GitHub → AWS)** | GitHub entra a AWS sin claves guardadas. AWS solo acepta el entorno `produccion` de los dos repos del equipo, y ese entorno solo puede usarse desde la rama `master`. |
| **Supabase** | Backend gestionado (base de datos, login, permisos). **No hay servidor propio**: en AWS solo se publican archivos estáticos. |

**Datos del repositorio** (Settings → Secrets and variables → Actions):

| Tipo | Nombre | Para qué |
|---|---|---|
| Variable | `AWS_ROLE_ARN` | Rol de AWS que usa el pipeline |
| Variable | `AWS_REGION` | `us-east-1` |
| Variable | `AWS_BUCKET` | Bucket donde se suben los archivos |
| Variable | `AWS_DISTRIBUTION_ID` | Distribución de CloudFront a la que se le limpia la caché |
| Variable | `SITE_URL` | URL pública que se verifica al final |
| Secret | `SUPABASE_TEST_EMAIL`, `SUPABASE_TEST_PASSWORD` | Cuenta de prueba para las pruebas de integración (nunca en el código) |

Además, el entorno `produccion` (Settings → Environments) está limitado a la rama `master`.

## Evidencia

Capturas en `docs/capturas/punto1/`:

| Archivo | Qué muestra |
|---|---|
| `1-actions-historial.png` | Historial de ejecuciones en verde y en rojo |
| `2-ejecucion-verde.png` | Pruebas ✓ → Publicar en AWS ✓ |
| `3-ejecucion-roja.png` | Error de sintaxis provocado a propósito en `mapa.js`: pruebas ✗ → **Publicar en AWS se omite** |
| `4-tienda-en-aws.png`, `5-tienda-en-aws-celular.png` | La tienda funcionando en la URL pública |
| `6-diagrama-pipeline.png` | Diagrama del flujo |

**Prueba en rojo:** se subió a `master` un commit con una llave borrada en `js/pages/mapa.js`. La prueba *"todo el JavaScript tiene sintaxis válida"* falló, el paso **Publicar en AWS quedó como omitido (skipped)** y la página siguió respondiendo con la versión anterior. Luego se revirtió el commit y el pipeline volvió a verde y publicó.

## Cómo desplegar (para el manual de mantenimiento)

- **Normal:** hacer merge a `master`. El pipeline prueba y publica solo, en unos 2 minutos.
- **Volver a publicar sin cambios:** GitHub → Actions → *CI y despliegue* → **Run workflow** sobre `master`.
- **Si sale rojo:** abrir la ejecución, ver qué prueba falló, corregir y volver a subir. Mientras tanto la página sigue con la última versión buena.
- **Probar en local antes de subir:** `npm test`, y `npm start` para ver la página en http://localhost:5500.
- **Crear la infraestructura desde cero** (otra cuenta de AWS):

  ```powershell
  aws cloudformation deploy --stack-name galpon-del-costo --template-file infra/aws/despliegue.yml --capabilities CAPABILITY_IAM
  aws cloudformation describe-stacks --stack-name galpon-del-costo --query "Stacks[0].Outputs"
  ```

  Copiar las salidas (`RolDespliegueArn`, `Bucket`, `DistribucionId`, `UrlPublica`) a las variables del repositorio. Si la cuenta ya tiene el proveedor OIDC de GitHub, agregar `--parameter-overrides CrearProveedorOidc=false`.
- **Supabase:** si la página carga pero sin productos, revisar que el proyecto no esté pausado por inactividad (supabase.com → *Restore project*). En *Authentication → URL Configuration* debe figurar la URL pública para que los correos de confirmación apunten a ella.

## Costo

Con el nivel gratuito de AWS, el costo para una página de este tamaño es prácticamente cero. S3 y CloudFront cobran por almacenamiento y tráfico, que aquí son mínimos.
