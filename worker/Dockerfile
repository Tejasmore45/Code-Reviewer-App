FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY worker.js ./
COPY lib ./lib
COPY models ./models
COPY services ./services
ENV NODE_ENV=production
CMD ["node", "worker.js"]
