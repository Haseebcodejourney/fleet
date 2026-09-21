"""One-off VPS deploy via SSH. Password from ATONDA_SSH_PASS env var only."""
import os
import sys

import paramiko

HOST = "13.140.190.204"
USER = "root"
PASSWORD = os.environ.get("ATONDA_SSH_PASS")
if not PASSWORD:
    sys.exit("Set ATONDA_SSH_PASS environment variable.")

COMMANDS = """
set -e
export DEBIAN_FRONTEND=noninteractive
APP_DIR=/var/www/atondafleet
BRANCH=feature/frontend
REPO=https://github.com/Tkapesa/fleet.git

if ! command -v node >/dev/null 2>&1; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs git
fi

if [ ! -d "$APP_DIR/.git" ]; then
  git clone --branch "$BRANCH" "$REPO" "$APP_DIR"
else
  cd "$APP_DIR"
  git fetch origin
  git checkout "$BRANCH"
  git pull --ff-only origin "$BRANCH"
fi

bash "$APP_DIR/scripts/deploy-vps.sh"

cp "$APP_DIR/deploy/nginx/atondafleet.com.conf" /etc/nginx/sites-available/atondafleet.com
ln -sf /etc/nginx/sites-available/atondafleet.com /etc/nginx/sites-enabled/atondafleet.com
nginx -t
systemctl reload nginx

echo '--- DEPLOY OK ---'
echo "Frontend: $APP_DIR/frontend/dist"
ls -la "$APP_DIR/frontend/dist/index.html"
curl -sI -H 'Host: atondafleet.com' http://127.0.0.1/ | head -5
"""


def main() -> int:
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(HOST, username=USER, password=PASSWORD, timeout=30, look_for_keys=False, allow_agent=False)
    stdin, stdout, stderr = client.exec_command(COMMANDS, get_pty=True, timeout=600)
    out = stdout.read().decode(errors="replace")
    err = stderr.read().decode(errors="replace")
    code = stdout.channel.recv_exit_status()
    client.close()
    sys.stdout.buffer.write(out.encode("utf-8", errors="replace"))
    sys.stdout.buffer.write(b"\n")
    if err.strip():
        sys.stderr.buffer.write(err.encode("utf-8", errors="replace"))
        sys.stderr.buffer.write(b"\n")
    return code


if __name__ == "__main__":
    raise SystemExit(main())
