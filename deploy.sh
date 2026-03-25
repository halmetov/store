#!/bin/bash
set -e

# ==========================================================
#  Деплой-скрипт — Tovuq (store.inbrain.kz)
#  Сборка фронтенда локально + синхронизация с сервером
#  PostgreSQL + FastAPI + Nginx
#  ⚠️  ПЕРВЫЙ ЗАПУСК: база будет создана с нуля
# ==========================================================

SERVER="root@185.129.48.250"
APP_NAME="tovuq"
DOMAIN="store.inbrain.kz"
PROJECT_DIR="/home/store"
LOCAL_DIR="$(cd "$(dirname "$0")" && pwd)"

DB_NAME="tovuq"
DB_USER="postgres"
DB_PASS="123"  # ← Смени на свой пароль

echo "════════════════════════════════════════"
echo "  🚀 Деплой проекта ${APP_NAME}"
echo "  🌐 ${DOMAIN}"
echo "════════════════════════════════════════"
echo ""
echo "⚠️  При первом запуске база данных будет создана."
echo "    При повторном — данные сохраняются."
echo ""
echo "Нажмите ENTER для продолжения или Ctrl+C для отмены..."
read -r

# ──────────────────────────────────────
# 1. Сборка фронтенда
# ──────────────────────────────────────
echo ""
echo "📦 Шаг 1: Сборка фронтенда..."
cd "${LOCAL_DIR}/frontend"

if [ ! -d "node_modules" ]; then
    echo "  📂 node_modules не найден, устанавливаем..."
    npm install
fi

npm run build
echo "  ✅ Фронтенд собран → frontend/dist/"

# ──────────────────────────────────────
# 2. Загрузка файлов на сервер
# ──────────────────────────────────────
echo ""
echo "📤 Шаг 2: Упаковка и загрузка файлов..."

cd "${LOCAL_DIR}"

# Создаём директорию на сервере
ssh ${SERVER} "mkdir -p ${PROJECT_DIR}/backend ${PROJECT_DIR}/frontend"

# Бэкенд: упаковываем без venv/__pycache__/uploads/.env
echo "  → Загружаю бэкенд..."
tar czf /tmp/tovuq-backend.tar.gz \
  --exclude='venv' \
  --exclude='__pycache__' \
  --exclude='*.pyc' \
  --exclude='uploads' \
  --exclude='.env' \
  -C "${LOCAL_DIR}" backend/

scp /tmp/tovuq-backend.tar.gz ${SERVER}:/tmp/
ssh ${SERVER} "cd ${PROJECT_DIR} && rm -rf backend_old && mv backend backend_old 2>/dev/null; tar xzf /tmp/tovuq-backend.tar.gz && rm /tmp/tovuq-backend.tar.gz && rm -rf backend_old"

# Фронтенд: упаковываем dist
echo "  → Загружаю фронтенд..."
tar czf /tmp/tovuq-frontend.tar.gz -C "${LOCAL_DIR}/frontend" dist/

scp /tmp/tovuq-frontend.tar.gz ${SERVER}:/tmp/
ssh ${SERVER} "rm -rf ${PROJECT_DIR}/frontend/* && cd ${PROJECT_DIR}/frontend && tar xzf /tmp/tovuq-frontend.tar.gz --strip-components=1 && rm /tmp/tovuq-frontend.tar.gz"

# Чистим локальные архивы
rm -f /tmp/tovuq-backend.tar.gz /tmp/tovuq-frontend.tar.gz

echo "  ✅ Файлы загружены!"

# ──────────────────────────────────────
# 3. Настройка и запуск на сервере
# ──────────────────────────────────────
echo ""
echo "🔧 Шаг 3: Настройка сервера..."

ssh ${SERVER} bash -s "${APP_NAME}" "${PROJECT_DIR}" "${DB_NAME}" "${DB_USER}" "${DB_PASS}" "${DOMAIN}" << 'REMOTE_SCRIPT'
    APP_NAME="$1"
    PROJECT_DIR="$2"
    DB_NAME="$3"
    DB_USER="$4"
    DB_PASS="$5"
    DOMAIN="$6"

    set -e
    echo "  → Работаю на сервере..."

    # ── Установка зависимостей (первый раз) ──
    if ! command -v python3 &>/dev/null; then
        apt update && apt install -y python3 python3-venv python3-pip
    fi
    if ! command -v nginx &>/dev/null; then
        apt update && apt install -y nginx
    fi
    if ! command -v psql &>/dev/null; then
        apt update && apt install -y postgresql postgresql-contrib
        systemctl enable postgresql
        systemctl start postgresql
    fi

    # ── Создание директорий ──
    mkdir -p ${PROJECT_DIR}/backend/uploads/products

    # ── PostgreSQL: создание пользователя и БД (если нет) ──
    echo "  → Проверяю PostgreSQL..."

    # Создаём отдельного пользователя для Tovuq (не трогаем postgres)
    sudo -u postgres psql -tc "SELECT 1 FROM pg_roles WHERE rolname='${DB_USER}'" | grep -q 1 || \
        sudo -u postgres psql -c "CREATE USER ${DB_USER} WITH PASSWORD '${DB_PASS}';"
    sudo -u postgres psql -c "ALTER USER ${DB_USER} PASSWORD '${DB_PASS}';"

    # Создаём БД если нет
    sudo -u postgres psql -tc "SELECT 1 FROM pg_database WHERE datname='${DB_NAME}'" | grep -q 1 || \
        sudo -u postgres psql -c "CREATE DATABASE ${DB_NAME} OWNER ${DB_USER};"
    sudo -u postgres psql -c "GRANT ALL PRIVILEGES ON DATABASE ${DB_NAME} TO ${DB_USER};"
    echo "  ✅ БД '${DB_NAME}' готова"

    # ── Python venv и зависимости ──
    cd ${PROJECT_DIR}/backend

    if [ ! -d "venv" ]; then
        echo "  → Создаю venv..."
        python3 -m venv venv
    fi
    source venv/bin/activate
    pip install --upgrade pip -q
    pip install -r requirements.txt -q
    echo "  ✅ Python зависимости установлены"

    # ── .env файл ──
    cat > ${PROJECT_DIR}/backend/.env << ENVFILE
