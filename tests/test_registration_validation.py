from datetime import date

import pytest
from pydantic import ValidationError

from api.models import MemberSaveRequest, MemberValidateRequest


def member(**overrides):
    data = {
        "pwd_id": "PWD-BTU-TEST-001",
        "first_name": "Test",
        "last_name": "Member",
        "birth_date": "1995-1-1",
        "sex": "Female",
        "civil_status": "Single",
        "voter_status": "Not Registered",
        "barangay": "Test Barangay",
        "membership_status": "Active",
        "disability_cats": "Visual Disability",
    }
    data.update(overrides)
    return data


def test_birth_date_normalizes_single_digit_month_and_day():
    req = MemberSaveRequest(**member(birth_date="1995-1-1"))
    assert req.birth_date == "1995-01-01"


def test_birth_date_accepts_two_digit_values():
    req = MemberSaveRequest(**member(birth_date="1995-01-09"))
    assert req.birth_date == "1995-01-09"


def test_birth_date_accepts_leap_day_on_leap_year():
    req = MemberSaveRequest(**member(birth_date="1996-2-29"))
    assert req.birth_date == "1996-02-29"


def test_birth_date_rejects_leap_day_on_non_leap_year():
    with pytest.raises(ValidationError):
        MemberSaveRequest(**member(birth_date="1995-2-29"))


@pytest.mark.parametrize("birth_date", ["1995-4-31", "1995-13-1", "1995-0-1", "1995-1-0"])
def test_birth_date_rejects_impossible_calendar_dates(birth_date):
    with pytest.raises(ValidationError):
        MemberSaveRequest(**member(birth_date=birth_date))


def test_birth_date_rejects_future_dates():
    future = date.today().replace(year=date.today().year + 1).isoformat()
    with pytest.raises(ValidationError):
        MemberSaveRequest(**member(birth_date=future))


def test_disability_categories_are_required_but_can_be_multiple():
    req = MemberSaveRequest(**member(disability_cats="Visual Disability, Physical Disability"))
    assert req.disability_cats == "Visual Disability, Physical Disability"


def test_empty_disability_categories_are_rejected():
    with pytest.raises(ValidationError):
        MemberSaveRequest(**member(disability_cats=""))


def test_validate_endpoint_also_normalizes_birth_date():
    req = MemberValidateRequest(
        pwd_id="PWD-BTU-TEST-001",
        first_name="Test",
        last_name="Member",
        birth_date="1995-1-1",
    )
    assert req.birth_date == "1995-01-01"
