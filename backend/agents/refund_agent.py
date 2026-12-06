"""Refund agent node: track pending refunds and draft a follow-up.

The follow-up is only a draft. Sending it would be a separate action
that needs approval.
"""

from backend.agents.tools import track_refund


def refund_node(state):
    """Track refunds and store the summary in the state."""
    return {"refund_info": track_refund()}
