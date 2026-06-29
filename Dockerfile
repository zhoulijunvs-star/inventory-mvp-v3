FROM node:20-alpine

WORKDIR /app

COPY package.json ./
RUN npm install

COPY server.mjs ./
COPY src ./src
COPY public ./public
COPY sql ./sql

ENV HOST=0.0.0.0
ENV PORT=3000

EXPOSE 3000

CMD ["sh", "-c", "node src/init-schema.mjs && npm start"]
