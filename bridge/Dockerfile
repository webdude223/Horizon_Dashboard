FROM node:22-alpine AS card
WORKDIR /card
COPY dashboard/package*.json ./
RUN npm ci --ignore-scripts
COPY dashboard/NutritionSummary.jsx dashboard/nutrition.css dashboard/NutritionCard.jsx dashboard/buildCard.mjs ./
RUN node buildCard.mjs

FROM node:22-alpine
WORKDIR /service
COPY bridge/package*.json ./
RUN npm ci --omit=dev --ignore-scripts && mkdir /data /vault && chown node:node /data /vault && chmod 700 /vault
COPY bridge/*.mjs ./
COPY --from=card /card/dist/nutrition.html ./
USER node
CMD ["node", "server.mjs"]
