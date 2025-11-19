# how to run
# docker build -t binance-futures-monitoring-ui .
# docker run -it -p 8188:80 --rm --name binance-futures-monitoring-ui binance-futures-monitoring-ui


# save the docker image to tar
# docker save -o binance-futures-monitoring-ui.tar binance-futures-monitoring-ui

# copy/transfer the tar to server
# scp binance-futures-monitoring-ui.tar observer_admin@192.168.1.21:~/docker-images

# build stage
FROM node:lts-alpine as build-stage
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
RUN npm run build

FROM nginx:stable-alpine as production-stage
COPY --from=build-stage /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 8008
CMD ["nginx", "-g", "daemon off;"]
