FROM node:22-slim

WORKDIR /app

# Install dev tooling globally (per D-07: unpinned for freshness)
RUN npm install -g typescript tsx nodemon

# 'node' user (uid 1000) is built into official node images
RUN chown -R node:node /app

USER node

CMD ["bash"]
