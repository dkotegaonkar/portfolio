# Gateway container.
#
# Built as a Dockerfile rather than left to a platform's auto-detection: this
# is a pnpm workspace-less package with a Nest build step, and auto-detection
# tends to either miss the build or ship node_modules with devDependencies.
#
# The gateway holds a WebSocket open per visitor, so it CANNOT run on Vercel or
# any serverless function runtime. It needs a long-lived process — Railway,
# Render, Fly.io, or a plain VM.

FROM node:22-slim AS build
WORKDIR /app

RUN corepack enable

# Dependencies first so a source-only change does not reinstall them.
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

COPY tsconfig*.json nest-cli.json ./
COPY src ./src
RUN pnpm run build

# Drop devDependencies from the layer that ships.
RUN pnpm prune --prod


FROM node:22-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production

# Unprivileged: the image already provides `node`.
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/package.json ./package.json
USER node

# Informational only; the platform injects the real PORT and main.ts reads it.
EXPOSE 8080

CMD ["node", "dist/main"]
