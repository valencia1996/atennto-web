# Despliegue y Actualización de ATENNTO en VPS (HostGator / Ubuntu + PM2)

Esta guía resume los pasos exactos para desplegar y actualizar el servidor unificado de **ATENNTO** (Frontend React + Backend Express + SQLite en `./data/atennto.db` + IA COCO).

---

## 1. Requisitos en el VPS

- **Node.js 20+** (`node -v`) y **npm**
- **PM2** global (`npm install -g pm2`)
- **Build tools** para `better-sqlite3` si no hay binario precompilado (`sudo apt install -y build-essential python3`)
- **Nginx** o **Apache** configurado como proxy inverso con certificado SSL (Certbot / Let's Encrypt).

---

## 2. Configuración inicial (primera vez)

```bash
git clone <URL_DE_TU_REPO_GITHUB> /var/www/atennto
cd /var/www/atennto

# 1. Crear archivo de variables de entorno reales (nunca se sube a Git)
cp .env.example .env
nano .env
```

Completa en `.env` las **variables obligatorias de producción**:
- `NODE_ENV=production`
- `PORT=3001`
- `APP_URL=https://atennto.co`
- `JWT_SECRET=` secreto aleatorio de mínimo 32 caracteres (`openssl rand -hex 32`)
- `DATA_ENCRYPTION_KEY=` clave simétrica AES-256-GCM **obligatoria** de **>= 32 caracteres** (`openssl rand -hex 32`) para cifrar en reposo cuentas bancarias y cédulas en SQLite (sin fallback hacia `JWT_SECRET`). Opcional para rotación sin pérdida de datos: `DATA_ENCRYPTION_KEY_ID=k1` y `DATA_ENCRYPTION_KEY_PREV=`
- **Llaves oficiales de Wompi Colombia**:
  - `VITE_WOMPI_PUBLIC_KEY=` llave pública de producción (`pub_prod_...`)
  - `WOMPI_INTEGRITY_SECRET=` secreto de integridad de Wompi (obligatorio en producción para firmar `POST /api/orders` y `/api/wompi/payment-intents`)
  - `WOMPI_EVENTS_SECRET=` secreto de eventos de Wompi (obligatorio para verificar el checksum SHA-256 en `POST /api/wompi/webhook`)
- **Semilla de Super Administrador (`ADMIN_SEED_*`)**:
  - `ADMIN_SEED_EMAIL=` correo oficial de la Torre de Control
  - `ADMIN_SEED_PASSWORD=` contraseña robusta (>= 10 caracteres); opcional si prefieres inicializar el Super Administrador desde `/admin` en el primer arranque
- `GEMINI_API_KEY=` tu clave real de Google Gemini para activar COCO

Luego instala dependencias, compila el frontend e inicia con PM2:

```bash
npm install
npm run build
pm2 start ecosystem.config.cjs
pm2 save
pm2 startup
```

Verifica que el backend responda en JSON:

```bash
curl -i http://127.0.0.1:3001/api/health
```

---

## 3. Comandos exactos para actualizar desde GitHub

Cada vez que subas cambios a GitHub, entra por SSH a tu VPS y ejecuta:

```bash
cd /var/www/atennto
git pull origin main
npm install
npm run build
pm2 restart atennto
pm2 logs atennto --lines 30
```

> **Nota sobre tus datos y cierre limpio WAL:** La base de datos vive en `./data/atennto.db` (excluida de `.gitignore`). Hacer `git pull` o `npm run build` **no borra** tus comercios ni tus usuarios. Al recibir `SIGTERM` o `SIGINT` (como en `pm2 restart`), el servidor ejecuta automáticamente `PRAGMA wal_checkpoint(TRUNCATE)` y cierra SQLite limpiamente sin dejar transacciones pendientes en `-wal`.

---

## 4. Respaldos automáticos en caliente de SQLite (Cron sin bloqueo) y Rotación de Logs

Crea el directorio de respaldos e instala `sqlite3` si aún no está presente (`sudo apt install -y sqlite3`):

```bash
sudo mkdir -p /var/backups/atennto
chmod +x /var/www/atennto/scripts/backup-sqlite.sh
```

Configura un cron diario (`crontab -e`) usando el script `scripts/backup-sqlite.sh` (ejecuta `.backup` en caliente compatible con WAL, verifica integridad con `PRAGMA quick_check` y depura copias >14 días automáticamente):

```cron
0 3 * * * /var/www/atennto/scripts/backup-sqlite.sh >> /var/log/atennto-backup.log 2>&1
```

También puedes ejecutar el respaldo manual en caliente en una sola línea:

```bash
sqlite3 /var/www/atennto/data/atennto.db ".backup '/var/backups/atennto/atennto_$(date +%F_%H%M).db'"
```

### Rotación automática de logs PM2 (`pm2-logrotate`)

`ecosystem.config.cjs` escribe los registros en `./logs/atennto-out.log` y `./logs/atennto-error.log` con `kill_timeout: 5000` (dando margen al cierre limpio `wal_checkpoint(TRUNCATE)`). Instala y configura `pm2-logrotate` una sola vez en la VPS para evitar que los logs llenen el disco:

```bash
pm2 install pm2-logrotate
pm2 set pm2-logrotate:max_size 20M
pm2 set pm2-logrotate:retain 14
pm2 set pm2-logrotate:compress true
pm2 set pm2-logrotate:rotateInterval '0 0 * * *'
```

### Verificación Google Play (TWA / Digital Asset Links)

Antes de publicar en Google Play, configura en `.env` las variables `TWA_PACKAGE_NAME=co.atennto.app` y `TWA_SHA256_FINGERPRINTS="AA:BB:..."` (huella SHA-256 oficial de Google Play App Signing, o actualiza `public/.well-known/assetlinks.json`). El servidor expone dinámicamente `https://atennto.co/.well-known/assetlinks.json` con `Content-Type: application/json` (HTTP 200).

### Rescate inicial de comercios locales (localStorage -> SQLite)

Si ya habías cargado comercios en el navegador antes de activar el servidor:
1. Inicia sesión como Super Administrador en la **Torre de Control** (`/admin`).
2. Pulsa **"Migrar datos locales a Servidor"** en la cabecera de la Torre de Control.
3. Todos los comercios guardados en ese navegador se enviarán en lote a `/api/merchants/import` y quedarán visibles de inmediato para todos los usuarios y dispositivos.
4. Usa **"Exportar Respaldo JSON"** periódicamente para conservar copias externas (los números bancarios y cédulas se exportan siempre enmascarados `****1234`, nunca como texto cifrado `enc:v1:...`).

---

## 5. Proxy Inverso (Nginx o Apache) hacia el puerto 3001

### Opción A: Nginx (`/etc/nginx/sites-available/atennto.co`)

```nginx
server {
    listen 80;
    server_name atennto.co www.atennto.co;

    client_max_body_size 15M;

    # Bloqueo estricto de archivos sensibles y base de datos SQLite
    location ~ /\.(env|git|htaccess|htpasswd) {
        deny all;
        return 404;
    }

    location ^~ /data/ {
        deny all;
        return 404;
    }

    # Webhook Wompi: sin caché, sin buffering y con timeout holgado (excluir de challenges WAF/Cloudflare)
    location = /api/wompi/webhook {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_buffering off;
        proxy_no_cache 1;
        proxy_cache_bypass 1;
        proxy_read_timeout 30s;
    }

    location / {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }
}
```

Recarga Nginx tras habilitar el sitio:

```bash
sudo ln -s /etc/nginx/sites-available/atennto.co /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d atennto.co -d www.atennto.co
```

### Opción B: Apache (`VirtualHost` con `mod_proxy` y `mod_proxy_http`)

Habilita módulos: `sudo a2enmod proxy proxy_http headers rewrite ssl`

```apache
<VirtualHost *:443>
    ServerName atennto.co
    ServerAlias www.atennto.co

    ProxyPreserveHost On
    RequestHeader set X-Forwarded-Proto "https"

    ProxyPass / http://127.0.0.1:3001/
    ProxyPassReverse / http://127.0.0.1:3001/

    # Certificados SSL (ej. Let's Encrypt)
    SSLEngine on
    SSLCertificateFile /etc/letsencrypt/live/atennto.co/fullchain.pem
    SSLCertificateKeyFile /etc/letsencrypt/live/atennto.co/privkey.pem
</VirtualHost>
```

Recarga Apache:

```bash
sudo apache2ctl configtest && sudo systemctl reload apache2
```
