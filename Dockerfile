# Stage 1 — Build frontend
FROM node:22-alpine AS frontend-build
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# Stage 2 — Build backend
FROM node:22-alpine AS backend-build
WORKDIR /app/backend
RUN apk add --no-cache python3 make g++
COPY backend/package*.json ./
RUN npm ci
COPY backend/ ./
RUN npm run build

# Stage 3 — Production runtime
FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3001
ENV DATABASE_PATH=/app/data/relancepro.sqlite

RUN apk add --no-cache python3 make g++
COPY backend/package*.json ./backend/
RUN npm --prefix backend ci --omit=dev && apk del python3 make g++

COPY --from=backend-build /app/backend/dist ./backend/dist
COPY --from=frontend-build /app/frontend/dist ./frontend/dist

RUN mkdir -p /app/data && chown -R node:node /app
USER node

WORKDIR /app/backend
EXPOSE 3001

CMD ["node", "dist/index.js"]
