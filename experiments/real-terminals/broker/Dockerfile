FROM node:24-alpine
WORKDIR /srv
COPY *.mjs ./
ENV NODE_ENV=production
EXPOSE 8788
# Docker socket grants host-level control: restrict this broker to a dedicated local sandbox worker host.
CMD ["node", "server.mjs"]

