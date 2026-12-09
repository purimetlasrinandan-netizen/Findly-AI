# Stage 1: Build Frontend (React + Vite + Tailwind)
FROM node:22-alpine AS frontend-builder
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# Stage 2: Production Backend + Built Frontend (Same-Origin)
FROM node:22-alpine AS production
WORKDIR /app/backend

ENV NODE_ENV=production
ENV PORT=8080
ENV FRONTEND_DIST_DIR=/app/frontend/dist

COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev

COPY backend/src ./src
COPY --from=frontend-builder /app/frontend/dist /app/frontend/dist

RUN mkdir -p /app/backend/data /app/backend/uploads

EXPOSE 8080

CMD ["node", "src/server.js"]
