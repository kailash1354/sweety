# Sweety server image.
#
# A small Node image: install the dependencies, build the TypeScript,
# then run the compiled server. The database and Redis come from the
# compose file, not from this image.
FROM node:20-alpine

WORKDIR /app

# Install dependencies first (a separate step, so Docker caches it and
# rebuilds stay fast when only the source changes). All of them, not
# just production ones: the build step below needs TypeScript.
COPY package.json package-lock.json ./
RUN npm ci

# Then the source, and build it.
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

# The API listens on 5000 by default (PORT in the environment).
EXPOSE 5000

CMD ["node", "dist/index.js"]
