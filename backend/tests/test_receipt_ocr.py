import io
import subprocess
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw, ImageFont

from app.models.driver import Driver
from app.routers import receipts
from app.services.receipt_ocr import (
    ReceiptImageError, extract_receipt_fields, read_receipt_text, tesseract_executable,
)


@pytest.mark.parametrize('total,expected', [
    ('TOTAL 120.50', '120.50'), ('AMOUNT: 120000', '120000.00'), ('TOTAL\nTZS 120,000', '120000.00'),
    ('TOTAL TSh 120,000.00', '120000.00'), ('TOTAL EUR 1.234,56', '1234.56'),
    ('TOTAL 1 234,56', '1234.56'), ('JUMLA 120000', '120000.00'),
    ('SUBTOTAL 100.00\nVAT 18.00\nGRAND TOTAL 118.00\nCASH 200.00\nCHANGE 82.00', '118.00'),
    ('TOTAL 100.00\nGRAND TOTAL 118.00', '118.00'),
])
def test_receipt_totals(total, expected):
    assert extract_receipt_fields('FUEL DEPOT\n' + total)['amount'] == expected


@pytest.mark.parametrize('value,expected', [
    ('02/12/2026', '2026-12-02'), ('13/12/2026', '2026-12-13'),
    ('2026-12-02', '2026-12-02'), ('02.12.2026', '2026-12-02'),
    ('02-12-26', '2026-12-02'), ('2 December 2026', '2026-12-02'),
    ('Dec 2, 2026', '2026-12-02'),
])
def test_day_first_dates(value, expected):
    assert extract_receipt_fields('FUEL DEPOT\nDate: ' + value)['receipt_date'] == expected


def test_us_date_format_is_explicit():
    text = 'FUEL DEPOT\nDate: 02/12/2026'
    assert extract_receipt_fields(text, 'MDY')['receipt_date'] == '2026-02-12'


def test_receipt_date_over_expiry_and_unlabelled_dates():
    fields = extract_receipt_fields('FUEL DEPOT\n2026-01-01\nDate: 02/12/2026\nExpiry date: 03/12/2026')
    assert fields['receipt_date'] == '2026-12-02'


def test_ambiguous_or_missing_fields_are_not_invented():
    fields = extract_receipt_fields('FUEL DEPOT\nTOTAL 100.00\nTOTAL 200.00\nDate: 31/02/2026')
    assert 'amount' not in fields
    assert 'receipt_date' not in fields
    assert 'truck_number' not in fields
    assert 'amount' not in extract_receipt_fields('FUEL DEPOT\nTOTAL\nVAT 18.00')


def test_extracts_expense_and_vehicle():
    fields = extract_receipt_fields('MWANZA FUEL STATION\nPetrol\nTruck number: T123-ABC\nTOTAL TZS 120,000\nDate: 02/12/2026')
    assert fields == {'vendor': 'MWANZA FUEL STATION', 'amount': '120000.00',
                      'receipt_date': '2026-12-02', 'expense_type': 'Fuel', 'truck_number': 'T123-ABC'}


def receipt_image():
    image = Image.new('RGB', (1000, 850), '#eeeeee')
    draw = ImageDraw.Draw(image)
    font_path = Path('C:/Windows/Fonts/arial.ttf')
    if not font_path.exists():
        font_path = Path('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf')
    font = ImageFont.truetype(str(font_path), 38) if font_path.exists() else ImageFont.load_default(size=38)
    text = 'MWANZA FUEL STATION\n\nRECEIPT\nDate: 02/12/2026\nTruck: T123-ABC\nDiesel\n\nTOTAL\nTZS 120,000.00\n\nThank you'
    draw.multiline_text((60, 50), text, fill='black', font=font, spacing=12)
    buffer = io.BytesIO()
    image.save(buffer, format='JPEG', quality=90)
    return buffer.getvalue()


