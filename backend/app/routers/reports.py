import csv
import io
from datetime import date

from fastapi import APIRouter, Depends, Query
from fastapi.responses import JSONResponse, Response
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.models.user import User
from app.services.compliance_access import is_read_only_compliance_user
from app.services.reports import ReportKind, build_organisation_overview, build_report

router = APIRouter(prefix="/reports", tags=["reports"])


def _csv_cell(value):
    if value is None:
        return "Not recorded"
    if isinstance(value, str) and value.lstrip().startswith(("=", "+", "-", "@")):
        return "'" + value
    if isinstance(value, str) and value.startswith(("\t", "\r", "\n")):
        return "'" + value
    return value


@router.get("/overview")
def organisation_overview(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    result = build_organisation_overview(db, user)
    return JSONResponse(
        content=result,
        headers={"Cache-Control": "private, no-store", "X-Compliance-Read-Only": str(is_read_only_compliance_user(db, user)).lower()},
    )


@router.get("/{report_kind}")
def report(report_kind: ReportKind, from_date: date | None = None, to_date: date | None = None,
           depot_id: int | None = Query(None, gt=0), vehicle_id: int | None = Query(None, gt=0),
           driver_id: int | None = Query(None, gt=0), status: str | None = Query(None, max_length=50),
           export: bool = False, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    result = build_report(db, user, report_kind, from_date, to_date, depot_id, vehicle_id, driver_id, status)
    if not export:
        return JSONResponse(content=result, headers={"Cache-Control": "private, no-store"})
    output = io.StringIO(newline="")
    writer = csv.writer(output)

    def write(*values):
        writer.writerow([_csv_cell(value) for value in values])

    write("Report", result["report"])
    write("Generated at (UTC)", result["generated_at"])
    write("Period from", result["period"]["from"] or "Unbounded")
    write("Period to", result["period"]["to"] or "Unbounded")
    for key, value in result["filters"].items():
        write("Filter " + key, value if value is not None else "All accessible")
    for source in result["data_sources"]:
        write("Data source", source)
    for note in result["notes"]:
        write("Note", note)
    write("Summary records", result["summary"]["records"])
    write("Audit events in period", result["summary"]["audit_events_in_period"])
    if result["summary"]["maintenance_cost_raw"] is not None:
        write("Maintenance cost (raw; currency not recorded)", result["summary"]["maintenance_cost_raw"])
    for name, count in result["summary"]["by_status"].items():
        write("Status " + name, count)
    for name, count in result["summary"]["by_kind"].items():
        write("Record type " + name, count)
    write()
    fields = ("source", "source_id", "kind", "record_id", "record_name", "depot", "date", "status", "detail", "cost")
    write(*fields)
    for row in result["records"]:
        write(*(row[field] for field in fields))
    return Response(content="\ufeff" + output.getvalue(), media_type="text/csv; charset=utf-8",
                    headers={"Content-Disposition": f'attachment; filename="{report_kind}.csv"',
                             "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"})
