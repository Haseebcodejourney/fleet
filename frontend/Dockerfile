FROM node:22-alpine AS build

WORKDIR /app
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
ARG VITE_GOOGLE_CLIENT_ID=""
ARG VITE_GOOGLE_MAPS_EMBED_API_KEY=""
ENV VITE_BASE_PATH=/ \
    VITE_API_BASE_URL=/api \
    VITE_GOOGLE_CLIENT_ID=${VITE_GOOGLE_CLIENT_ID} \
    VITE_GOOGLE_MAPS_EMBED_API_KEY=${VITE_GOOGLE_MAPS_EMBED_API_KEY}
RUN npm run build

FROM nginx:alpine
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
