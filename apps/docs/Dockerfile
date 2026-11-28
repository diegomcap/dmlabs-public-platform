# Build estático no CI; nenhuma ferramenta Node no runtime.
 FROM node:24-alpine AS build
 WORKDIR /src
 COPY package*.json ./
 RUN if test -f package-lock.json; then npm ci --no-audit --no-fund; else npm install --no-audit --no-fund; fi
 COPY . .
 RUN npm run build

 FROM nginxinc/nginx-unprivileged:1.29-alpine
 COPY nginx/default.conf /etc/nginx/conf.d/default.conf
 COPY --from=build /src/dist/ /usr/share/nginx/html/
 EXPOSE 8080
