FROM node:22-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY mcp-server.js read-tools.js ./
COPY scripts ./scripts
COPY integrations ./integrations

USER node

ENV GEO_API_BASE=https://api.geoadwise.com/api/v1

ENTRYPOINT ["node", "mcp-server.js"]
