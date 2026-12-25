"""Writes the live site's Supabase settings from the development ones.

Usage: python3 scripts/preview-config.py TARGET
With SMTP_USER and SMTP_SENDER set (by scripts/connect-email.sh), emails go through
Brevo. The key itself is never written here: Supabase reads it from SMTP_KEY.
"""
import json
import os
import re
import sys

text = open("supabase/config.jsonc").read()


def change(old, new):
    global text
    if text.count(old) != 1:
        sys.exit(f"Expected exactly one: {old}")
    text = text.replace(old, new)


change('"project_id": "sourcingmachines"', '"project_id": "sourcingmachines-preview"')
# Links in emails start with this address.
change('"site_url": "http://localhost:3400"', '"site_url": "https://sourcingmachines.com",\n    "jwt_secret": "env(PREVIEW_JWT_SECRET)",\n    "publishable_key": "env(PREVIEW_PUBLISHABLE_KEY)",\n    "secret_key": "env(PREVIEW_SECRET_KEY)"')
change('"additional_redirect_urls": ["http://127.0.0.1:3400"]', '"additional_redirect_urls": []')
# Open only when scripts/preview-database.sh says so and emails can confirm the address.
if os.environ.get("SIGN_UP_OPEN") != "true" or not os.environ.get("SMTP_USER"):
    change('"enable_signup": true', '"enable_signup": false')
for port in (54320, 54321, 54322, 54323, 54324, 54327, 54329):
    text = re.sub(rf'^(\s*"[a-z_]*port": ){port}\b', rf"\g<1>{port + 1000}", text, flags=re.M)
text = text.replace('"inspector_port": 8083', '"inspector_port": 8093')
for part in ("realtime", "studio", "local_smtp", "edge_runtime", "analytics"):
    text, n = re.subn(rf'(\n  "{part}": \{{\n(?:\s*//.*\n)*\s*"enabled": )true', r"\1false", text)
    if n != 1:
        sys.exit(f"Could not switch off {part}")

if os.environ.get("SMTP_USER"):
    smtp = {
        "enabled": True,
        "host": "smtp-relay.brevo.com",
        "port": 587,
        "user": os.environ["SMTP_USER"],
        "pass": "env(SMTP_KEY)",
        "admin_email": os.environ["SMTP_SENDER"],
        "sender_name": "SourcingMachines",
    }
    change('      "max_frequency": "1s",', f'      "max_frequency": "60s",\n      "smtp": {json.dumps(smtp)},')
    # For the whole site. The development value of 2 would stop the third person.
    change('"email_sent": 2,', '"email_sent": 30,')

open(sys.argv[1], "w").write(text)
