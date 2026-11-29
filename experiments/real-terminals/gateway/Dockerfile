FROM node:24-alpine
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund && npm cache clean --force
COPY server.mjs broker-client.mjs cloudflare-access.mjs ./
USER node
ENV NODE_ENV=production
EXPOSE 8787
CMD ["node", "server.mjs"]
