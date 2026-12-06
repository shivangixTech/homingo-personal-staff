from backend.database.store import STORE


def test_pay_creates_approval_for_the_right_bill(chat, client):
    reply = chat("Pay the internet bill")
    assert reply["needs_approval"] is True
    approval = client.get(f"/approvals/{reply['approval_id']}").json()
    assert approval["target_id"] == "bill-3"
    assert approval["amount"] == 799
    # Not paid until approved.
    assert STORE.bill("bill-3")["status"] == "due"


def test_supplier_payment_is_not_the_electricity_bill(chat, client):
    reply = chat("Payment of supplier")
    approval = client.get(f"/approvals/{reply['approval_id']}").json()
    assert approval["target_id"] == "bill-2"
    assert approval["amount"] == 8500


def test_asking_twice_does_not_duplicate(chat, client):
    first = chat("Pay the electricity bill")
    second = chat("pay the bijli bill")
    assert first["approval_id"] == second["approval_id"]
    assert len(client.get("/approvals?status=pending").json()["items"]) == 1


def test_ambiguous_payment_asks_which_bill(chat, client):
    reply = chat("pay my bill")
    assert reply["needs_approval"] is False
    assert "Which bill" in reply["reply"]
    assert client.get("/approvals").json()["items"] == []


def test_several_bills_asks_one_at_a_time(chat):
    reply = chat("pay the electricity and internet bills")
    assert reply["needs_approval"] is False
    assert "one payment at a time" in reply["reply"]


def test_approve_executes_and_marks_bill_paid(chat, client):
    approval_id = chat("Pay the electricity bill")["approval_id"]
    response = client.post(f"/approvals/{approval_id}/approve")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "approved" and body["executed"] is True
    assert STORE.bill("bill-1")["status"] == "paid"
    summary = client.get("/dashboard/summary").json()
    assert all(b["id"] != "bill-1" for b in summary["bills"])
    assert "Already paid: Electricity bill" in chat("show my bills")["reply"]


def test_paying_a_paid_bill_is_refused(chat, client):
    approval_id = chat("Pay the electricity bill")["approval_id"]
    client.post(f"/approvals/{approval_id}/approve")
    reply = chat("Pay the electricity bill")
    assert reply["needs_approval"] is False
    assert "already paid" in reply["reply"]


def test_reject_executes_nothing(chat, client):
    approval_id = chat("Pay the supplier bill")["approval_id"]
    body = client.post(f"/approvals/{approval_id}/reject").json()
    assert body["status"] == "rejected" and body["executed"] is False
    assert STORE.bill("bill-2")["status"] == "due"


def test_decided_approval_cannot_be_decided_again(chat, client):
    approval_id = chat("Pay the electricity bill")["approval_id"]
    client.post(f"/approvals/{approval_id}/approve")
    again = client.post(f"/approvals/{approval_id}/reject")
    assert again.status_code == 409
    assert client.post(f"/approvals/{approval_id}/approve").status_code == 409
    assert STORE.bill("bill-1")["status"] == "paid"


def test_unknown_approval_is_404(client):
    assert client.post("/approvals/APR-999/approve").status_code == 404
    assert client.post("/approvals/APR-999/reject").status_code == 404
    assert client.get("/approvals/APR-999").status_code == 404


def test_follow_up_pay_it_uses_memory(chat, client):
    chat("How much is the internet bill?")
    reply = chat("ok pay it")
    assert reply["needs_approval"] is True
    assert client.get(f"/approvals/{reply['approval_id']}").json()["target_id"] == "bill-3"


def test_memory_is_per_user(chat):
    chat("How much is the internet bill?", user_id="user-a")
    reply = chat("ok pay it", user_id="user-b")
    assert reply["needs_approval"] is False
