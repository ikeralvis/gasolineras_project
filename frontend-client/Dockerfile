FROM node:25-slim AS build
WORKDIR /app

# pnpm fijado: debe coincidir con "packageManager" de package.json y con lockfile
RUN npm install -g pnpm@12.29.0

# Build args para variables de entorno de Vite
ARG VITE_API_BASE_URL
ARG VITE_VOICE_WS_URL
ARG VITE_VOICE_WS_ENABLED
ARG VITE_GOOGLE_CLIENT_ID
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
ENV VITE_VOICE_WS_URL=$VITE_VOICE_WS_URL
ENV VITE_VOICE_WS_ENABLED=$VITE_VOICE_WS_ENABLED
ENV VITE_GOOGLE_CLIENT_ID=$VITE_GOOGLE_CLIENT_ID

# Copiar archivos de dependencias
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./

# Instalar dependencias con lockfile fijo (reproducible)
RUN pnpm install --frozen-lockfile

# Copiar código fuente y construir
COPY . .
RUN pnpm run build

FROM nginxinc/nginx-unprivileged:1.28-alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY security-headers.conf /etc/nginx/snippets/security-headers.conf

EXPOSE 8080
CMD ["nginx","-g","daemon off;"]
