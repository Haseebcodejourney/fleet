import csv
import os
import time
import re
import shutil
import subprocess
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from io import BytesIO, StringIO
from pathlib import Path

from PIL import Image, ImageFilter, ImageMath, ImageOps, UnidentifiedImageError


class ReceiptImageError(ValueError):
    pass


TOTAL_LABEL = re.compile(
    r"^\s*(grand\s+total|total\s+(?:due|paid|amount)|amount(?:\s+(?:due|paid|payable))?|"
    r"balance\s+due|net\s+(?:total|amount)|jumla(?:\s+kuu)?|toplam|t\s*o\s*t\s*a\s*l)\b", re.I
)
MONEY = re.compile(
    r"(?<![\w.,])(?:TZS|TSH|TShs?|USD|EUR|GBP|KES|KSH|TRY|TL|RP|IDR|\$|\u20ac|\u00a3)?\s*"
    r"(\d+(?:[ ,.'\u2019]\d{3})*(?:[.,]\d{1,2})?)(?![\w.,])", re.I
)
NUMERIC_DATE = re.compile(r"\b(\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.](?:\d{4}|\d{2}))\b")
NAMED_DATE = re.compile(
    r"\b(?:\d{1,2}[\s-]+[A-Za-z]{3,9}[,\s-]+\d{4}|"
    r"[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4})\b"
)
DATE_LABEL = re.compile(r"\b(?:receipt\s+date|transaction\s+date|date|tarehe|tar[i\u0131]h)\s*[:=]?", re.I)
TRUCK_TEXT = re.compile(
    r"\b(?:truck|unit|vehicle|registration|reg(?:istration)?\.?|plate)\s*"
    r"(?:(?:number|no\.?)\s*)?(?:[:#=-]\s*|\s+)([A-Z0-9]+(?:[ -][A-Z0-9]+){0,2})", re.I
)
EXPENSE_KEYWORDS = {
    "Fuel": r"\b(?:fuel|diesel|gasoline|unleaded|petrol)\b",
    "Maintenance": r"\b(?:maintenance|repair|oil\s+change|tires?|tyres?)\b",
    "Tolls": r"\b(?:tolls?|turnpike)\b",
    "Parking": r"\bparking\b",
}
FIELD_LABEL = re.compile(
    r"^(?:receipt|invoice|welcome|date|tarehe|tel|phone|www|tax|vat|tin|vrn|"
    r"subtotal|sub\s+total|total|grand|amount|cash|change|balance|truck|unit|vehicle|reg|plate)\b", re.I
)


def tesseract_executable() -> str:
    configured = os.environ.get("TESSERACT_CMD")
    if configured:
        return configured
    executable = shutil.which("tesseract")
    if executable:
        return executable
    # VS Code may still have its old PATH after the Windows installer completes.
    for base in (os.environ.get("ProgramFiles"), os.environ.get("ProgramFiles(x86)"),
                 str(Path(os.environ.get("LOCALAPPDATA", "")) / "Programs")):
        if base:
            candidate = Path(base) / "Tesseract-OCR" / "tesseract.exe"
            if candidate.is_file():
                return str(candidate)
    raise FileNotFoundError("Tesseract is not installed or configured")


def render_receipt_pdf(data: bytes) -> bytes:
    """Render a single page into a bounded PNG; never execute PDF attachments."""
    import pypdfium2 as pdfium

    try:
        with pdfium.PdfDocument(data) as document:
            if len(document) != 1:
                raise ReceiptImageError("Upload a single-page receipt PDF.")
            page = document[0]
            try:
                width, height = page.get_size()
                if min(width, height) <= 0:
                    raise ReceiptImageError("The receipt PDF has an invalid page size.")
                bitmap = page.render(scale=1800 / max(width, height))
                try:
                    output = BytesIO()
                    bitmap.to_pil().save(output, format="PNG")
                    return output.getvalue()
                finally:
                    bitmap.close()
            finally:
                page.close()
    except ReceiptImageError:
        raise
    except (pdfium.PdfiumError, ValueError, OSError) as exc:
        raise ReceiptImageError("Upload a readable, unencrypted single-page receipt PDF.") from exc


