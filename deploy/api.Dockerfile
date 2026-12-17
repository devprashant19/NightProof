FROM node:22-bookworm-slim AS builder
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY omega.agent.json omega.workflow.json omega.eval.json omega.simulation.json omega.optimize.json ./
COPY packages ./packages
COPY ml ./ml
RUN npm ci --ignore-scripts
RUN npm run build --workspace=@nightproof/core \
 && npm run build --workspace=@nightproof/reachability \
 && npm run build --workspace=@nightproof/agents \
 && npm run build --workspace=@nightproof/proof-kernel \
 && npm run build --workspace=@nightproof/handover \
 && npm run build --workspace=@nightproof/api

FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates && rm -rf /var/lib/apt/lists/*
RUN groupadd -g 10001 nightproof && useradd -u 10001 -g nightproof -m nightproof
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages ./packages
COPY --from=builder /app/scripts ./scripts
COPY --from=builder /app/.tirion ./.tirion
COPY --from=builder /app/ml ./ml
COPY --from=builder /app/omega.*.json ./
USER 10001
EXPOSE 4000
CMD ["node", "--no-warnings", "packages/api/dist/index.js"]
