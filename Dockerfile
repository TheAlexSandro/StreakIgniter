FROM node:22-bookworm-slim

ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright \
    HEADLESS=1 \
    DATA_DIR=/app/data

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm install

RUN npx playwright install --with-deps chromium \
    && chmod -R a+rX /ms-playwright \
    && rm -rf /var/lib/apt/lists/*

COPY tsconfig.json ./
COPY src ./src

RUN mkdir -p /app/data && chown -R node:node /app/data

USER node

CMD ["node_modules/.bin/tsx", "src/index.ts"]