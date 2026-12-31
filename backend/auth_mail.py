"""Account email only. Never retry an ambiguous submission through a second transport."""
import os
import ssl
import smtplib
from email.message import EmailMessage
from html import escape
from pathlib import Path
from time import monotonic
from urllib.parse import urlsplit

import requests
from email_validator import validate_email, EmailNotValidError


LOCAL_KEYS = ("GOOGLE_CLIENT_ID", "BREVO_API_KEY", "BREVO_SENDER_EMAIL",
              "BREVO_SENDER_NAME", "RETAINAI_TEST_EMAIL")
BREVO_URL = "https://api.brevo.com/v3/smtp/email"
_unavailable_until = 0


def settings():
    """Read only the five review keys. System settings always take precedence."""
    values = {}
    if os.getenv("RETAINAI_LOCAL_AUTH") == "1" and not os.getenv("RENDER"):
        path = Path(__file__).with_name(".env.local")
        try:
            if path.resolve() == path.absolute() and path.stat().st_size <= 16384:
                for line in path.read_text(encoding="utf-8-sig").splitlines():
                    key, _, value = line.partition("=")
                    if key.strip() in LOCAL_KEYS:
                        value = value.strip()
                        if len(value) >= 2 and value[0] in "'\"" and value[0] == value[-1]:
                            value = value[1:-1]
                        values[key.strip()] = value
        except (OSError, UnicodeError):
            values.clear()
    return {k: os.getenv(k, values.get(k, "")).strip() for k in LOCAL_KEYS}


def address(raw):
    try:
        return validate_email(raw, check_deliverability=False, allow_smtputf8=False).normalized.casefold()
    except EmailNotValidError:
        return ""


def frontend():
    url = os.getenv("FRONTEND_URL", "").split(",")[0].strip().rstrip("/")
    try:
        p = urlsplit(url)
        if p.path or p.query or p.fragment or p.username or p.password or not p.hostname:
            return ""
        if os.getenv("RENDER"):
            return url if p.scheme == "https" else ""
        if p.scheme == "http" and p.hostname in ("localhost", "127.0.0.1") and p.port:
            return url
    except ValueError:
        pass
    return ""


def provider(config):
    if not frontend() or (not os.getenv("RENDER") and not address(config["RETAINAI_TEST_EMAIL"])):
        return ""
    selected = os.getenv("RETAINAI_MAIL_PROVIDER", "brevo").lower()
    if selected == "brevo" and config["BREVO_API_KEY"] and address(config["BREVO_SENDER_EMAIL"]):
        return selected
    if selected == "smtp" and all(os.getenv(k) for k in ("SMTP_HOST", "SMTP_USER", "SMTP_PASSWORD", "SMTP_FROM")):
        return selected
    return ""


def permitted(recipient, config):
    return bool(os.getenv("RENDER")) or bool(recipient and recipient == address(config["RETAINAI_TEST_EMAIL"]))


def unavailable():
    return monotonic() < _unavailable_until


def content(purpose, code):
    title, action, route = {
        "register": ("Verify your email", "Finish registration", "verify-email"),
        "reset": ("Reset your password", "Choose a new password", "reset-password"),
        "link": ("Add email sign-in", "Open My Account", "my-account"),
        "changed": ("Your password changed", "Review sign-in", "sign-in"),
    }[purpose]
    url = frontend()
    if not url:
        raise ValueError("Missing account origin")
    link = f"{url}/#{route}"
    if purpose == "changed":
        intro = "Your RetainAI password was reset. All previous sessions were signed out."
        notice = "If this was not you, secure your inbox and use Forgot password immediately."
        panel = ""
        plain = ""
    else:
        intro = "Enter this one-time code in RetainAI. It expires in 10 minutes."
        if purpose == "link":
            intro += " Use the private workspace where you requested it."
        notice = "Never share this code. If you did not request it, ignore this email."
        plain = f"\n\n{code}"
        panel = (f'<p style="padding:16px 4px;background:#eff6ff;border-radius:12px;'
                 f'font:bold 22px monospace;letter-spacing:2px;text-align:center">{escape(code)}</p>')
    text = f"RetainAI\n{title}\n\n{intro}{plain}\n\n{action}\n{link}\n\n{notice}\n\nRetainAI · Account security"
    html = f"""<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1">
    <body style="margin:0;background:#edf2fa;color:#102343;font:16px/1.6 Arial,sans-serif">
    <div style="max-width:510px;margin:20px auto;background:white;border-radius:18px">
    <div style="padding:22px 6%;background:#102343;color:white;border-radius:18px 18px 0 0;font-size:23px">
    <strong>Retain<span style="color:#52e0c8">AI</span></strong></div>
    <div style="padding:10px 6% 26px"><h1 style="font-size:24px">{title}</h1>
    <p>{intro}</p>{panel}
    <a style="display:inline-block;padding:12px 22px;background:#1755c5;color:white;text-decoration:none;border-radius:10px;font-weight:bold" href="{escape(link)}">{action}</a>
    <p style="font-size:14px">Or open this link in your browser<br>
    <a style="word-break:break-all;color:#1755c5" href="{escape(link)}">{escape(link)}</a></p>
    <p>{notice}</p><div style="border-top:1px solid #dee6f5;padding-top:14px;font-size:13px;color:#536583">
    RetainAI · Account security</div></div></div></body></html>"""
    return f"RetainAI · {title}", text, html


def _smtp(recipient, subject, text, html):
    message = EmailMessage()
    message["To"], message["From"], message["Subject"] = recipient, os.environ["SMTP_FROM"], subject
    message.set_content(text)
    message.add_alternative(html, subtype="html")
    port = int(os.getenv("SMTP_PORT", "587"))
    context = ssl.create_default_context()
    host = os.environ["SMTP_HOST"]
    server = (smtplib.SMTP_SSL(host, port, context=context, timeout=8) if port == 465
              else smtplib.SMTP(host, port, timeout=8))
    with server:
        if port != 465:
            server.starttls(context=context)
        server.login(os.environ["SMTP_USER"], os.environ["SMTP_PASSWORD"])
        return not server.send_message(message)


def deliver(recipient, purpose, code=""):
    """True means provider acceptance only. Never log a response body or an exception."""
    global _unavailable_until
    config = settings()
    method = provider(config)
    if not method or not permitted(recipient, config):
        return False
    try:
        subject, text, html = content(purpose, code)
        if method == "smtp":
            if _smtp(recipient, subject, text, html):
                return True
        else:
            result = requests.post(
                BREVO_URL, headers={"api-key": config["BREVO_API_KEY"], "Accept": "application/json"},
                json={"sender": {"email": config["BREVO_SENDER_EMAIL"],
                                 "name": config["BREVO_SENDER_NAME"] or "RetainAI"},
                      "to": [{"email": recipient}], "subject": subject,
                      "textContent": text, "htmlContent": html},
                allow_redirects=False, timeout=(3, 8),
            )
            if result.status_code == 201 and result.json().get("messageId"):
                return True
            if result.status_code == 429:
                _unavailable_until = monotonic() + 60
                return False
    except (requests.RequestException, OSError, ValueError, TypeError, AttributeError, smtplib.SMTPException):
        pass
    _unavailable_until = max(_unavailable_until, monotonic() + 30)
    return False
