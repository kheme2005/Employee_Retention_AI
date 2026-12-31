"""No real email or provider traffic."""
import os
import unittest
from unittest.mock import patch

import requests

from backend import auth_mail as mail


class Mail(unittest.TestCase):
    def setUp(self):
        self.start = "http://localhost:5174"
        self.to = "inbox@example.org"
        settings = patch.dict(os.environ, dict(
            FRONTEND_URL=self.start, BREVO_API_KEY="unused", BREVO_SENDER_EMAIL="sender@example.org",
            RETAINAI_TEST_EMAIL=self.to, RETAINAI_LOCAL_AUTH="", RETAINAI_MAIL_PROVIDER="brevo",
            RENDER="",
        ))
        settings.start()
        self.addCleanup(settings.stop)
        self.addCleanup(setattr, mail, "_unavailable_until", 0)

    @patch.object(mail.requests, "post")
    def test_transport(self, post):
        post.return_value.status_code = 201
        post.return_value.json.return_value = {"messageId": "accepted"}
        for purpose, route in (("register", "verify-email"), ("reset", "reset-password"),
                               ("link", "my-account"), ("changed", "sign-in")):
            self.assertTrue(mail.deliver(self.to, purpose, "" if purpose == "changed" else "fixture"))
            self.assertEqual(post.call_args.args[0], mail.BREVO_URL)
            options = post.call_args.kwargs
            self.assertFalse(options["allow_redirects"])
            self.assertTrue(options["timeout"])
            data = options["json"]
            self.assertEqual(data["to"], [{"email": self.to}])
            for key in ["textContent", "htmlContent"]:
                self.assertIn(self.start + "/#" + route, data[key])
                self.assertNotIn("vercel.app", data[key])
                if purpose != "changed":
                    self.assertIn("10 minutes", data[key])
        self.assertEqual(post.call_count, 4)

    @patch.object(mail.requests, "post")
    def test_recipient_and_origin(self, post):
        from backend import accounts
        with patch.dict(os.environ, GOOGLE_CLIENT_ID="invalid-private-value"):
            self.assertFalse(accounts.providers()["google"])
        with patch.dict(os.environ, GOOGLE_CLIENT_ID="123-fixture.apps.googleusercontent.com"):
            self.assertTrue(accounts.providers()["google"])
        self.assertFalse(mail.deliver("other@example.org", "register", "fixture"))
        with patch.dict(os.environ, RETAINAI_TEST_EMAIL=""):
            self.assertFalse(mail.deliver(self.to, "register", "fixture"))
        with patch.dict(os.environ, FRONTEND_URL="https://example.org"):
            self.assertFalse(mail.deliver(self.to, "register", "fixture"))
        post.assert_not_called()

    @patch.object(mail, "_smtp", return_value=True)
    @patch.object(mail.requests, "post")
    def test_rejections_timeout_and_explicit_smtp(self, post, smtp):
        for status in [201, 302, 401, 429, 503]:
            post.return_value.status_code = status
            post.return_value.json.return_value = {}
            self.assertFalse(mail.deliver(self.to, "reset", "fixture"))
            self.assertTrue(mail.unavailable())
        post.side_effect = requests.Timeout()
        self.assertFalse(mail.deliver(self.to, "reset", "fixture"))
        self.assertEqual(post.call_count, 6)
        smtp.assert_not_called()
        with patch.dict(os.environ, RETAINAI_MAIL_PROVIDER="smtp", SMTP_FROM="sender@example.org",
                        SMTP_HOST="example.org", SMTP_USER="example", SMTP_PASSWORD="fixture"):
            self.assertTrue(mail.deliver(self.to, "changed"))
        self.assertEqual(smtp.call_count, 1)
        self.assertEqual(post.call_count, 6)
