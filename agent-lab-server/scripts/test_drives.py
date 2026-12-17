"""Test Drive từ API tới tool `read_drive` với Microsoft / Google giả và mongomock.

    .venv/Scripts/python.exe scripts/test_drives.py
"""

import io
import json
import os
import sys
import urllib.parse
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
os.environ.update(
    MONGODB_URI="mongomock://", AGENT_ONEDRIVE="1", ONEDRIVE_CLIENT_ID="client", ANTHROPIC_API_KEY="x",
    GOOGLE_CLIENT_ID="g-client", GOOGLE_CLIENT_SECRET="G-SECRET", GOOGLE_REDIRECT_URI=""
)

import docx  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

import main as app_main  # noqa: E402
from api import auth as api_auth  # noqa: E402
from service import auth as agent_auth  # noqa: E402


async def _test_session() -> None:
    """Bỏ qua đăng nhập: mọi request chạy dưới một user cố định."""
    agent_auth.bind_user("000000000000000000000001")


app_main.app.dependency_overrides[api_auth.require_session] = _test_session
from service import drives as drives_service  # noqa: E402
from service import llm as agent_llm  # noqa: E402

SAVED = "https://1drv.ms/f/s!saved"
TYPED = "https://onedrive.live.com/redir?resid=1"
LONG_TEXT = "leave policy " * 2000
FILE = {
    "id": "F1",
    "name": "leave.txt",
    "size": len(LONG_TEXT),
    "parentReference": {"driveId": "d1"},
    "@microsoft.graph.downloadUrl": "https://download.example/leave",
}
requests: list = []
login_replies = [{"error": "authorization_pending"}]
G_FOLDER = "https://drive.google.com/drive/folders/GROOT?usp=sharing"
G_DOC = "application/vnd.google-apps.document"
G_SCOPE = "https://www.googleapis.com/auth/drive.readonly"


def fake_google(request):
    url = request.full_url
    parsed = urllib.parse.urlsplit(url)
    query = urllib.parse.parse_qs(parsed.query)
    if parsed.netloc == "oauth2.googleapis.com":
        form = urllib.parse.parse_qs(request.data.decode())
        assert form["client_secret"] == ["G-SECRET"]
        if form["grant_type"] == ["authorization_code"]:
            assert form["code"] == ["CODE"] and form["code_verifier"][0]
        return {"access_token": "GAT", "refresh_token": "SECRET-GRT", "scope": G_SCOPE}
    if parsed.path.endswith("/about"):
        return {"user": {"displayName": "Binh"}}
    if parsed.path.endswith("/export"):
        buffer = io.BytesIO()
        document = docx.Document()
        document.add_paragraph("ten paid sick-leave days")
        document.save(buffer)
        return buffer.getvalue()
    if parsed.path.endswith("/files"):
        if "name = " in query["q"][0]:
            assert "name = 'Leave policy'" in query["q"][0]
        return {"files": [{"id": "GDOC", "name": "Leave policy", "mimeType": G_DOC}]}
    assert parsed.path.endswith("/files/GROOT"), url
    return {"id": "GROOT", "name": "HR", "mimeType": "application/vnd.google-apps.folder"}


def fake_urlopen(request, timeout=None):
    url = request if isinstance(request, str) else request.full_url
    requests.append(request)
    if "googleapis.com" in url:
        body = fake_google(request)
        return io.BytesIO(body if isinstance(body, bytes) else json.dumps(body).encode())
    if url.endswith("/devicecode"):
        body = {"device_code": "DC", "user_code": "ABCD", "verification_uri": "https://ms/link"}
    elif url.endswith("/token"):
        assert "/consumers/" in url
        body = login_replies.pop(0) if login_replies else {
            "access_token": "AT", "refresh_token": "SECRET-RT", "expires_in": 3600
        }
    elif url.endswith("/me/drive"):
        body = {"owner": {"user": {"displayName": "An"}}}
    elif url.endswith("/driveItem"):
        body = {"id": "ROOT", "name": "HR", "folder": {}, "parentReference": {"driveId": "d1"}}
    elif url.endswith("/children"):
        body = {"value": [FILE]}
    elif url.endswith(":/leave.txt"):
        body = FILE
    else:
        return io.BytesIO(LONG_TEXT.encode())
    return io.BytesIO(json.dumps(body).encode())