def read_receipt_text(image: bytes) -> str:
    if image.startswith(b"%PDF-"):
        image = render_receipt_pdf(image)
    try:
        with Image.open(BytesIO(image)) as original:
            if original.width * original.height > 16_000_000:
                raise ReceiptImageError("Receipt image must contain no more than 16 million pixels.")
            prepared = ImageOps.exif_transpose(original).convert("RGBA")
            background = Image.new("RGBA", prepared.size, "white")
            background.alpha_composite(prepared)
            grayscale = background.convert("L")
            prepared = ImageOps.autocontrast(grayscale)
            scale = min(max(1, 1400 / prepared.width), 4000 / max(prepared.size))
            if scale != 1:
                prepared = prepared.resize(tuple(max(1, round(n * scale)) for n in prepared.size), Image.Resampling.LANCZOS)
            prepared = ImageOps.expand(prepared, border=20, fill="white")
    except (UnidentifiedImageError, Image.DecompressionBombError, OSError, ValueError) as exc:
        if isinstance(exc, ReceiptImageError):
            raise
        raise ReceiptImageError("Upload a readable JPEG or PNG receipt photo.") from exc

    executable = tesseract_executable()
    deadline = time.monotonic() + 30
    candidates = []

    def recognize(picture: Image.Image, mode: int) -> tuple[str, float]:
        buffer = BytesIO()
        picture.save(buffer, format="PNG", dpi=(300, 300))
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            raise subprocess.TimeoutExpired(executable, 30)
        result = subprocess.run(
            [executable, "stdin", "stdout", "-l", "eng", "--psm", str(mode),
             "--dpi", "300", "tsv"],
            input=buffer.getvalue(), capture_output=True, check=True,
            timeout=min(15, remaining),
        )
        rows = csv.DictReader(StringIO(result.stdout.decode("utf-8", errors="replace")), delimiter="\t")
        lines = {}
        confidences = []
        for row in rows:
            word = row.get("text", "").strip()
            confidence = float(row.get("conf", -1))
            if confidence < 35 or not any(character.isalnum() for character in word):
                continue
            key = tuple(row.get(name) for name in ("page_num", "block_num", "par_num", "line_num"))
            lines.setdefault(key, []).append(word)
            confidences.append(confidence)
        return "\n".join(" ".join(words) for words in lines.values()), sum(confidences) / max(1, len(confidences))

    def try_candidate(picture: Image.Image, mode: int) -> bool:
        text, confidence = recognize(picture, mode)
        fields = extract_receipt_fields(text)
        # Text alone can be background handwriting. Require an identifiable
        # receipt amount or date before presenting extracted fields as a scan.
        meaningful = "amount" in fields or "receipt_date" in fields
        score = (200 * ("amount" in fields) + 150 * ("receipt_date" in fields) + confidence / 100)
        if meaningful:
            candidates.append((score, text))
        return "amount" in fields and "receipt_date" in fields

    if try_candidate(prepared, 6):
        return candidates[-1][1]
    # Sparse layout handles receipts whose columns defeated block segmentation.
    try_candidate(prepared, 11)
    # Normalize illumination locally to reveal faint thermal ink under shadows.
    # This is a fallback, so clear receipts keep their original recognition.
    blurred = grayscale.filter(ImageFilter.GaussianBlur(8))
    normalized = ImageMath.lambda_eval(
        lambda values: values["ink"] / (values["paper"] + 1) * 200,
        ink=grayscale.convert("F"), paper=blurred.convert("F"),
    ).convert("L")
    normalized = ImageOps.autocontrast(normalized, cutoff=1)
    scale = min(2, 4000 / max(normalized.size))
    normalized = normalized.resize(tuple(max(1, round(n * scale)) for n in normalized.size), Image.Resampling.BICUBIC)
    try_candidate(normalized, 6)
    if candidates:
        return max(candidates, key=lambda candidate: candidate[0])[1]
    raise ReceiptImageError("Could not identify a receipt total or date. Take a close, well-lit photo of the receipt without background handwriting, or enter the details manually.")


def parse_money(value: str) -> Decimal | None:
    value = re.sub(r"[\s'\u2019]", "", value)
    if "," in value and "." in value:
        decimal_separator = "," if value.rfind(",") > value.rfind(".") else "."
        thousands_separator = "." if decimal_separator == "," else ","
        value = value.replace(thousands_separator, "").replace(decimal_separator, ".")
    elif "," in value or "." in value:
        separator = "," if "," in value else "."
        parts = value.split(separator)
        if all(len(part) == 3 for part in parts[1:]):
            value = "".join(parts)
        elif len(parts) == 2 and len(parts[1]) in (1, 2):
            value = ".".join(parts)
        else:
            return None
    try:
        amount = Decimal(value)
    except InvalidOperation:
        return None
    return amount if 0 < amount <= Decimal("9999999999.99") else None


def parse_receipt_date(value: str, date_order: str) -> date | None:
    parts = re.split(r"[-/.]", value)
    if len(parts) == 3 and all(part.isdecimal() for part in parts):
        first, second, third = map(int, parts)
        if len(parts[0]) == 4:
            year, month, day = first, second, third
        else:
            year = third if len(parts[2]) == 4 else 2000 + third
            day, month = (first, second) if date_order == "DMY" else (second, first)
        try:
            return date(year, month, day)
        except ValueError:
            return None
    value = re.sub(r"[,\s-]+", " ", value.strip())
    for pattern in ("%d %B %Y", "%d %b %Y", "%B %d %Y", "%b %d %Y"):
        try:
            return datetime.strptime(value, pattern).date()
        except ValueError:
            pass
    return None


