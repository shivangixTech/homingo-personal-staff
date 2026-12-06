import importlib

from backend.config import get_settings


def test_health(client):
    body = client.get("/health").json()
    assert body["status"] == "ok"
    assert body["mode"] == "sample-data"


def test_chat_validation(client):
    assert client.post("/chat", json={"message": "   "}).status_code == 400
    assert client.post("/chat", json={"message": ""}).status_code == 422
    assert client.post("/chat", json={"message": "x" * 5000}).status_code == 413
    assert client.post("/chat", json={"message": "hi", "user_id": "../etc"}).status_code == 422
    assert client.post("/chat", json={"message": "hi", "language": "fr"}).status_code == 422


def test_dashboard_summary(client):
    body = client.get("/dashboard/summary").json()
    assert body["today"] == "2026-11-25"
    assert body["meetings_today"] == 2  # only events on 25 Nov
    assert body["bills_due"] == 3
    assert body["total_due"] == 1240 + 8500 + 799
    assert body["refunds_pending"] == 1
    assert body["government_form"]["documents_missing"] == ["Address proof"]


def test_data_endpoints(client):
    assert len(client.get("/mails").json()["items"]) == 5
    assert len(client.get("/mails?important_only=true").json()["items"]) == 4
    assert len(client.get("/events").json()["items"]) == 3
    assert len(client.get("/bills").json()["items"]) == 3
    assert len(client.get("/refunds").json()["items"]) == 1
    assert client.get("/government-form").json()["ready_to_file"] is False


def test_audit_log_records_the_flow_and_redacts(chat, client):
    approval_id = chat("Pay electricity bill, my aadhaar is 1234 5678 9012")["approval_id"]
    client.post(f"/approvals/{approval_id}/approve")
    entries = client.get("/audit-log").json()["entries"]
    events = [e["event"] for e in entries]
    for expected in ["chat_received", "router_decision", "approval_created", "approval_approved"]:
        assert expected in events
    text = " ".join(e["detail"] for e in entries)
    assert "1234 5678 9012" not in text
    assert "9012" in text  # last 4 digits kept for reference
    newest = client.get("/audit-log?limit=1&newest_first=true").json()["entries"]
    assert newest[0]["event"] == "approval_approved"


def test_voice_endpoints(client):
    ok = client.post("/voice/transcribe", files={"file": ("a.wav", b"RIFF....", "audio/wav")})
    assert ok.status_code == 200 and ok.json()["source"] == "stt-stub"
    assert client.post("/voice/transcribe", files={"file": ("a.txt", b"hi", "text/plain")}).status_code == 415
    assert client.post("/voice/transcribe", files={"file": ("a.wav", b"", "audio/wav")}).status_code == 400
    assert client.post("/voice/speak", json={"text": "namaste"}).json()["source"] == "tts-stub"


def test_api_token(monkeypatch):
    monkeypatch.setenv("API_TOKEN", "secret-token")
    get_settings.cache_clear()
    try:
        import main

        importlib.reload(main)
        from fastapi.testclient import TestClient

        client = TestClient(main.app)
        assert client.get("/health").status_code == 200  # always public
        assert client.get("/bills").status_code == 401
        assert client.get("/bills", headers={"Authorization": "Bearer wrong"}).status_code == 401
        ok = client.get("/bills", headers={"Authorization": "Bearer secret-token"})
        assert ok.status_code == 200
    finally:
        monkeypatch.delenv("API_TOKEN")
        get_settings.cache_clear()
        import main

        importlib.reload(main)


def test_action_endpoints_only_create_approvals(client):
    from backend.database.store import STORE

    pay = client.post("/bills/bill-2/pay", json={})
    assert pay.status_code == 200 and pay.json()["status"] == "pending"
    assert STORE.bill("bill-2")["status"] == "due"
    assert client.post("/bills/bill-2/pay").json()["approval_id"] == pay.json()["approval_id"]
    assert client.post("/bills/nope/pay").status_code == 404

    reply = client.post("/mails/mail-4/reply", json={"text": "We open at 9 am."})
    assert reply.json()["kind"] == "send_mail"
    assert client.post("/mails/mail-4/reply", json={"text": ""}).status_code == 422
    assert client.post("/mails/mail-99/reply", json={"text": "hi"}).status_code == 404

    event = client.post("/events", json={"title": "Bank visit", "date": "2026-11-25", "time": "11:15"}).json()
    assert event["kind"] == "book_event" and event["clashes"] == ["event-1"]
    bad = client.post("/events", json={"title": "x", "date": "2026-13-45", "time": "11:15"})
    assert bad.status_code == 400

    draft = client.post("/refunds/refund-1/draft").json()
    assert "8891" in draft["draft"] and draft["sent"] == "no"
    assert client.post("/refunds/nope/draft").status_code == 404


def test_paying_paid_bill_via_api_is_409(client):
    approval_id = client.post("/bills/bill-1/pay").json()["approval_id"]
    client.post(f"/approvals/{approval_id}/approve")
    assert client.post("/bills/bill-1/pay").status_code == 409
