FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN npm ci -w @atendefacil/backend --include-workspace-root
COPY tsconfig.base.json ./
COPY backend backend
RUN npm run build -w @atendefacil/backend

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN npm ci -w @atendefacil/backend --omit=dev
COPY --from=build /app/backend/dist backend/dist
COPY backend/prisma backend/prisma
COPY backend/prisma.config.ts backend/
USER node
EXPOSE 3001
CMD ["node", "backend/dist/server.js"]