def test_rejects_corrupt_image():
    with pytest.raises(ReceiptImageError):
        read_receipt_text(b'\x89PNG\r\n\x1a\nnot-an-image')


@pytest.fixture
def api():
    app = FastAPI()
    app.include_router(receipts.router)
    app.dependency_overrides[receipts.current_driver] = lambda: Driver(id=1)
    return TestClient(app)


def test_extract_requires_driver_authentication():
    app = FastAPI()
    app.include_router(receipts.router)
    response = TestClient(app).post('/driver-portal/receipts/extract', files={'photo': ('receipt.jpg', receipt_image(), 'image/jpeg')})
    assert response.status_code in (401, 403)


def test_extract_passes_date_preference(api, monkeypatch):
    monkeypatch.setattr(receipts, 'read_receipt_text', lambda _: 'FUEL DEPOT\nDate: 02/12/2026\nTOTAL 120.50')
    response = api.post('/driver-portal/receipts/extract', data={'date_order': 'MDY'}, files={'photo': ('receipt.jpg', receipt_image(), 'image/jpeg')})
    assert response.status_code == 200
    assert response.json()['receipt_date'] == '2026-02-12'
    assert api.post('/driver-portal/receipts/extract', data={'date_order': 'XYZ'}, files={'photo': ('receipt.jpg', receipt_image(), 'image/jpeg')}).status_code == 422


@pytest.mark.parametrize('failure,status', [
    (FileNotFoundError(), 503), (subprocess.TimeoutExpired('tesseract', 15), 504),
    (subprocess.CalledProcessError(1, 'tesseract'), 422), (ReceiptImageError('Invalid image'), 422),
])
def test_extract_failure_messages(api, monkeypatch, failure, status):
    def fail(_):
        raise failure
    monkeypatch.setattr(receipts, 'read_receipt_text', fail)
    response = api.post('/driver-portal/receipts/extract', files={'photo': ('receipt.jpg', receipt_image(), 'image/jpeg')})
    assert response.status_code == status


def test_real_tesseract_image_and_extract_endpoint(api):
    try:
        tesseract_executable()
    except FileNotFoundError:
        pytest.skip('Install Tesseract to run the real-engine integration test')
    response = api.post('/driver-portal/receipts/extract', files={'photo': ('receipt.jpg', receipt_image(), 'image/jpeg')})
    assert response.status_code == 200, response.text
    fields = response.json()
    assert fields['vendor'] == 'MWANZA FUEL STATION'
    assert fields['amount'] == '120000.00'
    assert fields['receipt_date'] == '2026-12-02'
    assert fields['expense_type'] == 'Fuel'
    assert fields['truck_number'] == 'T123-ABC'


def test_blank_ocr_result_is_not_reported_as_success(api, monkeypatch):
    monkeypatch.setattr(receipts, "read_receipt_text", lambda _: "  ")
    response = api.post("/driver-portal/receipts/extract", files={"photo": ("receipt.jpg", receipt_image(), "image/jpeg")})
    assert response.status_code == 422
    assert "No readable text" in response.json()["detail"]


def test_negative_refund_is_not_a_positive_expense():
    assert "amount" not in extract_receipt_fields("FUEL DEPOT\nTOTAL -120.50")


def test_turkish_receipt_total_ignores_subtotal_tax_and_discount():
    text = """iyi Alisverisler Dileriz.
CHINA PAZARLAMA LTD
Sht. Gazeteci Hasan Tahsin Cad. No:7
TARIH: 09.11.2026
ARA TOPLAM *4560,00
TOP. IND. *456,00-G
%10 TOPLAM Indirim
TOPKDV *373,09
TOPLAM *4104,00
KREDI KARTI *4104,00"""
    assert extract_receipt_fields(text) == {
        'vendor': 'CHINA PAZARLAMA LTD', 'amount': '4104.00',
        'receipt_date': '2026-11-09', 'expense_type': 'Other',
    }


