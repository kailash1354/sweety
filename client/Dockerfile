# Sweety client image.
#
# A small Node image: install the dependencies, build the Next.js app,
# then serve it. NEXT_PUBLIC_API_URL is baked in at build time (that is
# how Next.js works — public variables are inlined into the pages), so
# the compose file passes it as a build argument.
FROM node:20-alpine

WORKDIR /app

# Install dependencies first (a separate step, so Docker caches it).
COPY package.json package-lock.json ./
RUN npm ci

# Then the source, and build it.
COPY next.config.js tsconfig.json ./
COPY app ./app
COPY components ./components
COPY lib ./lib

# The API address, baked into the pages at build time. The compose file
# sets this to http://localhost:5000/api (the server, on the host).
ARG NEXT_PUBLIC_API_URL=http://localhost:5000/api
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL

RUN npm run build

EXPOSE 3000

CMD ["npm", "start"]
