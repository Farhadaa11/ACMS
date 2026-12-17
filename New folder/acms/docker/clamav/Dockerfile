FROM public.ecr.aws/docker/library/debian:bookworm-slim
ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update \
    && apt-get install -y --no-install-recommends clamav clamav-daemon clamav-freshclam ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && sed -i '/^[[:space:]]*Example[[:space:]]*$/d' /etc/clamav/clamd.conf /etc/clamav/freshclam.conf
COPY docker/clamav/clamd.conf /etc/clamav/clamd.conf
COPY docker/clamav/entrypoint.sh /usr/local/bin/acms-clamav-entrypoint.sh
RUN chmod 0755 /usr/local/bin/acms-clamav-entrypoint.sh \
    && mkdir -p /var/lib/clamav /run/clamav \
    && chown -R clamav:clamav /var/lib/clamav /run/clamav
EXPOSE 3310
HEALTHCHECK --interval=30s --timeout=10s --start-period=5m --retries=10 \
  CMD clamdscan --ping=1 --host=127.0.0.1 || exit 1
ENTRYPOINT ["/usr/local/bin/acms-clamav-entrypoint.sh"]
