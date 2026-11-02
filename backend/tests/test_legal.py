from fastapi.testclient import TestClient

from app.main import app


client = TestClient(app)


def test_privacy_policy_metadata_endpoint():
    response = client.get("/legal/privacy-policy")
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["title"] == "AtondaFleet Privacy Policy"
    assert payload["effective_date"] == "2026-10-27"
    assert payload["last_updated"] == "2026-10-27"
