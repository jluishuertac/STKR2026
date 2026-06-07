# STKR26 v2.0 — SaaS de Álbum Mundial 2026

> Tracker PWA de cromos del Mundial 2026. Arquitectura SaaS escalable con pagos duales, admin panel y Edge Functions.

---

## Estructura del Proyecto

```
STKR26-REFACTOR/
├── index.html                    ← SPA principal (todo en uno, deploy-ready)
├── public/
│   ├── manifest.json             ← PWA manifest
│   ├── sw.js                     ← Service Worker (cache + push)
│   ├── _headers                  ← Cloudflare Pages: CSP, cache
│   ├── _redirects                ← Cloudflare Pages: SPA fallback + pagos
│   └── icons/                    ← Iconos PWA (generar con realfavicongenerator.net)
├── supabase/
│   ├── sql/
│   │   ├── 01_schema.sql         ← Tablas, triggers, vistas, seed
│   │   ├── 02_rls.sql            ← Row Level Security completo
│   │   └── 03_admin_setup.sql    ← SUPERADMIN, índices, config inicial
│   └── functions/
│       ├── _shared/
│       │   ├── cors.ts           ← CORS + helpers de respuesta
│       │   └── auth.ts           ← JWT validation + admin check
│       ├── create-mp-payment/    ← Crea preferencia Mercado Pago
│       ├── stripe-webhook/       ← Procesa webhooks de Stripe
│       ├── mp-webhook/           ← Procesa webhooks de Mercado Pago
│       ├── verify-payment/       ← Verifica pago (3 estrategias)
│       └── admin-action/         ← Acciones admin protegidas por rol
└── src/                          ← TypeScript source (para bundling futuro)
    ├── types/index.ts
    ├── lib/
    │   ├── supabase.ts
    │   └── album-data.ts
    ├── services/
    │   ├── auth.service.ts
    │   ├── collection.service.ts
    │   ├── payments.service.ts
    │   ├── analytics.service.ts
    │   ├── admin.service.ts
    │   └── share.service.ts
    └── utils/index.ts
```

---

## 🚀 Deployment: Paso a paso

### 1. Supabase — Configurar base de datos

1. Ir a **SQL Editor** en tu proyecto Supabase
2. Ejecutar en orden:
   ```
   supabase/sql/01_schema.sql   ← Crea todas las tablas
   supabase/sql/02_rls.sql      ← Activa Row Level Security
   supabase/sql/03_admin_setup.sql ← Configura tu cuenta admin
   ```
3. Verificar que se crearon las tablas: `profiles`, `collections`, `sobres`, `payment_intents`, `audit_logs`, `analytics`, `app_config`

### 2. Supabase — Deploy Edge Functions

```bash
# Instalar Supabase CLI
npm install -g supabase

# Login
supabase login

# Link tu proyecto
supabase link --project-ref TU_PROJECT_REF

# Deploy todas las funciones
supabase functions deploy create-mp-payment
supabase functions deploy stripe-webhook
supabase functions deploy mp-webhook
supabase functions deploy verify-payment
supabase functions deploy admin-action
```

### 3. Supabase — Secrets de Edge Functions

```bash
# Mercado Pago
supabase secrets set MP_ACCESS_TOKEN="APP_USR-XXXXXXXX"
supabase secrets set MP_WEBHOOK_SECRET="tu_secret_mp"

# Stripe
supabase secrets set STRIPE_WEBHOOK_SECRET="whsec_XXXXXXXX"

# App
supabase secrets set SITE_URL="https://sktr26.pages.dev"
supabase secrets set PRICE_MXN="25"
```

### 4. Stripe — Configurar Webhook

1. Dashboard Stripe → Developers → Webhooks → Add endpoint
2. URL: `https://TU_PROJECT_REF.supabase.co/functions/v1/stripe-webhook`
3. Eventos a escuchar:
   - `checkout.session.completed`
   - `payment_intent.succeeded`
   - `charge.dispute.created`
4. Copiar el **Signing Secret** → usarlo en `STRIPE_WEBHOOK_SECRET`
5. Payment Link existente: `https://buy.stripe.com/4gMaEW5ekd5z1cme6904800`
   - Agregar metadata `client_reference_id` en el link ✓ (ya configurado en la app)

### 5. Mercado Pago — Configurar Webhook

1. Tu cuenta MP → Configuraciones → Notificaciones
2. URL: `https://TU_PROJECT_REF.supabase.co/functions/v1/mp-webhook`
3. Eventos: `payment`
4. Copiar el **Secret** para validación → `MP_WEBHOOK_SECRET`

### 6. Cloudflare Pages — Deploy

1. Conectar repositorio GitHub
2. Configuración de build:
   - **Framework preset**: None
   - **Build command**: (vacío — HTML estático)
   - **Build output directory**: `/` (raíz)
3. Variables de entorno (Settings → Environment variables):

   | Variable | Valor |
   |---|---|
   | `SUPABASE_URL` | `https://XXXXXXXX.supabase.co` |
   | `SUPABASE_ANON_KEY` | `eyJhbGci...` (clave anon pública) |
   | `TURNSTILE_SITE_KEY` | `0x4AAAAAADWWcl1Xh_oati80` |

4. **Importante**: Asegurarse de que `_headers` y `_redirects` están en la carpeta raíz

### 7. Variables en index.html

