from types import SimpleNamespace

from backend.integrations.llm import preserves_facts, rewrite_answer


class FakeLLM:
    def __init__(self, reply=None, error=None):
        self.reply, self.error = reply, error

    def invoke(self, prompt):
        if self.error:
            raise self.error
        return SimpleNamespace(content=self.reply)


ORIGINAL = "Electricity bill Rs 1240, due 28 Nov 2026. Approval id: APR-3."


def test_preserves_facts():
    assert preserves_facts(ORIGINAL, "Pay Rs 1,240 by 28 Nov 2026 (APR-3).")
    assert not preserves_facts(ORIGINAL, "Pay Rs 1420 by 28 Nov 2026 (APR-3).")
    assert not preserves_facts(ORIGINAL, "Pay Rs 1240 by 28 Nov 2026.")


def test_good_rewrite_is_used():
    text, used = rewrite_answer(ORIGINAL, llm=FakeLLM("बिजली बिल Rs 1240, 28 Nov 2026 तक। APR-3"))
    assert used and text.startswith("बिजली")


def test_rewrite_that_changes_a_number_is_rejected():
    text, used = rewrite_answer(ORIGINAL, llm=FakeLLM("Electricity bill Rs 1200, due 28 Nov 2026. APR-3"))
    assert not used and text == ORIGINAL


def test_llm_error_falls_back():
    text, used = rewrite_answer(ORIGINAL, llm=FakeLLM(error=TimeoutError("slow")))
    assert not used and text == ORIGINAL


def test_list_content_is_supported():
    llm = FakeLLM([{"type": "text", "text": "Bill Rs 1240 due 28 Nov 2026, APR-3"}])
    _, used = rewrite_answer(ORIGINAL, llm=llm)
    assert used
