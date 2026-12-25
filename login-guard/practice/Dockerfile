# A small Linux server to try the login guard on. Not for real use.
# Build it from the login-guard folder: docker build -t envault-practice -f practice/Dockerfile .
FROM debian:bookworm-slim
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssh-server curl ca-certificates procps cron \
  && rm -rf /var/lib/apt/lists/* \
  && mkdir -p /run/sshd \
  && groupadd envault \
  && useradd --create-home --shell /bin/bash --groups envault priya \
  && useradd --create-home --shell /bin/bash --groups envault rahul \
  && useradd --create-home --shell /bin/bash admin
COPY envault-guard sshd.conf envault-guard.service envault-guard.timer install.sh practice/start.sh /guard/
CMD ["bash", "/guard/start.sh"]
