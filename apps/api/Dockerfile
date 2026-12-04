FROM node:26.13.1-bookworm-slim

RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production
WORKDIR /workspace

COPY package.json ./
COPY apps/api/package.json apps/api/package.json

RUN npm install --include=dev

COPY . .

RUN npm run prisma:generate --workspace=@ponte-servicos/api \
    && npm run build --workspace=@ponte-servicos/api

EXPOSE 3001

CMD ["npm", "run", "start:prod", "--workspace=@ponte-servicos/api"]
