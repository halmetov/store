# Tovuq — Система управления складом и продажами

Полноценное MVP для управления холодным складом (замороженные товары: курица, сыр, молочка и т.д.) с мобильным интерфейсом для водителей-продавцов.

## Технологии

| Слой       | Технология                   |
|------------|------------------------------|
| Backend    | FastAPI + SQLAlchemy 2.0 async |
| БД         | PostgreSQL 15                |
| Миграции   | Alembic                      |
| Auth       | JWT (access + refresh)        |
| Frontend   | React 18 + TypeScript + Vite |
| Состояние  | Zustand                      |
| Стили      | Vanilla CSS (mobile-first)   |

## Быстрый старт

### 1. Docker Compose (рекомендуется)

```bash
docker-compose up --build
```

- **Frontend:** http://localhost:5173
- **Backend API:** http://localhost:8000
- **API Docs:** http://localhost:8000/docs

### 2. Локально (без Docker)

#### Postgres

Установите и запустите PostgreSQL. Создайте БД `tovuq`:
```sql
CREATE DATABASE tovuq;
```

#### Backend

```bash
cd backend
python -m venv venv
venv\Scripts\activate    # Windows
pip install -r requirements.txt

# Настройте .env
# DATABASE_URL=postgresql+asyncpg://postgres:postgres@localhost:5432/tovuq

# Создать таблицы и начальные данные
python seed.py

# Запуск
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

#### Frontend

```bash
cd frontend
npm install
npm run dev
```

### 3. Начальные данные (seed)

При запуске `python seed.py` создаётся:
- **Админ:** логин `admin`, пароль `admin123`
- **Главный склад:** "Главный склад"

## Роли и доступ

| Роль     | Доступ                                                              |
|----------|---------------------------------------------------------------------|
| Admin    | Всё + отчёты + управление пользователями                           |
| Manager  | Склад, приход, отгрузка, заказы, справочники                       |
| Driver   | Продажа, свои товары, возврат, история, просмотр главного склада   |

## Структура

```
Tovuq/
├── backend/
│   ├── app/
│   │   ├── api/v1/          # 15 маршрутных файлов
│   │   ├── core/            # config, security, deps, constants
│   │   ├── db/              # session, base
│   │   ├── models/          # 16 моделей
│   │   ├── schemas/         # Pydantic схемы
│   │   ├── services/        # inventory, documents, reports
│   │   └── utils/           # validators, pagination
│   ├── migrations/          # Alembic
│   ├── seed.py              # Начальные данные
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── api/             # Axios client
│   │   ├── components/      # Layout
│   │   ├── pages/           # 18 страниц
│   │   ├── store/           # Zustand (auth, cart)
│   │   └── types/           # TypeScript типы
│   └── package.json
└── docker-compose.yml
```

## API

Все эндпоинты доступны через Swagger: http://localhost:8000/docs

### Основные эндпоинты

- `POST /api/v1/auth/login` — авторизация
- `GET /api/v1/stock/main` — остатки на складе
- `POST /api/v1/receipts` → `POST /receipts/{id}/confirm` — приход товара
- `POST /api/v1/transfers` → `POST /transfers/{id}/confirm` — отгрузка водителю
- `POST /api/v1/sales` → `POST /sales/{id}/confirm` — продажа
- `POST /api/v1/returns` → `POST /returns/{id}/confirm` — возврат на склад
