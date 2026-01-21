# --- STAGE 1: Install dependencies ---
FROM node:lts-alpine AS deps
WORKDIR /app

# Копируем только файлы манифестов
COPY package*.json ./
# Устанавливаем все зависимости (включая dev для компиляции)
RUN npm ci

# --- STAGE 2: Build the application ---
FROM node:lts-alpine AS builder
WORKDIR /app

# Копируем зависимости из первого этапа
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Собираем NestJS приложение
RUN npm run build

# Удаляем devDependencies, оставляя только необходимое для продакшена
RUN npm prune --production

# --- STAGE 3: Production Image ---
FROM node:lts-alpine AS runner
WORKDIR /app

# Устанавливаем переменную окружения
ENV NODE_ENV=production

# Копируем только необходимые файлы из builder
COPY --from=builder /app/package*.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist

# Создаем непривилегированного пользователя для безопасности
RUN addgroup -S nestjs && adduser -S nestjs -G nestjs
USER nestjs

# Запуск приложения
# Если нужно запускать миграции при старте: 
CMD ["npm", "run", "start:prod"]