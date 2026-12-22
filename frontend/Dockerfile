FROM node:24-bookworm-slim AS compilacion
WORKDIR /app
COPY frontend/package.json ./
RUN npm install --include=dev --include=optional --no-fund --no-audit
COPY frontend/tsconfig*.json frontend/vite.config.ts frontend/vitest.config.ts frontend/index.html ./
COPY frontend/src ./src
COPY frontend/public ./public
ENV VITE_API_URL=/api VITE_USE_MOCKS=false
RUN npm run build && npm prune --omit=dev --no-fund --no-audit

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
COPY --from=compilacion /app/node_modules ./node_modules
COPY --from=compilacion /app/dist ./dist
COPY frontend/package.json frontend/server.js frontend/servidor.js frontend/vistaCurso.js ./
# El servidor genera las vistas previas de cursos con este módulo de TypeScript.
COPY frontend/src/lib/portadaCategoria.ts ./src/lib/
USER node
EXPOSE 3000
CMD ["node", "server.js"]
