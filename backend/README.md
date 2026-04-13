# Backend Tests

## Setup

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