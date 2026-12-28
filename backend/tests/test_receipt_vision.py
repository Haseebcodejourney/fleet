import io
import httpx
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from PIL import Image

from app.models.driver import Driver
from app.routers import receipts
from app.services import receipt_vision
from app.services.receipt_vision import ReceiptImageError


def receipt_image():
    image = Image.new("RGB", (400, 300), "white")
    buffer = io.BytesIO()
    image.save(buffer, format="JPEG")
    return buffer.getvalue()


def openai_response(content):
    return httpx.Response(200, json={
        "choices": [{"message": {"content": content}}],
    })


@pytest.fixture
def api():
    app = FastAPI()
    app.include_router(receipts.router)
    app.dependency_overrides[receipts.current_driver] = lambda: Driver(id=1)
    return TestClient(app)


def test_extract_requires_driver_authentication():
    app = FastAPI()
    app.include_router(receipts.router)
    response = TestClient(app).post(
        "/driver-portal/receipts/extract",
        files={"photo": ("receipt.jpg", receipt_image(), "image/jpeg")},
    )
    assert response.status_code in (401, 403)


def test_extract_uses_gpt4o_vision_and_normalizes_fields(api, monkeypatch):
    monkeypatch.setattr(receipt_vision.settings, "OPENAI_API_KEY", "test-key")
    calls = []

    def post(url, **kwargs):
        calls.append((url, kwargs))
        return openai_response(
            '{"vendor":" Fuel Depot ","amount":"120000","receipt_date":"2026-12-02",'
            '"expense_type":"Fuel","truck_number":"T123-ABC"}'
        )

    monkeypatch.setattr(receipt_vision.httpx, "post", post)
    response = api.post(
        "/driver-portal/receipts/extract",
        data={"date_order": "MDY"},
        files={"photo": ("receipt.jpg", receipt_image(), "image/jpeg")},
    )

    assert response.status_code == 200
    assert {k: v for k, v in response.json().items() if k != "extraction_token"} == {
        "vendor": "Fuel Depot",
        "amount": "120000.00",
        "receipt_date": "2026-12-02",
        "expense_type": "Fuel",
        "truck_number": "T123-ABC",
    }
    url, request = calls[0]
    assert url == receipt_vision.OPENAI_CHAT_COMPLETIONS_URL
    assert request["headers"]["Authorization"] == "Bearer test-key"
    assert request["json"]["model"] == "gpt-4o"
    assert "MDY" in request["json"]["messages"][1]["content"][0]["text"]
    image_url = request["json"]["messages"][1]["content"][1]["image_url"]["url"]
    assert image_url.startswith("data:image/jpeg;base64,")


def test_missing_or_uncertain_values_are_returned_for_manual_review(api, monkeypatch):
    monkeypatch.setattr(receipt_vision.settings, "OPENAI_API_KEY", "test-key")
    monkeypatch.setattr(
        receipt_vision.httpx,
        "post",
        lambda *args, **kwargs: openai_response(
            '{"vendor":null,"amount":"NaN","receipt_date":"not-a-date",'
            '"expense_type":"unknown","truck_number":null}'
        ),
    )

    response = api.post(
        "/driver-portal/receipts/extract",
        files={"photo": ("receipt.jpg", receipt_image(), "image/jpeg")},
    )

    assert response.status_code == 200
    assert {k: v for k, v in response.json().items() if k != "extraction_token"} == {
        "vendor": None,
        "amount": None,
        "receipt_date": None,
        "expense_type": "Other",
        "truck_number": None,
    }


def test_scan_requires_openai_api_key(api, monkeypatch):
    monkeypatch.setattr(receipt_vision.settings, "OPENAI_API_KEY", None)
    response = api.post(
        "/driver-portal/receipts/extract",
        files={"photo": ("receipt.jpg", receipt_image(), "image/jpeg")},
    )
    assert response.status_code == 503
    assert "OPENAI_API_KEY" in response.json()["detail"]


def test_scan_maps_provider_timeout(api, monkeypatch):
    monkeypatch.setattr(receipt_vision.settings, "OPENAI_API_KEY", "test-key")

    def timeout(*args, **kwargs):
        raise httpx.TimeoutException("timed out")

    monkeypatch.setattr(receipt_vision.httpx, "post", timeout)
    response = api.post(
        "/driver-portal/receipts/extract",
        files={"photo": ("receipt.jpg", receipt_image(), "image/jpeg")},
    )
    assert response.status_code == 504
    assert "took too long" in response.json()["detail"]


def test_scan_maps_provider_and_malformed_response_errors(api, monkeypatch):
    monkeypatch.setattr(receipt_vision.settings, "OPENAI_API_KEY", "test-key")
    monkeypatch.setattr(
        receipt_vision.httpx,
        "post",
        lambda *args, **kwargs: httpx.Response(429, json={"error": {"message": "rate limited"}}),
    )
    response = api.post(
        "/driver-portal/receipts/extract",
        files={"photo": ("receipt.jpg", receipt_image(), "image/jpeg")},
    )
    assert response.status_code == 502

    monkeypatch.setattr(
        receipt_vision.httpx,
        "post",
        lambda *args, **kwargs: openai_response("not json"),
    )
    response = api.post(
        "/driver-portal/receipts/extract",
        files={"photo": ("receipt.jpg", receipt_image(), "image/jpeg")},
    )
    assert response.status_code == 502


def test_rejects_corrupt_and_oversized_images(monkeypatch):
    with pytest.raises(ReceiptImageError):
        receipt_vision.prepare_receipt_image(b"\x89PNG\r\n\x1a\nnot-an-image")

    monkeypatch.setattr(receipt_vision, "MAX_IMAGE_PIXELS", 100)
    image = Image.new("RGB", (11, 10), "white")
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")
    with pytest.raises(ReceiptImageError, match="16 million pixels"):
        receipt_vision.prepare_receipt_image(buffer.getvalue())


def receipt_pdf(pages=1):
    image = Image.open(io.BytesIO(receipt_image())).convert("RGB")
    buffer = io.BytesIO()
    image.save(buffer, format="PDF", save_all=True, append_images=[image] * (pages - 1))
    return buffer.getvalue()


def test_pdf_validation(api):
    for value in (receipt_pdf(2), b"%PDF-broken"):
        response = api.post(
            "/driver-portal/receipts/extract",
            files={"photo": ("receipt.pdf", value, "application/pdf")},
        )
        assert response.status_code == 422
