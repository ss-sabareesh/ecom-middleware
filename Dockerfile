# PRODUCTION DOCKERFILE
# ---------------------
# This Dockerfile allows to build a Docker image of the NestJS application
# and based on a NodeJS 20 image. The multi-stage mechanism allows to build
# the application in a "builder" stage and then create a lightweight production
# image containing the required dependencies and the JS build files.
# 
# Dockerfile best practices
# https://docs.docker.com/develop/develop-images/dockerfile_best-practices/
# Dockerized NodeJS best practices
# https://github.com/nodejs/docker-node/blob/master/docs/BestPractices.md
# https://www.bretfisher.com/node-docker-good-defaults/
# http://goldbergyoni.com/checklist-best-practice-of-node-js-in-production/

FROM node:20-alpine AS builder

ENV NODE_ENV build

#USER node

WORKDIR /home/node

COPY package*.json ./

# ENV DEBIAN_FRONTEND=noninteractive

RUN npm ci


#RUN npx playwright install-deps
#RUN npx playwright install --with-deps chromium

# Install browsers
#RUN npx puppeteer browsers install chrome

COPY --chown=node:node . .

RUN npx prisma generate \
    && npm run build \
    && npm prune --omit=dev

# ---

FROM node:20-alpine

ENV NODE_ENV production

# ENV DEBIAN_FRONTEND=noninteractive



WORKDIR /home/node
# Update package list and upgrade zlib1g to the latest version

# Install OpenSSL 1.1 for Prisma
# RUN apk add --no-cache openssl1.1

# Set OpenSSL environment variables
ENV OPENSSL_DIR=/usr/lib/ssl
ENV OPENSSL_LIB_DIR=/usr/lib/ssl
ENV OPENSSL_INCLUDE_DIR=/usr/include/openssl

#RUN apt-get install -y minizip=1.1-8+deb12u1 


COPY --from=builder --chown=node:node /home/node/package*.json ./
COPY --from=builder --chown=node:node /home/node/node_modules/ ./node_modules/
COPY --from=builder --chown=node:node /home/node/dist/ ./dist/
COPY --from=builder --chown=node:node /home/node/assets/ ./assets/

RUN apk upgrade --no-cache
# Install necessary tools
RUN apk add --no-cache \
      ca-certificates \
      chromium \
      dbus \
      freetype \
      gnupg \
      harfbuzz \
      nss \
      openssl \
      ttf-freefont \
      tzdata

ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium-browser 

RUN npm install puppeteer@13.5.0     

ENV TZ=Asia/Qatar

CMD ["npm", "run", "start:prod"]