El archivo `index.html` usa placeholders que Cloudflare Pages reemplaza automáticamente:
```javascript
window.__STKR26_CONFIG__ = {
  SUPABASE_URL:  '%%SUPABASE_URL%%',      // → tu URL de Supabase
  SUPABASE_ANON: '%%SUPABASE_ANON_KEY%%', // → tu clave anon
  VERSION:       '2.0.0'
};
```

> **Nota**: Cloudflare Pages reemplaza automáticamente `%%VARIABLE%%` con las variables de entorno configuradas.

---

## 🔑 Secrets requeridos

### Supabase Edge Functions
| Secret | Descripción | Cómo obtener |
|---|---|---|
| `MP_ACCESS_TOKEN` | Token de producción MP | MP Dashboard → Credenciales |
| `MP_WEBHOOK_SECRET` | Firma de webhooks MP | MP Dashboard → Notificaciones |
| `STRIPE_WEBHOOK_SECRET` | Firma webhooks Stripe | Stripe Dashboard → Webhooks |
| `SITE_URL` | URL del sitio | `https://sktr26.pages.dev` |
| `PRICE_MXN` | Precio en centavos | `2500` (= $25 MXN) |

### Cloudflare Pages (Variables de entorno)
| Variable | Descripción |
|---|---|
| `SUPABASE_URL` | URL de tu proyecto Supabase |
| `SUPABASE_ANON_KEY` | Clave anónima pública de Supabase |
| `TURNSTILE_SITE_KEY` | Site key de Cloudflare Turnstile |

---

## 👑 Activar SUPERADMIN

El SQL `03_admin_setup.sql` activa automáticamente tu cuenta (`luiscomercializadora31@gmail.com`) como SUPERADMIN.

Para activar otros admins manualmente:
```sql
UPDATE profiles 
SET role = 'ADMIN', is_admin = true 
WHERE email = 'otro@admin.com';
```

---

## 💳 Flujo de Pagos

```
Usuario → Botón MP    → Edge Function create-mp-payment
                      → Preferencia MP con idempotency key
                      → Redirige a checkout MP
                      → MP webhook → mp-webhook function
                      → Activa premium en profiles ✓

Usuario → Botón Stripe → Payment Link directo con client_reference_id=user.id
                       → Stripe webhook → stripe-webhook function
                       → Activa premium en profiles ✓

Usuario → "Ya pagué"  → verify-payment function
                       → Busca en DB + verifica con MP API
                       → Auto-activa si encuentra pago ✓
```

---

## 🛡️ Seguridad

- **RLS en todas las tablas** — usuarios solo ven sus datos
- **JWT validado** en cada Edge Function
- **Idempotencia** en webhooks — evita activaciones duplicadas
- **Rate limiting** en pagos (3 intentos/minuto) y auth (5/minuto)
- **Turnstile** en registro (anti-bot)
- **CSP estricto** en `_headers`
- **Firma HMAC** validada en webhooks de Stripe y MP
- **service_role** nunca expuesto al frontend

---

## 📱 Features

| Feature | Descripción |
|---|---|
| **980 estampas** | 48 equipos × 20 + 20 FWC |
| **Scanner Swipe** | Modo Tinder para marcar estampas rápido |
| **OCR Cámara** | Detecta códigos con la cámara trasera |
| **Countdown** | Cuenta regresiva al Mundial (11 Jun 2026) |
| **Intercambios** | Lista de repetidas/faltantes para WhatsApp |
| **Compartir** | Imagen descargable + texto para WhatsApp |
| **Racha** | Tracker de días de actividad consecutivos |
| **Calculadora** | Estima sobres y costo para completar |
| **Admin Panel** | Métricas, usuarios, pagos, logs, config |
| **Trial 1 día** | Acceso gratuito antes de pagar |
| **Dual Payments** | Stripe + Mercado Pago |
| **PWA** | Instalable, funciona offline, push notifications |

---

## 🧪 Testing Local

```bash
# Servir la app localmente (requiere Node.js)
npx serve . -p 3000

# O con Python
python3 -m http.server 3000
```

Abrir `http://localhost:3000`

> Para testing de pagos, usar credenciales sandbox de Stripe y MP en variables de entorno de desarrollo.

---

## 📊 Monitoreo

- **Supabase Dashboard** → Logs de Edge Functions
- **Admin Panel** en la app → `/admin` (solo usuarios con rol ADMIN/SUPERADMIN)
- **Stripe Dashboard** → Pagos y disputas
- **MP Dashboard** → Pagos y notificaciones
- **Cloudflare Analytics** → Tráfico y errores

---

## 🔄 Actualizaciones

El Service Worker usa versión `stkr26-v2`. Para forzar actualización:
1. Cambiar la versión en `sw.js`: `const CACHE_NAME = 'stkr26-v3'`
2. Deploy → usuarios reciben la nueva versión automáticamente

---

## 📝 Notas Técnicas

- **Sin bundler** — SPA vanilla JS bajo namespace `App.*`
- **Supabase JS CDN** — cargado desde jsdelivr
- **Turnstile** — protección anti-bot en registro
- **localStorage** como caché offline (colección sincroniza a Supabase cuando hay conexión)
- **Debounce 1.5s** en guardado para evitar exceso de writes a Supabase
- **Módulos independientes**: `App.nav`, `App.auth`, `App.session`, `App.payments`, `App.countdown`, `App.home`, `App.faltantes`, `App.collection`, `App.interchange`, `App.stats`, `App.modal`, `App.scanner`, `App.ocr`, `App.share`, `App.ai`, `App.admin`, `App.pwa`

---

*STKR26 v2.0 — Built with ❤️ para coleccionistas del Mundial 2026*