def extract_receipt_fields(text: str, date_order: str = "DMY") -> dict[str, str]:
    if date_order not in ("DMY", "MDY"):
        raise ValueError("Unsupported receipt date order")
    fields = {}
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    vendor_candidates = []
    for index, line in enumerate(lines[:8]):
        if DATE_LABEL.match(line) or TOTAL_LABEL.match(line) or re.match(r"^\W*(?:[A-Za-z]{0,2}\d{2,}|[A-Za-z]+[-/]\d+)", line):
            break
        if not re.search(r"[A-Za-z]{3,}", line) or FIELD_LABEL.match(line) or NUMERIC_DATE.search(line):
            continue
        if re.search(r"\b(?:alisveris|al[iı]sveris|dileriz|thank|te[sş]ekk|cad\.?|sht\.?|street|road|tel|vkno)\b", line, re.I):
            continue
        # Company names outrank greetings and slogans above a shop's header.
        company = bool(re.search(r"\b(?:ltd|limited|inc|llc|company|station|depot|parking|market|store)\b", line, re.I))
        letters = sum(character.isalpha() for character in line)
        if letters < 4 or letters < len(line.replace(" ", "")) / 2:
            continue
        vendor_candidates.append((company, -index, line))
    if vendor_candidates:
        fields["vendor"] = max(vendor_candidates)[2][:160]

    totals = []
    for index, line in enumerate(lines):
        label = TOTAL_LABEL.match(line)
        if not label:
            continue
        tail = line[label.end():].strip(" :=")
        if re.match(r"(?:kembalian|indirim|discount|refund)\b", tail, re.I):
            continue
        # Item counts are not amounts (including common OCR errors for "items").
        tail = re.sub(r"^\(\s*\d+\s*(?:items?|ites|iten)\s*\)\s*", "", tail, flags=re.I)
        without_currency = re.sub(r"\b(?:TZS|TSH|TSHS|USD|EUR|GBP|KES|KSH|TRY|TL|RP|IDR)\b", "", tail, flags=re.I)
        if re.search(r"[A-Za-z]", without_currency):
            continue
        # A total may be on the following line, but never take another labelled field.
        if not tail and index + 1 < len(lines) and re.fullmatch(
            r"(?:TZS|TSH|TShs?|USD|EUR|GBP|KES|KSH|TRY|TL|RP|IDR|[$\u20ac\u00a3*])?\s*[\d\s,.'\u2019]+(?:\s*(?:TZS|TSH|USD|EUR|GBP|KES|TRY|TL|RP|IDR))?", lines[index + 1], re.I
        ):
            tail = lines[index + 1]
        if re.search(r"-\s*(?:[$€£]\s*)?\d|\(\s*\d", tail):
            continue
        amounts = {amount for match in MONEY.finditer(tail) if (amount := parse_money(match[1])) is not None}
        if len(amounts) == 1:
            priority = 3 if re.match(r"grand|jumla\s+kuu", label[1], re.I) else 2 if re.match(r"total\b|jumla\b|amount", label[1], re.I) else 1
            totals.append((priority, amounts.pop()))
    if totals:
        priority = max(row[0] for row in totals)
        amounts = {amount for rank, amount in totals if rank == priority}
        if len(amounts) == 1:
            fields["amount"] = format(amounts.pop(), ".2f")

    dates = []
    for line in lines:
        if re.search(r"\b(?:expiry|expires|due\s+date|valid\s+until)\b", line, re.I):
            continue
        for pattern in (NUMERIC_DATE, NAMED_DATE):
            for match in pattern.finditer(line):
                parsed = parse_receipt_date(match[0], date_order)
                if parsed:
                    dates.append((bool(DATE_LABEL.search(line)), parsed))
    if dates:
        labelled = any(row[0] for row in dates)
        choices = {value for rank, value in dates if rank == labelled}
        if len(choices) == 1:
            fields["receipt_date"] = choices.pop().isoformat()

    categories = [category for category, pattern in EXPENSE_KEYWORDS.items() if re.search(pattern, text, re.I)]
    fields["expense_type"] = categories[0] if len(categories) == 1 else "Other"
    trucks = {re.sub(r"\s+", " ", match[1]).strip().upper() for match in TRUCK_TEXT.finditer(text)}
    if len(trucks) == 1:
        fields["truck_number"] = trucks.pop()[:64]
    return fields