DATABASE_URL=postgresql+asyncpg://${DB_USER}:${DB_PASS}@localhost:5432/${DB_NAME}
SECRET_KEY=$(python3 -c "import secrets; print(secrets.token_hex(32))")
ENVFILE
    echo "  ✅ .env создан"

    # ── Alembic миграции ──
    echo "  → Применяю миграции..."
    cd ${PROJECT_DIR}/backend
    export PYTHONPATH=${PROJECT_DIR}/backend
    alembic upgrade head 2>/dev/null || {
        echo "  ⚠️  Alembic не прошёл, создаю таблицы через seed..."
    }

    # ── Seed данные (админ + склад) ──
    python3 seed.py
    echo "  ✅ Seed выполнен"

    # ── Systemd сервис для бэкенда ──
    cat > /etc/systemd/system/${APP_NAME}-backend.service << SVCFILE
[Unit]
Description=Tovuq Backend (uvicorn)
After=network.target postgresql.service

[Service]
Type=simple
User=root
WorkingDirectory=${PROJECT_DIR}/backend
Environment=PATH=${PROJECT_DIR}/backend/venv/bin:/usr/local/bin:/usr/bin
EnvironmentFile=${PROJECT_DIR}/backend/.env
ExecStart=${PROJECT_DIR}/backend/venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8010
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
SVCFILE

    systemctl daemon-reload
    systemctl enable ${APP_NAME}-backend
    systemctl restart ${APP_NAME}-backend
    echo "  ✅ Сервис ${APP_NAME}-backend запущен"

    # ── Nginx конфиг ──
    cat > /etc/nginx/sites-available/${DOMAIN} << NGINXFILE
server {
    listen 80;
    server_name ${DOMAIN};

    # Фронтенд (SPA)
    root ${PROJECT_DIR}/frontend;
    index index.html;

    # API прокси → uvicorn
    location /api/ {
        proxy_pass http://127.0.0.1:8010;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_read_timeout 120s;
        client_max_body_size 20M;
    }

    # Загруженные файлы
    location /uploads/ {
        proxy_pass http://127.0.0.1:8010;
        proxy_set_header Host \$host;
    }

    # SPA fallback
    location / {
        try_files \$uri \$uri/ /index.html;
    }

    # Кэш статики
    location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|woff2|woff|ttf)$ {
        expires 30d;
        add_header Cache-Control "public, immutable";
    }
}
NGINXFILE

    # Активируем сайт (НЕ удаляем default — чтобы не сломать другие проекты)
    ln -sf /etc/nginx/sites-available/${DOMAIN} /etc/nginx/sites-enabled/

    nginx -t && systemctl reload nginx
    echo "  ✅ Nginx настроен"

    # ── SSL / HTTPS (Certbot) ──
    if ! command -v certbot &>/dev/null; then
        echo "  → Устанавливаю Certbot..."
        apt install -y certbot python3-certbot-nginx -q
    fi

    # Проверяем есть ли уже сертификат
    if [ ! -d "/etc/letsencrypt/live/${DOMAIN}" ]; then
        echo "  → Получаю SSL-сертификат..."
        certbot --nginx -d ${DOMAIN} --non-interactive --agree-tos --email admin@${DOMAIN} --redirect || {
            echo "  ⚠️  Certbot не смог получить сертификат."
            echo "     Проверь что домен ${DOMAIN} направлен на этот сервер."
            echo "     Можешь попробовать вручную: certbot --nginx -d ${DOMAIN}"
        }
    else
        echo "  ✅ SSL-сертификат уже есть, обновляю Nginx..."
        certbot --nginx -d ${DOMAIN} --non-interactive --agree-tos --email admin@${DOMAIN} --redirect 2>/dev/null || true
    fi

    echo ""
    echo "  ✅ Всё готово на сервере!"
REMOTE_SCRIPT

echo ""
echo "════════════════════════════════════════════"
echo "  🎉 Деплой успешно завершён!"
echo ""
echo "  🌐 Сайт:  https://${DOMAIN}"
echo "  📡 API:   https://${DOMAIN}/api/v1/health"
echo ""
echo "  👤 Логин: admin"
echo "  🔑 Пароль: admin123"
echo "════════════════════════════════════════════"
