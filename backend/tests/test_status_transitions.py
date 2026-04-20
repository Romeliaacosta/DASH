"""
Unit tests for status transition validation.
Pure logic tests — no Firestore or network calls needed.
"""
import pytest

from app.models.requests import (
    STATUS_SUBMITTED,
    STATUS_UNDER_REVIEW,
    STATUS_PENDING_INFO,
    STATUS_APPROVED,
    STATUS_SUBMITTED_FOR_PROCESSING,
    STATUS_REJECTED,
    STATUS_COMPLETED,
    STATUS_UPDATED_BY_REQUESTER,
    STATUS_TRANSITIONS,
    validate_status_transition,
)
from app.models.travel_authorization import (
    STATUS_DRAFT,
    STATUS_PENDING_REVIEW,
    STATUS_APPROVED as TA_APPROVED,
    STATUS_REJECTED as TA_REJECTED,
    TA_STATUS_TRANSITIONS,
    validate_ta_transition,
)


# ---------------------------------------------------------------------------
# Request transition matrix tests
# ---------------------------------------------------------------------------

class TestValidTransitions:
    """Every transition defined in the matrix should be allowed for a permitted role."""

    @pytest.mark.parametrize("current,target", [
        (STATUS_SUBMITTED, STATUS_UNDER_REVIEW),
        (STATUS_SUBMITTED, STATUS_PENDING_INFO),
        (STATUS_SUBMITTED, STATUS_APPROVED),
        (STATUS_SUBMITTED, STATUS_REJECTED),
        (STATUS_UNDER_REVIEW, STATUS_PENDING_INFO),
        (STATUS_UNDER_REVIEW, STATUS_APPROVED),
        (STATUS_UNDER_REVIEW, STATUS_REJECTED),
        (STATUS_UNDER_REVIEW, STATUS_SUBMITTED_FOR_PROCESSING),
        (STATUS_PENDING_INFO, STATUS_UPDATED_BY_REQUESTER),
        (STATUS_PENDING_INFO, STATUS_UNDER_REVIEW),
        (STATUS_PENDING_INFO, STATUS_APPROVED),
        (STATUS_PENDING_INFO, STATUS_REJECTED),
        (STATUS_UPDATED_BY_REQUESTER, STATUS_UNDER_REVIEW),
        (STATUS_UPDATED_BY_REQUESTER, STATUS_PENDING_INFO),
        (STATUS_UPDATED_BY_REQUESTER, STATUS_APPROVED),
        (STATUS_UPDATED_BY_REQUESTER, STATUS_REJECTED),
        (STATUS_APPROVED, STATUS_SUBMITTED_FOR_PROCESSING),
        (STATUS_APPROVED, STATUS_COMPLETED),
        (STATUS_SUBMITTED_FOR_PROCESSING, STATUS_COMPLETED),
    ])
    def test_valid_transition_allowed(self, current, target):
        valid, msg, code = validate_status_transition(current, target, "admin")
        assert valid is True
        assert code == 200


class TestInvalidTransitions:
    """Transitions not in the matrix should be rejected with 400."""

    @pytest.mark.parametrize("current,target", [
        (STATUS_SUBMITTED, STATUS_COMPLETED),
        (STATUS_SUBMITTED, STATUS_SUBMITTED_FOR_PROCESSING),
        (STATUS_SUBMITTED, STATUS_UPDATED_BY_REQUESTER),
        (STATUS_UNDER_REVIEW, STATUS_SUBMITTED),
        (STATUS_UNDER_REVIEW, STATUS_COMPLETED),
        (STATUS_APPROVED, STATUS_SUBMITTED),
        (STATUS_APPROVED, STATUS_REJECTED),
        (STATUS_APPROVED, STATUS_UNDER_REVIEW),
    ])
    def test_invalid_transition_rejected(self, current, target):
        valid, msg, code = validate_status_transition(current, target, "admin")
        assert valid is False
        assert code == 400
        assert "Invalid status transition" in msg


class TestTerminalStatuses:
    """Terminal statuses should reject all outgoing transitions."""

    @pytest.mark.parametrize("terminal", [STATUS_REJECTED, STATUS_COMPLETED])
    @pytest.mark.parametrize("target", [
        STATUS_SUBMITTED, STATUS_UNDER_REVIEW, STATUS_PENDING_INFO,
        STATUS_APPROVED, STATUS_SUBMITTED_FOR_PROCESSING,
    ])
    def test_terminal_status_blocks_all(self, terminal, target):
        valid, msg, code = validate_status_transition(terminal, target, "superuser")
        assert valid is False
        assert code == 400
        assert "terminal" in msg.lower()


