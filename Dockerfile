# build
FROM golang:1.23-alpine AS build
WORKDIR /src
COPY . .
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/pay-hub .

# run
FROM alpine:3.20
RUN apk add --no-cache ca-certificates tzdata && adduser -D -u 10001 app
ENV TZ=Asia/Shanghai
WORKDIR /app
COPY --from=build /out/pay-hub /app/pay-hub
RUN mkdir -p /data && chown -R app:app /data /app
USER app
EXPOSE 9219
VOLUME ["/data"]
ENTRYPOINT ["/app/pay-hub"]
