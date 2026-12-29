ARG NODE_BASE=docker.io/library/node@sha256:16d364eebf6b62da439dc993d9b80940c78b0ca38438452f011ab9a25c752644
FROM ${NODE_BASE}
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund && npm cache clean --force
COPY events.mjs dispatch.mjs queue-submit.mjs ./
COPY queue/ ./queue/
RUN chmod 0555 dispatch.mjs queue-submit.mjs && install -d -o 1000 -g 1000 -m 0700 /data
USER 1000:1000
ENTRYPOINT ["node", "events.mjs"]
