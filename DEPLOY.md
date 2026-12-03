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

Completa en `.env`:
- `PORT=3001`
- `GEMINI_API_KEY=` tu clave real de Google Gemini para activar COCO
- `JWT_SECRET=` genera uno seguro con `openssl rand -hex 32`
- `ADMIN_SEED_EMAIL=` y `ADMIN_SEED_PASSWORD=` (opcional; si se dejan vacíos, podrás crear el Super Administrador único desde `/admin` en el primer arranque)
- `APP_URL=https://atennto.co`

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

> **Nota sobre tus datos:** La base de datos vive en `./data/atennto.db` (excluida de `.gitignore`). Hacer `git pull` o `npm run build` **no borra** tus comercios ni tus usuarios.

---

## 4. Rescate inicial de comercios locales (localStorage -> SQLite)

Si ya habías cargado comercios en el navegador antes de activar el servidor:
1. Inicia sesión como Super Administrador en la **Torre de Control** (`/admin`).
2. Pulsa **"Migrar datos locales a Servidor"** en la cabecera de la Torre de Control.
3. Todos los comercios guardados en ese navegador se enviarán en lote a `/api/merchants/import` y quedarán visibles de inmediato para todos los usuarios y dispositivos.
4. Usa **"Exportar Respaldo JSON"** periódicamente para conservar copias externas.

---

## 5. Proxy Inverso (Nginx o Apache) hacia el puerto 3001

### Opción A: Nginx (`/etc/nginx/sites-available/atennto.co`)

```nginx
server {
    listen 80;
    server_name atennto.co www.atennto.co;

    client_max_body_size 15M;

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
