# Despliegue y MongoDB Atlas

## Despliegue actual (verificado el 1 dic 2026)

- URL: `https://148-113-146-80.sslip.io/api/v1` · Swagger: `https://148-113-146-80.sslip.io/api/docs`
- VPS Ubuntu `148.113.146.80`, carpeta `~/api-tareas`, certificado Let's Encrypt con renovación automática.
- Dominio temporal **sslip.io** (resuelve a la IP de la VPS). Para usar un dominio propio: crea un registro A, cambia `DOMAIN` en `.env` y vuelve a ejecutar `deploy/init-letsencrypt.sh`.
- Base de datos: **MongoDB en contenedor** (`docker-compose.mongo.yml`) mientras no se configure Atlas. Para pasar a Atlas: en `.env` pon la `MONGODB_URI` de Atlas, borra la línea `COMPOSE_FILE` y ejecuta `docker compose up -d --remove-orphans`.

## Configuración de MongoDB Atlas

1. Crea un proyecto y un clúster **M0** en <https://cloud.mongodb.com>.
2. **Database Access** → *Add New Database User*: usuario con contraseña generada y rol *Read and write to any database* (o limitado a la base `api_tareas`).
3. **Network Access** → *Add IP Address*: agrega la IP pública de la VPS (y la tuya para desarrollo). Evita `0.0.0.0/0`.
4. **Database → Connect → Drivers**: copia la cadena `mongodb+srv://...`, sustituye `<password>` y agrega el nombre de la base antes de `?`, por ejemplo `.../api_tareas?retryWrites=true&w=majority`.
5. Pégala en `MONGODB_URI` del `.env`. Si la contraseña tiene caracteres especiales, codifícalos (URL-encode).

## Despliegue en VPS Ubuntu (Docker Compose + Nginx + HTTPS)

Arquitectura: `Internet → Nginx :443 (TLS Let's Encrypt) → api:3000 (red interna Docker) → MongoDB Atlas`. La API no publica puertos al exterior.

**Requisitos externos:**
1. Un dominio o subdominio (p. ej. `api.tudominio.com`) con un registro **A** apuntando a la IP de la VPS.
2. Cadena `MONGODB_URI` de Atlas, con la IP de la VPS permitida en *Network Access*.
3. Un correo para Let's Encrypt.

**Pasos en la VPS:**

```bash
# 1. Docker (si no está instalado)
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER   # vuelve a iniciar sesión

# 2. Firewall
sudo ufw allow OpenSSH && sudo ufw allow 80/tcp && sudo ufw allow 443/tcp && sudo ufw enable

# 3. Código (git clone o scp) y configuración
cd ~/api-tareas
cp .env.example .env && nano .env      # NODE_ENV=production, MONGODB_URI, JWT_SECRET, DOMAIN, LETSENCRYPT_EMAIL, CORS_ORIGINS
chmod 600 .env

# 4. Certificado + arranque (STAGING=1 para un ensayo sin límites de Let's Encrypt)
chmod +x deploy/init-letsencrypt.sh
./deploy/init-letsencrypt.sh

# 5. Verificación
curl https://$DOMAIN/api/v1/health
docker compose ps && docker compose logs -f api
```

Actualizar: `git pull && docker compose up -d --build api`. Los certificados se renuevan solos (contenedor `certbot`). Para cargar datos de ejemplo en producción: `docker compose exec api node scripts/seed.js`.
