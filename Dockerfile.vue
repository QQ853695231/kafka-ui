# Docker image serving BOTH frontends from one application:
#   - legacy React UI:          /            (baked into the jar as before)
#   - new Vue 3 + Element UI:   /new-ui/     (static assets copied below)
#
# This Dockerfile does NOT build anything inside the image: the fat jar and
# both static bundles are prebuilt on the host (natively, no emulation), so
# per-architecture images differ only in the base image layer. Build for a
# target platform with:
#   docker buildx build --platform linux/amd64  -f Dockerfile.vue -t <image>:amd64 .
#   docker buildx build --platform linux/arm64  -f Dockerfile.vue -t <image>:arm64 .
# (no RUN steps are executed per-platform, so QEMU is not required)

ARG BASE_IMAGE=azul-zulu:25.38-25.0.5.1-jre-headless-alpine3.23@sha256:668eb9149588e2b0321fac071c254626087c7d373f574d395954cfa6d4aa50db

FROM ${BASE_IMAGE}

RUN apk upgrade --no-cache
RUN apk add --no-cache \
    # snappy codec
    gcompat \
    # configuring timezones
    tzdata
RUN addgroup -S kafkaui && adduser -S kafkaui -G kafkaui

# folder for dynamic config usage (certificates uploads, etc)
RUN mkdir /etc/kafkaui/ \
    && mkdir -p /app/new-ui-static \
    && chown kafkaui /etc/kafkaui /app/new-ui-static

USER kafkaui

ARG JAR_FILE
COPY $JAR_FILE "/api.jar"
ARG NEW_UI_STATIC_DIR=frontend-vue/build/vite/static/
COPY ${NEW_UI_STATIC_DIR}/ "/app/new-ui-static/"

ENV JAVA_OPTS=

EXPOSE 8080

# see JmxSslSocketFactory docs to understand why add-opens is needed
CMD java --add-opens java.rmi/javax.rmi.ssl=ALL-UNNAMED  $JAVA_OPTS -jar api.jar