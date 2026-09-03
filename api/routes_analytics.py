from fastapi import APIRouter, Query, Request, HTTPException
from typing import Optional, List
import database
from datetime import datetime
from .analytics_calculations import (
    OVERLAP_PIVOTS,
    add_percentages,
    build_metadata,
    validate_supported_pivot,
    has_multi_value,
    split_multi_value,
    is_current_operational_member_status,
    is_historical_service_member_status,
)
from .analytics_validation import validate_analytics_result, get_analytics_data_quality_summary

router = APIRouter(prefix="/api/analytics", tags=["analytics"])

def _calculate_age(birth_date_str: str) -> int:
    if not birth_date_str: return -1
    try:
        bdate = datetime.strptime(birth_date_str, "%Y-%m-%d").date()
        today = datetime.today().date()
        return today.year - bdate.year - ((today.month, today.day) < (bdate.month, bdate.day))
    except (ValueError, TypeError):
        return -1

def _get_age_segment(age: int) -> str:
    if age < 0: return "Unknown Age"
    if age <= 5: return "Foundational (0-5)"
    if age <= 17: return "School-Age (6-17)"
    if age <= 59: return "Workforce (18-59)"
    return "Seniors (60+)"


def _matches_age_segment(age: int, requested_segment: str) -> bool:
    """Return True only when a known age falls inside the requested range."""
    if age < 0:
        return False
    if "Foundational" in requested_segment:
        return 0 <= age <= 5
    if "School-Age" in requested_segment:
        return 6 <= age <= 17
    if "Workforce" in requested_segment:
        return 18 <= age <= 59
    if "Seniors" in requested_segment or "Senior" in requested_segment:
        return age >= 60
    return True


def _get_workforce_segment(age: int) -> str:
    """Return the reporting segment without misclassifying unknown ages."""
    if age < 0:
        return "Unknown Age"
    if age < 15:
        return "Minors (0-14)"
    if age <= 24:
        return "Young Workforce (15-24)"
    if age <= 59:
        return "Established Workforce (25-59)"
    return "Retirees (60+)"


def _has_recorded_skill(value) -> bool:
    return bool(value is not None and str(value).strip())

