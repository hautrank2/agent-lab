"""Kiểm tra đọc lại DOCX và từ chối nội dung lệch checksum từ Google Drive."""

import hashlib
import io
import json
import sys
import urllib.parse
from pathlib import Path
from unittest import mock

import docx

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from service import gdrive as agent_gdrive  # noqa: E402


def main() -> None:
    """Cùng link và token phải nhận nội dung mới; bản cũ phải báo lỗi."""
    revisions = []
    for days in (1, 10):
        document = docx.Document()
        document.add_paragraph(f"Employees receive {days} paid sick-leave days per calendar year")
        buffer = io.BytesIO()
        document.save(buffer)
        revisions.append(buffer.getvalue())
    state = {"metadata": 0, "body": 0}

    def fake_open(request, timeout=None):
        assert request.get_header("Cache-control") == "no-cache"
        assert request.get_header("Pragma") == "no-cache"
        parsed = urllib.parse.urlsplit(request.full_url)
        params = urllib.parse.parse_qs(parsed.query)
        metadata = {
            "id": "POLICY", "name": "policy.docx",
            "mimeType": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "md5Checksum": hashlib.md5(revisions[state["metadata"]]).hexdigest(),
        }
        if params.get("alt") == ["media"]:
            return io.BytesIO(revisions[state["body"]])
        if parsed.path.endswith("/files/FOLDER"):
            metadata = {"id": "FOLDER", "name": "Policies", "mimeType": agent_gdrive._FOLDER}
        elif parsed.path.endswith("/files"):
            metadata = {"files": [metadata]}
        return io.BytesIO(json.dumps(metadata).encode())

    with mock.patch.object(agent_gdrive.urllib.request, "urlopen", side_effect=fake_open):
        for link, path in (
            ("https://drive.google.com/drive/folders/FOLDER", "policy.docx"),
            ("https://docs.google.com/document/d/POLICY/edit", ""),
        ):
            state.update(metadata=0, body=0)
            assert "receive 1 paid" in agent_gdrive.read("same-token", link, path).text
            state.update(metadata=1, body=1)
            assert "receive 10 paid" in agent_gdrive.read("same-token", link, path).text
            state["body"] = 0
            try:
                agent_gdrive.read("same-token", link, path)
            except ValueError as error:
                assert "does not match its metadata" in str(error)
            else:
                raise AssertionError("Stale content must not reach the model")
    print("Google Drive freshness: OK")


if __name__ == "__main__":
    main()
