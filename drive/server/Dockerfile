FROM node:24-alpine

ENV NODE_ENV=production
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force

COPY src ./src
RUN mkdir data && chown node:node data

USER node
EXPOSE 4030
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1:4030/health || exit 1
CMD ["node", "src/index.js"]
