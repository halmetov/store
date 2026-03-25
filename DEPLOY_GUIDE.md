# 🚀 Руководство по деплою Tovuq

## Требования

### На твоём компьютере (Windows):
- **Git Bash** (ставится вместе с Git for Windows)
- **Node.js** 18+ (для сборки фронтенда)
- **SSH-ключ** настроенный для подключения к серверу

### На сервере (VPS Ubuntu 20.04+):
- Минимум 1 ГБ RAM
- Доступ по SSH (root)
- Домен направлен на IP сервера

---

## Пошаговая инструкция

### 1. Настрой SSH-ключ (если ещё нет)

Открой **Git Bash** и выполни:

```bash
# Генерация SSH-ключа (нажми Enter на все вопросы)
ssh-keygen -t ed25519 -C "bahti@tovuq"

# Копируй ключ на сервер
ssh-copy-id root@185.129.48.250

# Проверь подключение (должно пустить без пароля)
ssh root@185.129.48.250
```

### 2. Настрой домен

В DNS панели своего домена `inbrain.kz` добавь **A-запись**:

| Тип | Имя     | Значение        |
|-----|---------|-----------------|
| A   | store   | 185.129.48.250  |

### 3. Отредактируй deploy.sh

Открой `deploy.sh` в корне проекта и измени параметры если нужно:

```bash
SERVER="root@185.129.48.250"     # IP твоего сервера
DOMAIN="store.inbrain.kz"        # Твой домен
DB_PASS="123"       # Пароль для PostgreSQL
```

### 4. Запусти деплой

Открой **Git Bash**, перейди в папку проекта и запусти:

```bash
# Перейди в папку проекта
cd /c/Users/bahti/OneDrive/Desktop/Tovuq

# Сделай скрипт исполняемым
chmod +x deploy.sh

# Запусти деплой
./deploy.sh
```

Скрипт автоматически:
1. ✅ Соберёт фронтенд (`npm run build`)
2. ✅ Загрузит файлы на сервер через `rsync`
3. ✅ Установит PostgreSQL, Python, Nginx
4. ✅ Создаст базу данных `tovuq`
5. ✅ Запустит миграции (alembic) + создаст админа
6. ✅ Настроит systemd-сервис для бэкенда
7. ✅ Настроит Nginx (проксирование API)

### 5. Подключи HTTPS (SSL)

После деплоя подключись к серверу и выполни:

```bash
ssh root@185.129.48.250

# Установи Certbot
apt install certbot python3-certbot-nginx -y

# Получи SSL-сертификат
certbot --nginx -d store.inbrain.kz

# Проверь автообновление
certbot renew --dry-run
```

---

## После деплоя

| Что                   | Где                                  |
|-----------------------|--------------------------------------|
| 🌐 Сайт              | https://store.inbrain.kz             |
| 📡 API Health         | https://store.inbrain.kz/api/v1/health |
| 👤 Логин              | `admin`                              |
| 🔑 Пароль             | `admin123`                           |

---

## Повторный деплой (обновление)

При обновлении кода просто запусти скрипт снова:

```bash
cd /c/Users/bahti/OneDrive/Desktop/Tovuq
./deploy.sh
```

Данные в БД **не удаляются** — скрипт обновляет только код.

---

## Полезные команды (на сервере)

```bash
# Подключиться к серверу
ssh root@185.129.48.250

# Логи бэкенда (в реальном времени)
journalctl -u tovuq-backend -f

# Перезапустить бэкенд
systemctl restart tovuq-backend

# Статус бэкенда
systemctl status tovuq-backend

# Перезапустить Nginx
systemctl reload nginx

# Подключиться к БД
sudo -u postgres psql tovuq

# Очистить БД полностью и пересоздать
cd /home/store/backend
source venv/bin/activate
python3 reset_db.py
alembic upgrade head
python3 seed.py
systemctl restart tovuq-backend
```

---

## Решение проблем

### Ошибка `rsync: command not found`
В Git Bash rsync уже есть. Если нет — установи через [MSYS2](https://www.msys2.org/).

### Ошибка `Permission denied (publickey)`
SSH-ключ не настроен. Выполни шаг 1.

### Сайт показывает «502 Bad Gateway»
Бэкенд упал. Проверь логи:
```bash
journalctl -u tovuq-backend -n 50
```

### БД не создаётся
Проверь что PostgreSQL работает:
```bash
systemctl status postgresql
```
