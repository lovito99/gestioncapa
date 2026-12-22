FROM node:24-bookworm-slim AS compilacion
WORKDIR /app
COPY backend/package.json ./
RUN npm install --include=dev --include=optional --no-fund --no-audit
COPY backend/tsconfig.json ./
COPY backend/src ./src
RUN npm run build && npm prune --omit=dev --no-fund --no-audit

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080
COPY --from=compilacion /app/node_modules ./node_modules
COPY --from=compilacion /app/dist ./dist
COPY backend/package.json ./
COPY backend/migraciones ./migraciones
COPY backend/assets ./assets
USER node
EXPOSE 8080
CMD ["node", "dist/server.js"]
