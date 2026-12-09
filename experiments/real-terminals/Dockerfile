# LOCAL-ONLY proof of concept. Never expose ttyd directly to the public Internet.
FROM hashicorp/terraform:1.17.2 AS terraform
FROM ubuntu:24.04
ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update && apt-get install -y --no-install-recommends \
    ttyd bash bash-completion coreutils findutils grep sed gawk less \
    curl wget git jq python3 nano vim-tiny procps iproute2 ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --gid 10001 lab \
    && useradd --uid 10001 --gid 10001 --create-home --shell /bin/bash lab \
    && mkdir -p /workspace /opt/examples \
    && chown 10001:10001 /workspace
COPY --from=terraform /bin/terraform /usr/local/bin/terraform
COPY terraform-example/main.tf /opt/examples/main.tf
COPY entrypoint.sh /usr/local/bin/lab-entrypoint
RUN chmod 0755 /usr/local/bin/lab-entrypoint
ENV HOME=/workspace
WORKDIR /workspace
USER 10001:10001
EXPOSE 7681
ENTRYPOINT ["/usr/local/bin/lab-entrypoint"]
