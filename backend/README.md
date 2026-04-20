# Backend Tests

## Setup

<<<<<<< HEAD
Install dependencies:

pip install -r requirements.txt

## Run Tests

PYTHONPATH=. python3 -m pytest tests/test_users.py -v

## What These Tests Do

These tests check the PATCH /api/users/{uid} endpoint.

## Test Cases

- Success case  
  When valid data is sent, the user is updated successfully.

- User not found  
  If the user does not exist, the API returns an error.

- No changes provided  
  If no update fields are sent, the API returns a message saying no changes were provided.

- Database failure  
  Simulates a Firestore error and checks that the API handles it properly.

## Notes

- The database is mocked using MagicMock, so no real Firestore data is used.
- Tests are written using pytest and FastAPI’s TestClient.

## Requirements

Make sure pytest is included in requirements.txt.





# Backend Test Suite

These backend tests verify the core functionality of the Request API, including authentication, role-based access control, request submission, status updates, and overall request flow.

The tests are written using `pytest` and `FastAPI TestClient`, and they use mocks to simulate Firebase authentication and database interactions. This allows the tests to run safely without affecting real data.


## Test Structure
backend/
|─ tests/
|─ init.py
|─ conftest.py
|─ test_auth_permissions.py
|─ test_request_validation.py
|─ test_status_transitions.py
|─ test_request_flow.py



## Test Files and What They Cover

### `test_auth_permissions.py`
Tests authentication and role-based access control.

**What it verifies:**
- Missing `Authorization` header is rejected
- Invalid authorization format is rejected
- Invalid or expired token is rejected
- Authenticated users can submit requests
- Non admin users cannot update request status
- Admin users can update request status

**Expected outcomes:**
- `401 Unauthorized` for missing/invalid authentication
- `403 Forbidden` for non admin users attempting restricted actions
- `200 OK` or `201 Created` for valid authenticated actions


### `test_request_validation.py`
Tests request submission behavior.

**What it verifies:**
- Requests without authentication are rejected
- Requests with valid authentication succeed

**Expected outcomes:**
- `401 Unauthorized` if no token is provided
- `201 Created` when a valid request is submitted

 Note: The current `BaseRequest` model allows flexible fields (`extra = "allow"`), so strict field validation is not enforced yet.


### `test_status_transitions.py`
Tests updating the status of a request.

**What it verifies:**
- Status updates require authentication
- Only admin users can update status
- Valid status updates succeed
- Invalid status values are rejected
- Status updates work with or without a message

**Expected outcomes:**
- `401 Unauthorized` for missing authentication
- `403 Forbidden` for non admin users
- `200 OK` for valid admin updates
- `400 Bad Request` for invalid status values


### `test_request_flow.py`
Tests the full request lifecycle.

**What it verifies:**
- A user can submit a request
- The backend returns a request ID
- An admin can update the request status afterward

**Expected outcomes:**
- Request creation returns `201 Created`
- Status update returns `200 OK`
- Backend functions are called correctly (via mocks)


## How the Tests Work

The tests use:
- **pytest** test runner  
- **FastAPI TestClient** simulate API requests  
- **unittest.mock.patch** mock Firebase auth and database calls  

This ensures:
- No real Firebase calls are made  
- Tests run quickly and safely  
- Backend logic is isolated and verified  


## How to Run the Tests

Make sure you are inside the `backend` directory.

### Run all tests

pytest -v

### Run individual test files

pytest tests/test_auth_permissions.py -v
pytest tests/test_request_validation.py -v
pytest tests/test_status_transitions.py -v
pytest tests/test_request_flow.py -v


---

## Expected Output

If all tests pass, you should see:
17 passed in X.XXs


Warnings may appear, but all tests should pass successfully.


## Coverage Summary

These tests currently cover:
- Authentication validation  
- Role-based access control (admin vs non-admin)  
- Request submission behavior  
- Status update validation  
- End-to-end request flow  

These tests help ensure backend reliability and prevent regressions when making changes.


## Notes / Future Improvements

- Add stricter validation to `BaseRequest` (required fields)  
- Add more detailed status transition rules (e.g., allowed transitions between states)  
- Expand role-based permissions beyond admin checks  
- Add database integration tests
=======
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
>>>>>>> ac7cf5f300082f4261335c69195265cc36db7af7
