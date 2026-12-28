from app.models.user import User
from app.models.company import Company
from app.models.compliance_access import Depot, ComplianceRoleAssignment, UserDepot, DriverDepot, VehicleDepot
from app.models.compliance_document import (
    ComplianceRequirement, ComplianceTemplate, ComplianceTemplateItem, VehicleDocument, DriverDocumentReview,
)
from app.models.truck import Truck
from app.models.driver import Driver
from app.models.driver_access import DriverAccess
from app.models.driver_document import DriverDocument
from app.models.trip import Trip
from app.models.route import FleetRoute
from app.models.maintenance import MaintenanceService
from app.models.ifta import IFTARecord
from app.models.alert import Alert
from app.models.geofence import Geofence
from app.models.maintenance_schedule import MaintenanceSchedule
from app.models.telemetry_event import TelemetryEvent
from app.models.eld_connection import EldConnection
from app.models.contact_inquiry import ContactInquiry
from app.models.eld_data import (
	EldDvir,
	EldFaultCode,
	EldGeofenceEvent,
	EldHosClock,
	EldHosLog,
	EldIftaMileage,
	EldSafetyEvent,
	EldVehicleStat,
)

__all__ = [
	"User",
	"Company",
	"Truck",
	"Driver",
	"DriverAccess",
	"DriverDocument",
	"Trip",
	"FleetRoute",
	"MaintenanceService",
	"IFTARecord",
	"Alert",
	"Geofence",
	"MaintenanceSchedule",
	"TelemetryEvent",
	"EldConnection",
	"ContactInquiry",
	"EldHosLog",
	"EldHosClock",
	"EldVehicleStat",
	"EldFaultCode",
	"EldDvir",
	"EldSafetyEvent",
	"EldIftaMileage",
	"EldGeofenceEvent",
]
