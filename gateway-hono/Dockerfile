FROM node:24

WORKDIR /app

# Copiar archivos de dependencias
COPY package*.json ./

# Instalar dependencias
RUN npm ci --omit=dev --ignore-scripts

# Copiar código fuente
COPY src ./src

# Exponer puerto del gateway
EXPOSE 8080

# Variables de entorno por defecto
ENV PORT=8080
ENV NODE_ENV=production

# Healthcheck
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD node -e "const p=process.env.PORT||8080;require('http').get('http://localhost:'+p+'/health',(r)=>{process.exit(r.statusCode===200?0:1)})"

# Sin root: la imagen node trae el usuario "node"
USER node

# Iniciar aplicación
CMD ["node", "src/index.js"]
