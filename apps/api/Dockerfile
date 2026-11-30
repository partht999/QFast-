# QFast API image. Build from the repository root:
#   docker build -f apps/api/Dockerfile -t qfast-api .
# The container applies pending Prisma migrations, then starts the API.

FROM node:20-bookworm-slim AS build
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/database/package.json packages/database/
COPY packages/shared/package.json packages/shared/
COPY packages/ui/package.json packages/ui/
RUN npm ci --ignore-scripts
COPY packages ./packages
COPY apps/api ./apps/api
RUN npm run db:generate \
 && npm run build --workspace=@qfast/shared \
 && npm run build --workspace=@qfast/api
# Dev dependencies are kept: the Prisma CLI (a devDependency) runs `migrate deploy` at start-up.

FROM node:20-bookworm-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/* \
 && groupadd --system qfast && useradd --system --gid qfast qfast
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/packages/database/prisma ./packages/database/prisma
COPY --from=build /app/packages/shared ./packages/shared
COPY --from=build /app/apps/api/dist ./apps/api/dist
COPY --from=build /app/apps/api/package.json ./apps/api/package.json
USER qfast
EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3001)+'/api/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["sh", "-c", "node node_modules/prisma/build/index.js migrate deploy --schema packages/database/prisma/schema.prisma && node apps/api/dist/main.js"]