@router.get("/report")
def generate_report(
    subject: str = Query("Everyone", max_length=30),
    program_id: Optional[int] = Query(None, ge=1),
    sex: Optional[str] = Query(None, max_length=100),
    disability: Optional[str] = Query(None, max_length=200),
    skill: Optional[str] = Query(None, max_length=200),
    age_segment: Optional[str] = Query(None, max_length=100),
    voter: Optional[str] = Query(None, max_length=100),
    civil_status: Optional[str] = Query(None, max_length=100),
    include_unskilled: bool = Query(True),
    time_period: Optional[str] = Query("All Time", max_length=50),
    barangay: Optional[str] = Query(None, max_length=150),
    pivot: str = Query("Barangay", max_length=100)
):
    """
    Core engine for the Analytics Dashboard.
    Filters the population down based on parameters, then groups (pivots) them by the requested category.
    """
    try:
        validate_supported_pivot(subject, pivot)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    is_service_mode = subject == "Service"
    if is_service_mode:
        svc_data = database.get_service_analytics_data()
        raw_data = svc_data['transactions']
        total_db_count = svc_data['total_services']
    else:
        raw_data = database.get_analytics_data()['all_members']
        total_db_count = len(raw_data)
    
    filtered_people = set()
    
    aggregated = {} # Replaced defaultdict to prevent typing errors
    total_observations = 0
    filtered_service_transactions = 0
    is_overlap_view = pivot in OVERLAP_PIVOTS
    
    for row in raw_data:
        # Normalize Data Extraction based on source
        if is_service_mode:
            p_id, p_program_id, p_name, s_date, s_cat, r_sex, r_brgy, r_dob, r_skill, r_disab, r_civil, r_edu, r_voter = row
            r_solo = 0
        else:
            p_id = row[0]
            r_dob = row[5]
            r_sex = row[6]
            r_civil = row[7]
            r_solo = row[8] if len(row) > 8 else 0
            r_disab = row[9]
            r_brgy = row[12]
            r_skill = row[14]
            r_status = row[15]
            r_edu = row[16]
            r_voter = row[25] if len(row) > 25 else "Unknown"
            
            if not is_current_operational_member_status(r_status): continue

        # --- Base Filters ---
        if is_service_mode:
            if program_id is not None and p_program_id != program_id:
                continue

            if time_period and time_period != "All Time" and time_period != "All":
                try:
                    s_year = datetime.strptime(str(s_date)[:10], "%Y-%m-%d").year
                except (ValueError, TypeError):
                    # A record with an invalid date cannot be reliably assigned to a requested time period.
                    continue
                current_year = datetime.now().year
                if time_period == "This Year" and s_year != current_year: continue
                elif time_period == "Last Year" and s_year != (current_year - 1): continue
                elif time_period.isdigit() and s_year != int(time_period): continue
                elif not (time_period in ("This Year", "Last Year") or time_period.isdigit()):
                    continue

        if sex and sex != "All Sexes" and sex != "All" and r_sex != sex: continue
        if disability and disability != "All Disability Types" and disability != "All" and not has_multi_value(r_disab, disability): continue
        if voter and voter != "All Voter Statuses" and voter != "All" and r_voter != voter: continue
        if barangay and barangay != "All Barangays" and barangay != "All" and r_brgy != barangay: continue
        
        # Skill Filter with explicit Unskilled Handle
        if skill and skill != "All Skills" and skill != "All":
            has_no_skill = not _has_recorded_skill(r_skill)
            if has_no_skill:
                if not include_unskilled:
                    continue
            elif not has_multi_value(r_skill, skill):
                continue

        # Age Segment Filter
        if age_segment and age_segment != "All Ages" and age_segment != "All":
            age = _calculate_age(r_dob)
            if not _matches_age_segment(age, age_segment):
                continue
            
        # Civil Status Filter (handles "Solo Parent" selection)
        if civil_status and civil_status != "All Statuses" and civil_status != "All":
            if r_civil != civil_status: continue

        # Passed all filters!
        filtered_people.add(p_id)
        if is_service_mode:
            # One raw service row represents exactly one valid service transaction.
            # This remains separate from multi-value attribute assignment counts.
            filtered_service_transactions += 1
        
        # --- Grouping (Pivot) ---
        pivot_val = "Unknown"
        if pivot == "Barangay": pivot_val = r_brgy
        elif pivot == "Sex": pivot_val = r_sex
        elif pivot == "Education Level" or pivot == "Education": pivot_val = r_edu
        elif pivot == "Civil Status":
            # If they are marked as solo parent but the text says something else, 
            # we respect the text field first, but if text is null/unknown we can fall back.
            # But usually, it's just the r_civil value.
            pivot_val = r_civil if r_civil else "Unknown"
        elif pivot == "Age Segments (Strict)": 
            pivot_val = _get_age_segment(_calculate_age(r_dob))
        elif pivot == "Workforce Segments (PSA)":
            age = _calculate_age(r_dob)
            pivot_val = _get_workforce_segment(age)
        elif pivot == "Voter Status":
            pivot_val = r_voter if r_voter else "Unknown"
        elif pivot == "Year (Growth Trend)" and is_service_mode:
            try: pivot_val = str(datetime.strptime(str(s_date)[:10], "%Y-%m-%d").year)
            except (ValueError, TypeError): pass
        elif pivot == "Month (Seasonality)" and is_service_mode:
            try: pivot_val = datetime.strptime(str(s_date)[:10], "%Y-%m-%d").strftime("%B")
            except (ValueError, TypeError): pass
        elif pivot == "Day of Week (Operational)" and is_service_mode:
            try: pivot_val = datetime.strptime(str(s_date)[:10], "%Y-%m-%d").strftime("%A")
            except (ValueError, TypeError): pass
            
        # Handle overlaps (comma-separated multi-select attributes).
        # Counts represent attribute assignments; percentages for these views
        # will use filtered unique people as the denominator.
        if is_overlap_view:
            target_str = r_disab if pivot == "Disability Type" else r_skill
            text = "" if target_str is None else str(target_str).strip()
            if not text:
                if pivot == "Skill" and not include_unskilled:
                    continue
                label = "No Skills Recorded" if pivot == "Skill" else "Unspecified"
                aggregated[label] = aggregated.get(label, 0) + 1
                total_observations += 1
            else:
                # A single valid service transaction should contribute at most
                # once to each attribute category. De-duplicate repeated tokens
                # within the stored comma-separated field so malformed/repeated
                # values cannot inflate the service-attribute metric.
                for item in dict.fromkeys(split_multi_value(text)):
                    aggregated[item] = aggregated.get(item, 0) + 1
                    total_observations += 1
        else:
            aggregated[pivot_val] = aggregated.get(pivot_val, 0) + 1
            total_observations += 1

    # Format Results
    results = [{"label": k if k else "Unspecified", "count": v} for k, v in aggregated.items()]
    
    # Sort: Descending by count, then alphabetically
    results.sort(key=lambda x: (-x['count'], x['label']))

    population_label = "Active Member Population" if not is_service_mode else "Valid Service Transactions"
    metadata = build_metadata(
        subject=subject,
        pivot=pivot,
        database_total=total_db_count,
        total_people=len(filtered_people),
        total_observations=total_observations,
        excluded=total_db_count - len(filtered_people) if not is_service_mode else 0,
        population_label=population_label,
        service_transactions_valid=(filtered_service_transactions if is_service_mode else None),
    )

    if is_service_mode:
        people_served = len(filtered_people)
        service_transactions = filtered_service_transactions
        metadata["service_summary"] = {
            "people_served": people_served,
            "valid_service_transactions": service_transactions,
            "average_transactions_per_person": (
                round(service_transactions / people_served, 2)
                if people_served > 0 else 0.0
            ),
            "definitions": {
                "people_served": "Unique people with at least one valid service transaction in the filtered service set.",
                "valid_service_transactions": "Each legitimate attendance/service occurrence in a non-voided session counts once.",
                "average_transactions_per_person": "Valid service transactions divided by unique people served; this is a descriptive average, not a percentage.",
            },
        }
        metadata["filter_semantics"]["service_status_rule"] = (
            "Current membership status does not remove a person's historical valid service transactions."
        )
        metadata["filter_semantics"]["historical_service_status_scope"] = {
            "recognized_statuses": sorted(
                {
                    "Active",
                    "Inactive",
                    "Deceased",
                    "Transferred Residence",
                }
            ),
            "rule": "Valid service history is retained across recognized current member statuses; validity is determined by the service/session record, not current membership status.",
        }

    results = add_percentages(results, metadata["metric"]["denominator"])
    metadata["validation"] = validate_analytics_result(results, metadata)
    metadata["data_quality"] = get_analytics_data_quality_summary(database.get_db_path())
    return {"results": results, "metadata": metadata}


