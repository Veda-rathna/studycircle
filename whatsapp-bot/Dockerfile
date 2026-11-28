FROM node:22-alpine AS base
WORKDIR /app
RUN apk add --no-cache git openssl

COPY package.json package-lock.json* ./
RUN npm ci --no-audit --no-fund || npm install --no-audit --no-fund

COPY tsconfig.json ./
COPY src ./src

RUN npm run build
RUN mkdir -p /app/auth_info

EXPOSE 3001
ENV NODE_ENV=production
CMD ["node", "dist/index.js"]
