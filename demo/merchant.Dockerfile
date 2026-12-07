FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production
COPY server server
USER node
EXPOSE 4000
CMD ["node", "server/merchant.mjs"]
