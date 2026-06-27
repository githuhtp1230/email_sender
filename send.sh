#!/usr/bin/env bash
set -euo pipefail

usage() {
  cat <<'EOF'
Usage:
  ./send.sh --sendgrid [email options]
  ./send.sh --smtp [email options]

Email options (forwarded to Node apps):
  --template=<new-credits|discord-invite>
  --language=<en|vi>         (default: en)
  --only=<email1,email2,...>
  --limit=<number>
  --delay=<milliseconds>
  --dry-run

Examples:
  ./send.sh --sendgrid --template=new-credits --language=en --dry-run
  ./send.sh --smtp --template=new-credits --language=vi --limit=2
  ./send.sh --sendgrid --template=discord-invite --only=someone@gmail.com
EOF
}

if [[ $# -lt 1 ]]; then
  usage
  exit 1
fi

mode="$1"
shift || true

case "$mode" in
  --sendgrid)
    echo "Running SendGrid sender..."
    node app-sendgrid.js "$@"
    ;;
  --smtp)
    echo "Running SMTP sender..."
    node app.js "$@"
    ;;
  -h|--help)
    usage
    ;;
  *)
    echo "Unknown option: $mode"
    echo
    usage
    exit 1
    ;;
esac
