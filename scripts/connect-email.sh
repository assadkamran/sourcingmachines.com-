#!/usr/bin/env bash
# Saves the Brevo login for the live site's account emails, after one test email.
# Run as root, in your own terminal: the key is asked for and not shown.
# It does not change the live site. scripts/preview-database.sh does that.
set -euo pipefail
umask 077
home=/opt/sourcingmachines-preview-db
[ -d "$home" ] || { echo "Run scripts/preview-database.sh first." >&2; exit 1; }

read -rp "SMTP login shown by Brevo: " SMTP_USER
read -rsp "SMTP key (not shown while you paste): " SMTP_KEY
echo
SMTP_KEY="${SMTP_KEY//[[:space:]]/}"
case "$SMTP_KEY" in
  "") echo "No key was received. Paste it again." >&2; exit 1 ;;
  xkeysib-*) echo "This is an API key. Create an SMTP key on the SMTP tab in Brevo." >&2; exit 1 ;;
  xsmtpsib-*) echo "Key received: ${#SMTP_KEY} characters, starts like an SMTP key." ;;
  *) echo "Key received: ${#SMTP_KEY} characters, but it does not start with xsmtpsib- as Brevo SMTP keys usually do." ;;
esac
read -rp "Sender address, such as no-reply@sourcingmachines.com: " SMTP_SENDER
read -rp "Send a test email to: " recipient

address='^[A-Za-z0-9._+-]+@[A-Za-z0-9.-]+$'
for value in "$SMTP_USER" "$SMTP_SENDER" "$recipient"; do
  [[ "$value" =~ $address ]] || { echo "Not an email address: $value" >&2; exit 1; }
done
[[ "$SMTP_KEY" =~ ^[A-Za-z0-9_-]+$ ]] || { echo "The key has unexpected characters." >&2; exit 1; }

export SMTP_USER SMTP_KEY SMTP_SENDER
RECIPIENT="$recipient" python3 - <<'PY' || { echo "Nothing was saved." >&2; exit 1; }
import os, smtplib, ssl, sys
from email.message import EmailMessage

message = EmailMessage()
message["From"] = f"SourcingMachines <{os.environ['SMTP_SENDER']}>"
message["To"] = os.environ["RECIPIENT"]
message["Subject"] = "SourcingMachines test email"
message.set_content("The email service of SourcingMachines works.")
try:
    with smtplib.SMTP("smtp-relay.brevo.com", 587, timeout=20) as server:
        server.starttls(context=ssl.create_default_context())
        server.login(os.environ["SMTP_USER"], os.environ["SMTP_KEY"])
        server.send_message(message)
except smtplib.SMTPAuthenticationError as error:
    reply = error.smtp_error.decode(errors="replace") if isinstance(error.smtp_error, bytes) else error.smtp_error
    sys.exit(f"Brevo refused the login. Its answer: {error.smtp_code} {reply}")
except (smtplib.SMTPException, OSError) as error:
    sys.exit(f"The email was not sent: {error}")
PY

printf 'SMTP_USER=%s\nSMTP_KEY=%s\nSMTP_SENDER=%s\n' "$SMTP_USER" "$SMTP_KEY" "$SMTP_SENDER" >"$home/smtp.env"
echo "Brevo accepted the test email. Check that it arrived, also in the spam folder."
echo "The login is saved in $home/smtp.env, readable by root only."