@pytest.mark.parametrize('text', ['TOTAL (2 items) 120,000', 'TOTAL (2 ites) 120,000', 'T O T A L 120,000'])
def test_item_counts_and_spaced_total(text):
    assert extract_receipt_fields(text)['amount'] == '120000.00'


def test_unknown_total_labels_and_item_names_are_not_expenses_or_vendors():
    fields = extract_receipt_fields('OS71-1854 RLUS WANITA\nSHOPPING BAG\nTOTAL (2 items) 120,000\nTotal Keabalian 6')
    assert fields['amount'] == '120000.00'
    assert 'vendor' not in fields
    assert 'amount' not in extract_receipt_fields('TOTAL points 1234')


@pytest.mark.parametrize('value', ['1\u2019234,56', '\u20ac 1.234,56', '\u00a3 1234.56'])
def test_currency_and_typographic_grouping(value):
    assert extract_receipt_fields('TOTAL ' + value)['amount'] == '1234.56'


def receipt_pdf(pages=1):
    image = Image.open(io.BytesIO(receipt_image())).convert('RGB')
    buffer = io.BytesIO()
    image.save(buffer, format='PDF', save_all=True, append_images=[image] * (pages - 1), resolution=150, quality=100, subsampling=0)
    return buffer.getvalue()


def test_single_page_pdf_with_real_ocr(api):
    try:
        tesseract_executable()
    except FileNotFoundError:
        pytest.skip('Install Tesseract for the PDF integration test')
    response = api.post('/driver-portal/receipts/extract', files={'photo': ('receipt.pdf', receipt_pdf(), 'application/pdf')})
    assert response.status_code == 200, response.text
    assert response.json() == {'vendor': 'MWANZA FUEL STATION', 'amount': '120000.00',
                               'receipt_date': '2026-12-02', 'expense_type': 'Fuel', 'truck_number': 'T123-ABC'}


def test_pdf_validation(api):
    for value in (receipt_pdf(2), b'%PDF-broken'):
        response = api.post('/driver-portal/receipts/extract', files={'photo': ('receipt.pdf', value, 'application/pdf')})
        assert response.status_code == 422


def tsv(lines):
    header = 'level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext'
    rows = [header]
    for line_number, words in enumerate(lines, 1):
        for word_number, (word, confidence) in enumerate(words, 1):
            rows.append(f'5\t1\t1\t1\t{line_number}\t{word_number}\t0\t0\t10\t10\t{confidence}\t{word}')
    return ('\n'.join(rows)).encode()


def test_nonblank_background_triggers_layout_and_lighting_retries(monkeypatch):
    outputs = [tsv([[('scribble', 10)]]), tsv([[('noise', 10)]]),
               tsv([[('eg', 20), ('TOTAL', 85), ('120,000', 80)]])]
    calls = []
    def run(command, **kwargs):
        calls.append(command)
        return subprocess.CompletedProcess(command, 0, stdout=outputs.pop(0))
    monkeypatch.setattr('app.services.receipt_ocr.tesseract_executable', lambda: 'tesseract')
    monkeypatch.setattr('app.services.receipt_ocr.subprocess.run', run)
    assert extract_receipt_fields(read_receipt_text(receipt_image()))['amount'] == '120000.00'
    assert len(calls) == 3


def test_garbage_ocr_does_not_count_as_a_receipt(api, monkeypatch):
    monkeypatch.setattr('app.services.receipt_ocr.tesseract_executable', lambda: 'tesseract')
    monkeypatch.setattr('app.services.receipt_ocr.subprocess.run',
                        lambda command, **kwargs: subprocess.CompletedProcess(command, 0, stdout=tsv([[('scribble', 20)]])))
    response = api.post('/driver-portal/receipts/extract', files={'photo': ('receipt.jpg', receipt_image(), 'image/jpeg')})
    assert response.status_code == 422
    assert 'well-lit' in response.json()['detail']
