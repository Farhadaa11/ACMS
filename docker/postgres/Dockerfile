FROM public.ecr.aws/docker/library/postgres:16-bookworm
RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl \
    && rm -rf /var/lib/apt/lists/*
COPY docker/postgres/docker-entrypoint-ssl.sh /usr/local/bin/acms-postgres-entrypoint.sh
RUN chmod 0755 /usr/local/bin/acms-postgres-entrypoint.sh
ENTRYPOINT ["/usr/local/bin/acms-postgres-entrypoint.sh"]
CMD ["postgres", "-c", "ssl=on", "-c", "ssl_cert_file=/var/lib/postgresql/tls/server.crt", "-c", "ssl_key_file=/var/lib/postgresql/tls/server.key"]
