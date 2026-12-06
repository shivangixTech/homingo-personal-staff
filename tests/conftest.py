"""Shared fixtures: every test starts from fresh seed data."""

import os

os.environ.setdefault("GEMINI_API_KEY", "")  # never call Gemini from the tests
os.environ.setdefault("API_TOKEN", "")

import pytest
from fastapi.testclient import TestClient

from backend.agents import orchestrator
from backend.database.store import STORE
from backend.security.approvals import reset_approvals
from backend.security.audit import clear_audit_log


@pytest.fixture(autouse=True)
def fresh_state():
    STORE.reset()
    reset_approvals()
    clear_audit_log()
    orchestrator.reset_memory()
    yield


@pytest.fixture
def client():
    import main

    return TestClient(main.app)


@pytest.fixture
def chat(client):
    def _chat(message, user_id="user-1", **extra):
        response = client.post("/chat", json={"message": message, "user_id": user_id, **extra})
        assert response.status_code == 200, response.text
        return response.json()

    return _chat
