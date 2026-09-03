from datetime import datetime, date
from pydantic import BaseModel, Field, field_validator, model_validator
from typing import Optional, List


def _normalize_birth_date(value: str) -> str:
    """Validate a calendar date and return canonical YYYY-MM-DD."""
    if value is None:
        raise ValueError("Birth Date is required.")
    raw = str(value).strip()
    if not raw:
        raise ValueError("Birth Date is required.")

    # Accept canonical dates as well as single-digit month/day values such as
    # 1995-1-1. strptime performs strict calendar validation, including leap years.
    try:
        parsed = datetime.strptime(raw, "%Y-%m-%d").date()
    except ValueError as exc:
        raise ValueError(
            "Birth Date must be a real calendar date in YYYY-M-D or YYYY-MM-DD format."
        ) from exc

    if parsed > date.today():
        raise ValueError("Birth Date cannot be in the future.")

    return parsed.isoformat()

class MemberSaveRequest(BaseModel):
    pwd_id: str
    first_name: str
    middle_name: Optional[str] = ""
    last_name: str
    suffix: Optional[str] = ""
    birth_date: str
    sex: str
    disability_cats: Optional[str] = ""
    mobility_status: Optional[str] = ""
    remarks_notes: Optional[str] = ""
    disability_context: Optional[str] = ""
    barangay: str
    house_address: Optional[str] = ""
    skills: Optional[str] = ""
    membership_status: str
    status_effective_date: Optional[str] = ""
    education: Optional[str] = ""
    org_scope: Optional[str] = ""
    org_position: Optional[str] = ""
    is_update: bool = False
    original_id: Optional[str] = None
    guardian_name: Optional[str] = ""
    guardian_rel: Optional[str] = ""
    guardian_contact: Optional[str] = ""
    member_contact: Optional[str] = ""
    member_email: Optional[str] = ""
    blood_type: Optional[str] = ""
    voter_status: str
    photo_path: Optional[str] = ""
    civil_status: str

    @field_validator("birth_date")
    @classmethod
    def validate_birth_date(cls, value: str) -> str:
        return _normalize_birth_date(value)

    @field_validator("civil_status")
    @classmethod
    def validate_civil_status(cls, value: str) -> str:
        if not value or not value.strip():
            raise ValueError("Civil Status is required.")
        return value

    @field_validator("voter_status")
    @classmethod
    def validate_voter_status(cls, value: str) -> str:
        if not value or not value.strip():
            raise ValueError("Voter Status is required.")
        return value

    @model_validator(mode="after")
    def validate_disability_categories(self):
        if not self.disability_cats or not self.disability_cats.strip():
            raise ValueError("At least one disability category must be selected.")
        return self

class MemberValidateRequest(BaseModel):
    pwd_id: str
    first_name: str
    last_name: str
    birth_date: str
    is_update: bool = False
    original_id: Optional[str] = None
    member_contact: Optional[str] = ""

    @field_validator("birth_date")
    @classmethod
    def validate_birth_date(cls, value: str) -> str:
        return _normalize_birth_date(value)

class ExportRequest(BaseModel):
    fields: List[str]
    filter_text: str = ""
    active_only: bool = True
    filter_barangay: Optional[str] = None
    filter_civil: Optional[str] = None
    filter_gender: Optional[str] = None
    filter_disability: Optional[str] = None
    filter_education: Optional[str] = None
    filter_voter: Optional[str] = None
    filter_role: Optional[str] = None
    filter_skill: Optional[str] = None


class ProgramCreateRequest(BaseModel):
    name: str
    start_date: str
    end_date: str
    category: str
    location: str
    remarks: Optional[str] = ""
    skin: Optional[str] = ""
    participant_label: Optional[str] = "Member"
    purpose: Optional[str] = ""
    funding: Optional[str] = ""
    initiators: Optional[str] = ""
    organizers: Optional[str] = ""

class ProgramUpdateRequest(BaseModel):
    name: str
    participant_label: str
    purpose: Optional[str] = ""
    funding: Optional[str] = ""
    initiators: Optional[str] = ""
    organizers: Optional[str] = ""
    remarks: Optional[str] = ""
    skin: Optional[str] = ""
    category: Optional[str] = ""

class SessionCreateRequest(BaseModel):
    date_str: str
    desc: str
    duration: Optional[str] = "1 day"
    title: Optional[str] = ""
    location: Optional[str] = ""
    encoded_by: Optional[str] = "System"
    
class SessionUpdateRequest(BaseModel):
    date_str: str
    desc: str
    title: Optional[str] = ""
    location: Optional[str] = ""
    encoded_by: Optional[str] = "System"

class AttendanceAddRequest(BaseModel):
    pwd_id: str
    notes: Optional[str] = ""

class BatchAttendanceRequest(BaseModel):
    pwd_ids: List[str]

class SessionVoidRequest(BaseModel):
    reason: str
    user: Optional[str] = "System"
