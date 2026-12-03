# ---- Stage 1: build the React app ----
FROM node:20-alpine AS client-build
WORKDIR /app/client
COPY client/package*.json ./
RUN npm ci
COPY client/ ./
RUN npm run build

# ---- Stage 2: production image (Express serves API + built React files) ----
FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
# Cloud Run injects PORT at runtime; 8080 is the default when running the image elsewhere
ENV PORT=8080
COPY server/package*.json ./server/
RUN npm ci --omit=dev --prefix server && npm cache clean --force
COPY server/ ./server/
COPY --from=client-build /app/client/dist ./client/dist

# Run as the unprivileged user that ships with the node image instead of root
USER node

EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server/server.js"]
