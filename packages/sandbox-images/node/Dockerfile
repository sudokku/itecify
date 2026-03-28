FROM node:22-slim

WORKDIR /app

# 'node' user (uid 1000) is built into official node images
RUN chown -R node:node /app

USER node

CMD ["node", "index.js"]