@router.get("/drilldown")
def execute_drilldown(
    drilldown_pivot: str = Query(..., max_length=100),
    drilldown_value: str = Query(..., max_length=200),
    subject: str = Query("Everyone", max_length=30),
    program_id: Optional[int] = Query(None, ge=1),
    sex: Optional[str] = Query(None),
    disability: Optional[str] = Query(None),
    skill: Optional[str] = Query(None),
    age_segment: Optional[str] = Query(None),
    voter: Optional[str] = Query(None),
    civil_status: Optional[str] = Query(None),
    include_unskilled: str = Query("true"),
    time_period: Optional[str] = Query("All Time"),
    barangay: Optional[str] = Query(None)
):
    """
    Returns specific member records when a user clicks a bar chart element.
    It reapplies the global filters, PLUS the specific pivot condition.
    """
    try:
        validate_supported_pivot(subject, drilldown_pivot)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    is_service_mode = subject == "Service"
    raw_data = database.get_service_analytics_data()['transactions'] if is_service_mode else database.get_analytics_data()['all_members']
    
    matching_members = []
    
    for row in raw_data:
        # Declare all variables up front with safe defaults to prevent NameError
        r_dob = None
        r_voter = "Unknown"
        r_civil = "Unknown"
        r_edu = "Unknown"
        r_status = "Active"
        r_brgy = None
        r_skill = None
        r_disab = None
        
        if is_service_mode:
            p_id, p_program_id, p_name, s_date, s_cat, r_sex, r_brgy, r_dob, r_skill, r_disab, r_civil, r_edu, r_voter = row
        else:
            p_id = row[0]
            r_dob = row[5]
            r_sex = row[6]
            r_civil = row[7]
            r_solo = row[8] if len(row) > 8 else 0
            r_disab = row[9]
            r_brgy = row[12]
            r_skill = row[14]
            r_status = row[15]
            r_edu = row[16]
            r_voter = row[25] if len(row) > 25 else "Unknown"
        
        # 1. Base Global Filters — service vs member
        if is_service_mode:
            if program_id is not None and p_program_id != program_id:
                continue
                
            if time_period and time_period != "All Time" and time_period != "All":
                try:
                    s_year = datetime.strptime(str(s_date)[:10], "%Y-%m-%d").year
                except (ValueError, TypeError):
                    continue
                current_year = datetime.now().year
                if time_period == "This Year" and s_year != current_year: continue
                elif time_period == "Last Year" and s_year != (current_year - 1): continue
                elif time_period.isdigit() and s_year != int(time_period): continue
                elif not (time_period in ("This Year", "Last Year") or time_period.isdigit()):
                    continue
        else:
            # Skip inactive/deceased/transferred members
            if not is_current_operational_member_status(r_status): continue
            
        if sex and sex != "All Sexes" and sex != "All" and r_sex != sex: continue
        if disability and disability != "All Disability Types" and disability != "All" and not has_multi_value(r_disab, disability): continue
        if voter and voter != "All Voter Statuses" and voter != "All" and r_voter != voter: continue
        if barangay and barangay != "All Barangays" and barangay != "All" and r_brgy != barangay: continue
        
        if age_segment and age_segment != "All Ages" and age_segment != "All":
            age = _calculate_age(r_dob)
            if not _matches_age_segment(age, age_segment): continue
            
        if civil_status and civil_status != "All Statuses" and civil_status != "All":
            if r_civil != civil_status: continue
                
        if skill and skill != "All Skills" and skill != "All":
            has_no_skill = not _has_recorded_skill(r_skill)
            if has_no_skill:
                # FormData sends strings 'true'/'false'
                _include = str(include_unskilled).lower() == 'true'
                if not _include: continue
            elif not has_multi_value(r_skill, skill): 
                continue
                
        # 2. The Drilldown Filter (The specific bar clicked)
        match = False
        
        # Helper to check if a value is effectively "Unspecified"
        is_unspecified = drilldown_value in ["Unspecified", "None/Unspecified", "(Unspecified)", "No Skills Recorded", ""]

        if drilldown_pivot == "Barangay":
            if r_brgy == drilldown_value or (not r_brgy and is_unspecified): match = True
        elif drilldown_pivot == "Sex":
            if r_sex == drilldown_value or (not r_sex and is_unspecified): match = True
        elif drilldown_pivot == "Education Level" or drilldown_pivot == "Education":
            if r_edu == drilldown_value or (not r_edu and is_unspecified): match = True
        elif drilldown_pivot == "Civil Status":
            if r_civil == drilldown_value or (not r_civil and is_unspecified): match = True
        elif drilldown_pivot == "Age Segments (Strict)":
            seg = _get_age_segment(_calculate_age(r_dob))
            if seg == drilldown_value or (seg == "Unknown Age" and is_unspecified): match = True
        elif drilldown_pivot == "Workforce Segments (PSA)":
            age = _calculate_age(r_dob)
            seg = _get_workforce_segment(age)
            if seg == drilldown_value: match = True
        elif drilldown_pivot == "Voter Status":
            if r_voter == drilldown_value or (not r_voter and is_unspecified): match = True
        elif drilldown_pivot == "Year (Growth Trend)" and is_service_mode:
            try:
                if str(datetime.strptime(str(s_date)[:10], "%Y-%m-%d").year) == drilldown_value: match = True
            except (ValueError, TypeError): pass
        elif drilldown_pivot == "Month (Seasonality)" and is_service_mode:
            try:
                if datetime.strptime(str(s_date)[:10], "%Y-%m-%d").strftime("%B") == drilldown_value: match = True
            except (ValueError, TypeError): pass
        elif drilldown_pivot == "Day of Week (Operational)" and is_service_mode:
            try:
                if datetime.strptime(str(s_date)[:10], "%Y-%m-%d").strftime("%A") == drilldown_value: match = True
            except (ValueError, TypeError): pass
        elif drilldown_pivot == "Disability Type":
            if is_unspecified and not r_disab: match = True
            elif has_multi_value(r_disab, drilldown_value): match = True
        elif drilldown_pivot == "Skill":
            if is_unspecified and not r_skill: match = True
            elif has_multi_value(r_skill, drilldown_value): match = True
            
        if match:
            matching_members.append(row)
            
    # For UI: map service rows to member records for display. Service drill-down
    # intentionally preserves one UI row per matching service transaction; people
    # may appear multiple times because repeated service participation is real data.
    all_m = database.get_analytics_data()['all_members']
    member_dict = {m[0]: m for m in all_m}

    ui_list = []
    seen_people = set()

    for row in matching_members:
        if is_service_mode:
            p_id, p_program_id, p_name, s_date, s_cat, r_sex, r_brgy, r_dob, r_skill, r_disab, r_civil, r_edu, r_voter = row
            m_full = member_dict.get(p_id)
            if not m_full:
                continue

            fake_row = [None] * 27
            fake_row[0] = p_id
            fake_row[1] = m_full[1]
            fake_row[3] = m_full[3]
            fake_row[12] = r_brgy
            fake_row[15] = m_full[15]
            fake_row[6] = f"Serviced: {p_name} ({str(s_date)[:10]})"
            fake_row[26] = m_full[26]
            ui_list.append(fake_row)
            seen_people.add(p_id)
        else:
            # People Analytics is always person-level: one record per person.
            if row[0] in seen_people:
                continue
            seen_people.add(row[0])
            ui_list.append(row)

    ui_list.sort(key=lambda x: (x[3] or "", x[1] or "", x[6] or ""))

    # The drill-down result carries its own metric contract. This is important
    # because a visible record count is not always the same thing as the chart
    # metric (e.g. an attribute-assignment chart can be backed by transactions).
    if is_service_mode:
        if drilldown_pivot in OVERLAP_PIVOTS:
            metric = {
                "unit_of_analysis": "valid_service_transaction",
                "category_count_type": "service_transaction_with_attribute",
                "count": len(matching_members),
                "count_label": "valid service transactions involving this attribute",
                "unique_people_count": len(seen_people),
                "overlap_allowed": True,
            }
        else:
            metric = {
                "unit_of_analysis": "valid_service_transaction",
                "category_count_type": "service_transaction",
                "count": len(matching_members),
                "count_label": "valid service transactions",
                "unique_people_count": len(seen_people),
                "overlap_allowed": False,
            }
    else:
        is_attribute = drilldown_pivot in OVERLAP_PIVOTS
        metric = {
            "unit_of_analysis": "unique_person",
            "category_count_type": "unique_person_with_attribute" if is_attribute else "unique_person",
            "count": len(ui_list),
            "count_label": "people with this attribute" if is_attribute else "people",
            "unique_people_count": len(ui_list),
            "overlap_allowed": is_attribute,
        }

    return {
        "members": ui_list,
        "count": metric["count"],
        "people_count": metric["unique_people_count"],
        "metric": metric,
    }
