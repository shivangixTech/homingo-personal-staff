import pytest

from backend.agents.intents import day_filter, detect_intents, is_pay_request


@pytest.mark.parametrize(
    "text, expected",
    [
        ("Show my meetings", ["calendar"]),
        ("Any important mail?", ["email"]),
        ("What is my electricity bill?", ["finance"]),
        ("Where is my refund?", ["refund"]),
        ("What is missing for the licence renewal?", ["task"]),
        ("Please tell me about today's meetings and the electricity bill.", ["calendar", "finance"]),
        ("bijli ka bill kitna hai", ["finance"]),
        ("आज की मीटिंग", ["calendar"]),
        ("मेरा रिफंड कब आएगा", ["refund"]),
        ("लाइसेंस के लिए कौन सा दस्तावेज़ चाहिए", ["task"]),
        # Old substring router bugs: these must NOT match anything.
        ("I want to inform you", []),
        ("platform fees", []),
        ("the biller called", []),
        ("hello", []),
    ],
)
def test_detect_intents(text, expected):
    assert detect_intents(text) == expected


@pytest.mark.parametrize(
    "text, expected",
    [
        ("Pay the electricity bill", True),
        ("Can you pay the internet bill?", True),
        ("please make the payment for the supplier", True),
        ("When do I have to pay the electricity bill?", False),
        ("How much do I need to pay?", False),
        ("Don't pay the supplier yet", False),
        ("bijli ka bill mat bhugtan karo", False),
        ("Show my bills", False),
    ],
)
def test_is_pay_request(text, expected):
    assert is_pay_request(text) is expected


def test_day_filter():
    assert day_filter("today's meetings") == "today"
    assert day_filter("kal ki meeting") == "tomorrow"
    assert day_filter("all meetings") is None