def main() -> None:
    urllib.request.urlopen = fake_urlopen
    client = TestClient(app_main.app)

    bad = client.post("/api/drives", json={"name": "x", "links": [{"url": "https://evil.example/a"}]})
    assert bad.status_code == 400, bad.text
    drive = client.post("/api/drives", json={"name": "My drive", "links": [{"url": SAVED}]}).json()
    assert drive["connected"] is False
    base = f"/api/drives/{drive['id']}"

    assert client.post(f"{base}/sign-in").json()["user_code"] == "ABCD"
    assert client.post(f"{base}/sign-in/poll").json()["pending"] is True
    done = client.post(f"{base}/sign-in/poll")
    assert done.json()["drive"]["connected"] and done.json()["drive"]["owner"] == "An"
    assert "SECRET-RT" not in done.text + client.get("/api/drives").text

    checked = client.post(f"{base}/check", json={"url": SAVED}).json()
    assert checked["is_folder"] and checked["n_items"] == 1

    agent = client.post(
        "/api/agents",
        json={"name": "Reader", "provider": "anthropic", "system_prompt": "Help.", "drive_ids": [drive["id"]]},
    ).json()
    assert agent["drive_ids"] == [drive["id"]], agent

    def fake_stream(target, messages, temperature, tools, execute):
        assert [t.name for t in tools] == ["read_drive"]
        assert tools[0].input_schema["properties"]["url"]["enum"] == [SAVED, TYPED]
        assert "SECRET-RT" not in json.dumps(messages)
        for args in (
            {"url": SAVED},
            {"url": SAVED, "path": "leave.txt"},
            {"url": "https://1drv.ms/other"},
            {"url": SAVED, "path": "../x"},
        ):
            outcome = execute("read_drive", {"drive_id": drive["id"], **args})
            yield "tool_result", outcome.call
        yield "delta", {"text": "ok"}

    agent_llm.stream_chat = fake_stream
    answer = client.post(f"/api/agents/{agent['id']}/ask", json={"question": f"read {TYPED}"}).json()
    reads = answer["drive_reads"]
    assert [r["ok"] for r in reads] == [True, True, False, False], answer
    assert reads[0]["items"] == ["leave.txt"]
    assert reads[1]["detail"] == f"characters 0-15000 of {len(LONG_TEXT.strip())}"
    assert answer["tool_calls"] == []  # không trộn với data source
    # Link tải đã ký sẵn: không kèm token.
    assert "https://download.example/leave" in requests

    # Google: đăng nhập qua callback, đọc thư mục và Google Docs, không lẫn link giữa hai dịch vụ.
    wrong = client.post("/api/drives", json={"name": "g", "provider": "google", "links": [{"url": SAVED}]})
    assert wrong.status_code == 400, wrong.text
    google = client.post(
        "/api/drives", json={"name": "G <b>", "provider": "google", "links": [{"url": G_FOLDER}]}
    ).json()
    g_base = f"/api/drives/{google['id']}"
    started = client.post(f"{g_base}/sign-in").json()
    params = urllib.parse.parse_qs(urllib.parse.urlsplit(started["verification_uri"]).query)
    assert started["user_code"] == "" and params["scope"] == [G_SCOPE]
    assert params["redirect_uri"] == ["http://localhost:8100/api/drives/oauth/google/callback"]
    assert client.post(f"{g_base}/sign-in/poll").json()["pending"] is True
    callback = "/api/drives/oauth/google/callback"
    assert client.get(callback, params={"state": "forged", "code": "CODE"}).status_code == 400
    page = client.get(callback, params={"state": params["state"][0], "code": "CODE"})
    assert page.status_code == 200 and "G &lt;b&gt;" in page.text, page.text
    # state chỉ dùng được một lần.
    assert client.get(callback, params={"state": params["state"][0], "code": "CODE"}).status_code == 400
    polled = client.post(f"{g_base}/sign-in/poll")
    assert polled.json()["pending"] is False and polled.json()["drive"]["owner"] == "Binh"
    assert "SECRET" not in polled.text + client.get("/api/drives").text

    assert client.post(f"{g_base}/check", json={"url": G_FOLDER}).json()["n_items"] == 1
    inside = drives_service.read(google["id"], G_FOLDER, "Leave policy")
    assert inside.name == "Leave policy" and "ten paid sick-leave days" in inside.text
    mixed = client.post(f"{g_base}/check", json={"url": SAVED})
    assert mixed.status_code == 400 and "Google Drive" in mixed.json()["detail"]

    # Từ chối trên trang Google thì poll báo lỗi.
    again = client.post(f"{g_base}/sign-in").json()
    state = urllib.parse.parse_qs(urllib.parse.urlsplit(again["verification_uri"]).query)["state"][0]
    assert client.get(callback, params={"state": state, "error": "access_denied"}).status_code == 400
    assert "access_denied" in client.post(f"{g_base}/sign-in/poll").json()["detail"]

    # Xoá drive thì agent được gỡ.
    assert client.delete(base).status_code == 204
    assert client.get(f"/api/agents/{agent['id']}").json()["drive_ids"] == []

    os.environ["AGENT_ONEDRIVE"] = ""
    assert client.get("/api/drives").status_code == 403
    print("Drive: OK")


if __name__ == "__main__":
    main()
