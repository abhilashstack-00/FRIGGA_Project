# A small Linux server to try the login guard on. Not for real use.
# Build it from the login-guard folder: docker build -t envbook-practice -f practice/Dockerfile .
FROM debian:bookworm-slim
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssh-server curl ca-certificates procps \
  && rm -rf /var/lib/apt/lists/* \
  && mkdir -p /run/sshd \
  && groupadd envbook \
  && useradd --create-home --shell /bin/bash --groups envbook priya \
  && useradd --create-home --shell /bin/bash --groups envbook rahul \
  && useradd --create-home --shell /bin/bash admin
COPY envbook-guard sshd.conf envbook-guard.service envbook-guard.timer install.sh practice/start.sh /guard/
CMD ["bash", "/guard/start.sh"]
