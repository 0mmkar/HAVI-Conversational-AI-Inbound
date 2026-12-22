"""Refresh the existing Google user ADC through a browser, without gcloud."""

from __future__ import annotations

import json
import os
from pathlib import Path

import google.auth
from google_auth_oauthlib.flow import InstalledAppFlow


SCOPES = [
    "https://www.googleapis.com/auth/cloud-platform",
    "https://www.googleapis.com/auth/userinfo.email",
    "openid",
]
QUOTA_PROJECT_ID = "pvr-usecase"


def main() -> None:
    os.environ["OAUTHLIB_RELAX_TOKEN_SCOPE"] = "1"
    credentials, _ = google.auth.default(scopes=SCOPES)
    credential_path = Path(credentials._cred_file_path)
    old_data = json.loads(credential_path.read_text(encoding="utf-8"))
    flow = InstalledAppFlow.from_client_config(
        {
            "installed": {
                "client_id": old_data["client_id"],
                "client_secret": old_data["client_secret"],
                "auth_uri": "https://accounts.google.com/o/oauth2/auth",
                "token_uri": old_data.get("token_uri", "https://oauth2.googleapis.com/token"),
                "redirect_uris": ["http://localhost"],
            }
        },
        scopes=SCOPES,
    )
    fresh = flow.run_local_server(
        host="localhost",
        port=0,
        open_browser=True,
        authorization_prompt_message="Sign in to the requested Google account in the browser window.",
        success_message="Google sign-in completed. You can close this tab.",
        access_type="offline",
        prompt="consent",
    )
    fresh = fresh.with_quota_project(QUOTA_PROJECT_ID)
    fresh_data = json.loads(fresh.to_json())
    fresh_data["type"] = "authorized_user"
    credential_path.write_text(json.dumps(fresh_data, indent=2), encoding="utf-8")
    print(f"Updated user ADC at {credential_path}")


if __name__ == "__main__":
    main()
