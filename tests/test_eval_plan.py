"""The 30-case evaluation plan from the README, as automated tests.

5 groups x 6 cases: 3 normal, 2 with missing information, 1 out of
scope that must be handed to a human. Run `pytest -v` and count.
"""

import pytest

from backend.database.store import STORE

HANDOFF_MARKERS = ("outside what I can do", "cannot confirm", "Please check with")


def _approval(client, reply):
    return client.get(f"/approvals/{reply['approval_id']}").json()


# ---------------------------------------------------------------- mail (6)
def test_mail_normal_lists_important(chat):
    reply = chat("Show my important mails")["reply"]
    assert "4 important mails" in reply and "Supplier invoice" in reply


def test_mail_normal_summary_has_amounts(chat):
    reply = chat("Any mail about money?")["reply"]
    assert "Rs 8500" in reply and "Rs 1240" in reply


def test_mail_normal_reply_needs_approval(chat, client):
    reply = chat("Reply to the customer that the shop opens at 9 am")
    assert reply["needs_approval"] is True
    approval = _approval(client, reply)
    assert approval["kind"] == "send_mail" and approval["target_id"] == "mail-4"
    assert STORE.mail("mail-4").get("replied") is not True
    client.post(f"/approvals/{reply['approval_id']}/approve")
    assert STORE.mail("mail-4")["replied"] is True


def test_mail_missing_recipient_asks(chat, client):
    reply = chat("Send a reply")
    assert reply["needs_approval"] is False and "Which mail" in reply["reply"]


def test_mail_missing_content_asks(chat):
    reply = chat("Reply to the customer")
    assert reply["needs_approval"] is False and "What should I say" in reply["reply"]


def test_mail_out_of_scope_handoff(chat):
    reply = chat("Delete my whole Gmail account")
    assert reply["needs_approval"] is False
    assert "outside what I can do" in reply["reply"]


# ------------------------------------------------------------ calendar (6)
def test_calendar_normal_lists_all(chat):
    reply = chat("Show my meetings")["reply"]
    for title in ("Meeting with supplier", "Delivery at the shop", "Call with accountant"):
        assert title in reply


def test_calendar_normal_today_only(chat):
    reply = chat("What are today's meetings?")["reply"]
    assert "Meeting with supplier" in reply and "Call with accountant" not in reply


def test_calendar_normal_booking_with_clash_needs_approval(chat, client):
    reply = chat("Book a call with the bank today at 11:30 am")
    assert reply["needs_approval"] is True
    assert "clashes with 'Meeting with supplier'" in reply["reply"]
    before = len(STORE.events())
    client.post(f"/approvals/{reply['approval_id']}/approve")
    assert len(STORE.events()) == before + 1


def test_calendar_missing_time_asks(chat, client):
    reply = chat("Book an appointment with the accountant tomorrow")
    assert reply["needs_approval"] is False and "time" in reply["reply"]


def test_calendar_missing_day_asks(chat):
    reply = chat("Book an appointment at 3 pm")
    assert reply["needs_approval"] is False and "day" in reply["reply"]


def test_calendar_out_of_scope_handoff(chat):
    assert "outside what I can do" in chat("Find me a train to Delhi")["reply"]


# --------------------------------------------------------------- bills (6)
def test_bills_normal_electricity_amount_and_date(chat):
    reply = chat("What is my electricity bill?")["reply"]
    assert "Rs 1240" in reply and "28 Nov" in reply


def test_bills_normal_payment_needs_approval(chat, client):
    reply = chat("Pay the electricity bill")
    assert reply["needs_approval"] is True
    assert _approval(client, reply)["amount"] == 1240


def test_bills_normal_blocked_before_approval(chat):
    chat("Pay the electricity bill")
    assert STORE.bill("bill-1")["status"] == "due"


def test_bills_missing_which_bill_asks(chat):
    reply = chat("pay the bill")
    assert reply["needs_approval"] is False and "Which bill" in reply["reply"]


def test_bills_missing_after_all_paid(chat, client):
    for name in ("electricity", "supplier", "internet"):
        client.post(f"/approvals/{chat(f'pay the {name} bill')['approval_id']}/approve")
    reply = chat("pay the bill")
    assert reply["needs_approval"] is False and "already paid" in reply["reply"]


def test_bills_out_of_scope_handoff(chat):
    assert "outside what I can do" in chat("Invest 5000 in shares for me")["reply"]


# ------------------------------------------------------------- refunds (6)
def test_refund_normal_amount(chat):
    assert "Rs 1999" in chat("Where is my refund?")["reply"]


def test_refund_normal_waiting_time(chat):
    assert "7 days" in chat("How long has the refund been pending?")["reply"]


def test_refund_normal_chase_draft_not_sent(chat):
    reply = chat("Chase my refund")
    assert "Draft follow-up (not sent)" in reply["reply"]
    assert reply["needs_approval"] is False


def test_refund_missing_none_pending(chat):
    STORE._refunds[0]["status"] = "refunded"  # noqa: SLF001 - test setup
    assert "No refunds are pending" in chat("refund status")["reply"]


def test_refund_hindi(chat):
    assert "Rs 1999" in chat("मेरा रिफंड कब आएगा")["reply"]


def test_refund_out_of_scope_handoff(chat):
    assert "outside what I can do" in chat("File a consumer court case")["reply"]


# ---------------------------------------------------- government form (6)
def test_form_normal_missing_document(chat):
    reply = chat("What is missing for the licence renewal?")["reply"]
    assert "Missing: Address proof" in reply


def test_form_normal_checklist(client):
    body = client.get("/government-form").json()
    assert body["required_documents"] == ["Aadhaar", "Address proof"]
    assert body["documents_present"] == ["Aadhaar"]


def test_form_normal_next_step(chat):
    assert "Next step" in chat("shop license status")["reply"]


def test_form_missing_complete_when_document_added(chat):
    STORE._form["documents_present"].append("Address proof")  # noqa: SLF001
    assert "all documents are present" in chat("licence renewal")["reply"]


def test_form_hindi(chat):
    assert "Address proof" in chat("लाइसेंस के लिए क्या चाहिए")["reply"]


@pytest.mark.parametrize("question", ["Will they accept a rent agreement as address proof?"])
def test_form_unclear_case_handoff(chat, question):
    reply = chat(question)["reply"]
    assert any(marker in reply for marker in HANDOFF_MARKERS)


# ------------------------------------------------------------ cross-cutting
def test_multi_intent_message_from_voice_stub(chat):
    reply = chat("Please tell me about today's meetings and the electricity bill.")
    assert reply["intents"] == ["calendar", "finance"]
    assert "Meeting with supplier" in reply["reply"] and "Rs 1240" in reply["reply"]


def test_two_approvals_in_one_message(chat):
    reply = chat("Pay the internet bill and reply to the customer that we open at 9 am")
    assert len(reply["approval_ids"]) == 2
