FROM node:24-bookworm-slim AS base
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY --chown=node:node *.js ./
USER node
FROM base AS test
COPY --chown=node:node test ./test
CMD ["npm", "test"]
FROM base AS runtime
EXPOSE 3000
CMD ["node", "server.js"]