class TestNoOpTransition:
    """Setting the same status should be a no-op, not an error."""

    @pytest.mark.parametrize("status", [
        STATUS_SUBMITTED, STATUS_UNDER_REVIEW, STATUS_APPROVED,
        STATUS_REJECTED, STATUS_COMPLETED,
    ])
    def test_same_status_is_noop(self, status):
        valid, msg, code = validate_status_transition(status, status, "admin")
        assert valid is True
        assert code == 200


class TestRolePermissions:
    """Only authorized roles should be able to trigger certain transitions."""

    def test_faculty_cannot_approve(self):
        valid, msg, code = validate_status_transition(
            STATUS_SUBMITTED, STATUS_APPROVED, "faculty"
        )
        assert valid is False
        assert code == 403
        assert "faculty" in msg.lower()

    def test_faculty_cannot_reject(self):
        valid, msg, code = validate_status_transition(
            STATUS_SUBMITTED, STATUS_REJECTED, "faculty"
        )
        assert valid is False
        assert code == 403

    def test_front_desk_cannot_approve(self):
        valid, msg, code = validate_status_transition(
            STATUS_SUBMITTED, STATUS_APPROVED, "front_desk"
        )
        assert valid is False
        assert code == 403

    def test_front_desk_can_set_under_review(self):
        valid, msg, code = validate_status_transition(
            STATUS_SUBMITTED, STATUS_UNDER_REVIEW, "front_desk"
        )
        assert valid is True

    def test_admin_can_approve(self):
        valid, msg, code = validate_status_transition(
            STATUS_SUBMITTED, STATUS_APPROVED, "admin"
        )
        assert valid is True

    def test_superuser_can_reject(self):
        valid, msg, code = validate_status_transition(
            STATUS_SUBMITTED, STATUS_REJECTED, "superuser"
        )
        assert valid is True


class TestFrontDeskAssigneeCheck:
    """Front desk can only set submitted_for_processing on assigned requests."""

    def test_front_desk_can_process_if_assignee(self):
        valid, msg, code = validate_status_transition(
            STATUS_UNDER_REVIEW, STATUS_SUBMITTED_FOR_PROCESSING, "front_desk",
            caller_uid="fd_user_1", assignee_uid="fd_user_1",
        )
        assert valid is True

    def test_front_desk_cannot_process_if_not_assignee(self):
        valid, msg, code = validate_status_transition(
            STATUS_UNDER_REVIEW, STATUS_SUBMITTED_FOR_PROCESSING, "front_desk",
            caller_uid="fd_user_1", assignee_uid="admin_user_2",
        )
        assert valid is False
        assert code == 403
        assert "assigned" in msg.lower()

    def test_admin_can_process_any_request(self):
        valid, msg, code = validate_status_transition(
            STATUS_UNDER_REVIEW, STATUS_SUBMITTED_FOR_PROCESSING, "admin",
            caller_uid="admin_1", assignee_uid="fd_user_1",
        )
        assert valid is True


class TestUnknownStatus:
    """Unknown current status should return 400."""

    def test_unknown_current_status(self):
        valid, msg, code = validate_status_transition("nonexistent", STATUS_APPROVED, "admin")
        assert valid is False
        assert code == 400
        assert "Unknown" in msg


# ---------------------------------------------------------------------------
# Travel authorization transition tests
# ---------------------------------------------------------------------------

class TestTravelAuthTransitions:
    """Travel authorization has a simpler transition matrix."""

    def test_draft_to_pending_review(self):
        valid, msg = validate_ta_transition(STATUS_DRAFT, STATUS_PENDING_REVIEW)
        assert valid is True

    def test_pending_review_to_approved(self):
        valid, msg = validate_ta_transition(STATUS_PENDING_REVIEW, TA_APPROVED)
        assert valid is True

    def test_pending_review_to_rejected(self):
        valid, msg = validate_ta_transition(STATUS_PENDING_REVIEW, TA_REJECTED)
        assert valid is True

    def test_approved_is_terminal(self):
        valid, msg = validate_ta_transition(TA_APPROVED, STATUS_PENDING_REVIEW)
        assert valid is False
        assert "terminal" in msg.lower()

    def test_rejected_is_terminal(self):
        valid, msg = validate_ta_transition(TA_REJECTED, STATUS_PENDING_REVIEW)
        assert valid is False
        assert "terminal" in msg.lower()

    def test_draft_cannot_skip_to_approved(self):
        valid, msg = validate_ta_transition(STATUS_DRAFT, TA_APPROVED)
        assert valid is False

    def test_same_status_is_noop(self):
        valid, msg = validate_ta_transition(STATUS_PENDING_REVIEW, STATUS_PENDING_REVIEW)
        assert valid is True
