# Backend Tests

## Setup

Install dependencies (includes pytest):

```bash
cd backend
pip install -r requirements.txt
```

## Running All Tests

```bash
PYTHONPATH=. python3 -m pytest tests/ -v
```

To run only the status transition tests:

```bash
PYTHONPATH=. python3 -m pytest tests/test_status_transitions.py -v
```

## Test: Status Transition Validation (`test_status_transitions.py`)

Tests the status transition matrix and role-based permissions for requests and travel authorization. These are pure unit tests with no Firestore dependency.

### Test Classes

| Class | What It Tests | Cases |
|---|---|---|
| `TestValidTransitions` | Every allowed transition in the matrix | 19 |
| `TestInvalidTransitions` | Transitions that should be blocked | 8 |
| `TestTerminalStatuses` | Rejected/completed block all outgoing transitions | 10 |
| `TestNoOpTransition` | Same status to same status is a no-op | 5 |
| `TestRolePermissions` | Faculty/front_desk cannot approve/reject | 6 |
| `TestFrontDeskAssigneeCheck` | Front desk can only process assigned requests | 3 |
| `TestUnknownStatus` | Unknown status returns 400 | 1 |
| `TestTravelAuthTransitions` | Travel auth transition matrix | 7 |

**Total: 59 test cases**

### Expected Output

All 59 tests should pass:

```
============================== 59 passed ==============================
```
