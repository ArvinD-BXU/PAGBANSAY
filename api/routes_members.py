from fastapi import APIRouter, HTTPException, Query, File, UploadFile
from fastapi.responses import StreamingResponse
import os
import shutil
from typing import Optional
import database
import csv
import io
from PIL import Image, ImageOps
from api.models import MemberSaveRequest, ExportRequest, MemberValidateRequest
from api.excel_exporter import generate_records_live_excel, LiveExcelRecordsRequest

router = APIRouter(prefix="/api/members", tags=["members"])

@router.get("")
def search_members(
    filter_text: str = "", 
    active_only: bool = True,
    filter_barangay: Optional[str] = None,
    filter_civil: Optional[str] = None,
    filter_gender: Optional[str] = None,
    filter_disability: Optional[str] = None,
    filter_education: Optional[str] = None,
    filter_voter: Optional[str] = None,
    filter_role: Optional[str] = None,
    filter_skill: Optional[str] = None
):
    """Search for members based on various UI filters."""
    rows = database.search_members(
        filter_text, active_only, filter_barangay, filter_civil, filter_gender, 
        filter_disability, filter_education, filter_voter, filter_role, filter_skill
    )
    return {"members": rows}

@router.get("/{pwd_id}")
def get_member(pwd_id: str):
    """Get complete details for a single member."""
    row = database.get_member_details(pwd_id)
    if not row:
        raise HTTPException(status_code=404, detail="Member not found")
    return {"member": row}

@router.get("/{pwd_id}/history")
def get_member_history(pwd_id: str):
    """Retrieve the service/participation history of a member."""
    rows = database.get_member_service_history(pwd_id)
    return {"history": rows}

@router.post("/validate")
def validate_member(req: MemberValidateRequest):
    """
    Pre-save validation for PWD ID and Person Identity (Triple Lock / Gestalt).
    """
    # 1. Check ID Conflict / Migration
    # Returns row (pwd_id, first_name, last_name) if conflict exists
    id_conflict = database.check_id_conflict(req.pwd_id, exclude_original=req.original_id if req.is_update else None)
    
    # 2. Check Identity Discovery (Triple Lock & Fuzzy Match)
    # Returns list of rows (pwd_id, first_name, last_name, barangay)
    identity_matches = database.check_duplicate_person(req.first_name, req.last_name, req.birth_date)
    
    # Filter out the person themselves if it's an update, so we don't flag the record we are editing
    if req.is_update and identity_matches:
        identity_matches = [m for m in identity_matches if str(m[0]) != str(req.original_id)]

    # 3. Check Contact Number reuse (soft warning, not a hard block)
    phone_matches = []
    if req.member_contact and req.member_contact.strip():
        phone_matches = database.check_duplicate_phone(
            req.member_contact,
            exclude_original=req.original_id if req.is_update else None
        )

    return {
        "id_conflict": id_conflict,
        "identity_matches": identity_matches,
        "phone_matches": phone_matches,
        "is_migration": (
            req.is_update
            and database.normalize_id(req.pwd_id) != database.normalize_id(req.original_id)
            and not id_conflict
        )
    }

@router.post("")
def save_member(member: MemberSaveRequest):
    """Create or update a member record. 
    This automatically triggers the internal audit logs via database.py."""
    success, msg = database.save_member(
        pwd_id=member.pwd_id,
        first=member.first_name,
        middle=member.middle_name,
        last=member.last_name,
        suffix=member.suffix,
        dob=member.birth_date,
        sex=member.sex,
        disability_str=member.disability_cats,
        mobility_status=member.mobility_status,
        remarks=member.remarks_notes,
        disability_context=member.disability_context,
        barangay=member.barangay,
        address=member.house_address,
        skills_str=member.skills,
        vital_status=member.membership_status,
        status_effective_date=member.status_effective_date,
        education=member.education,
        org_scope=member.org_scope,
        org_position=member.org_position,
        is_update=member.is_update,
        original_id=member.original_id,
        guardian_name=member.guardian_name,
        guardian_rel=member.guardian_rel,
        guardian_contact=member.guardian_contact,
        member_contact=member.member_contact,
        member_email=member.member_email,
        blood_type=member.blood_type,
        voter_status=member.voter_status,
        photo_path=member.photo_path,
        civil_status=member.civil_status
    )
    if not success:
        raise HTTPException(status_code=400, detail=msg)
    return {"status": "success", "message": msg}

@router.post("/{pwd_id}/upload")
async def upload_member_photo(pwd_id: str, file: UploadFile = File(...)):
    """Upload and save a member's photo, overwriting any existing one."""
    try:
        if not file.content_type.startswith('image/'):
            raise HTTPException(status_code=400, detail="File must be an image type")
            
        # Get dynamic storage path (Portable vs Installed)
        storage_path = database.get_storage_path()
        if not storage_path:
            raise HTTPException(status_code=500, detail="Storage path not configured")
            
        # Create triple-folder architecture
        master_dir = os.path.join(storage_path, "master")
        preview_dir = os.path.join(storage_path, "preview")
        excel_dir = os.path.join(storage_path, "excel")
        
        os.makedirs(master_dir, exist_ok=True)
        os.makedirs(preview_dir, exist_ok=True)
        os.makedirs(excel_dir, exist_ok=True)
            
        # Sanitize PWD ID for filename safety
        safe_id = "".join(c for c in pwd_id if c.isalnum() or c in ('-', '_'))
        
        # We always standardize to .jpg for efficiency and safety
        filename = f"{safe_id}.jpg"
        
        master_path = os.path.join(master_dir, filename)
        preview_path = os.path.join(preview_dir, filename)
        excel_path = os.path.join(excel_dir, filename)
        
        # Read the uploaded file into Pillow, handle EXIF rotation
        image = Image.open(file.file)
        image = ImageOps.exif_transpose(image)
        
        # Convert to RGB if it has an alpha channel (like PNG) or is CMYK
        if image.mode in ("RGBA", "P"):
            image = image.convert("RGB")
            
        # 1. Save maximum quality Master file (800x800 Max)
        master_img = image.copy()
        master_img.thumbnail((800, 800), Image.Resampling.LANCZOS)
        master_img.save(master_path, "JPEG", quality=90)
        
        # 2. Save lightweight Preview file (300x300 Max)
        preview_img = image.copy()
        preview_img.thumbnail((300, 300), Image.Resampling.LANCZOS)
        preview_img.save(preview_path, "JPEG", quality=85)
        
        # 3. Save Excel optimized micro-thumb (75x75 Padded/Contain)
        excel_img = image.copy()
        excel_img.thumbnail((75, 75), Image.Resampling.LANCZOS)
        
        # Create a new white 75x75 square and paste the thumbnail in center (padding)
        padded_excel = Image.new("RGB", (75, 75), (255, 255, 255))
        offset_x = (75 - excel_img.width) // 2
        offset_y = (75 - excel_img.height) // 2
        padded_excel.paste(excel_img, (offset_x, offset_y))
        
        padded_excel.save(excel_path, "JPEG", quality=85)
            
        # We return the filename, knowing it's the same across all three folders
        return {"status": "success", "photo_path": filename}
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/export")
def export_members(req: ExportRequest):
    """Generate a printable CSV based on the active search filters and selected columns."""
    rows = database.search_members(
        req.filter_text, req.active_only, req.filter_barangay, req.filter_civil,
        req.filter_gender, req.filter_disability, req.filter_education, req.filter_voter, req.filter_role, req.filter_skill
    )
    
    output = io.StringIO()
    writer = csv.writer(output)
    
    # 0=id, 1=fname, 2=mname, 3=lname, 4=sfx, 5=dob, 6=sex, 
    # 7=civil, 8=solo_parent, 9=disability, 10=mobility, 11=remarks, 
    # 12=barangay, 13=address, 14=skills, 15=membership_status, 16=education, 
    # 17=org_scope, 18=org_position, 19=guardian_name, 20=guardian_rel, 
    # 21=guardian_contact, 22=member_contact, 23=member_email, 
    # 24=blood_type, 25=is_voter, 26=photo_path
    
    headers = ["Name"]
    if "Barangay" in req.fields: headers.append("Barangay")
    if "Contact" in req.fields: headers.append("Contact")
    if "Skill" in req.fields: headers.append("Skill/Profession")
    if "Status" in req.fields: headers.append("Status")
    if "Disability" in req.fields: headers.append("Disability Type")
    
    writer.writerow(headers)
    
    for r in rows:
        name_parts = filter(bool, [r[1], r[2], r[3], r[4]])
        name = " ".join(name_parts).replace('  ', ' ')
        
        row_data = [name]
        if "Barangay" in req.fields: row_data.append(str(r[12] or ""))
        if "Contact" in req.fields: 
            contact = str(r[22] or r[23] or r[21] or "N/A")
            row_data.append(contact)
        if "Skill" in req.fields: row_data.append(str(r[14] or ""))
        if "Status" in req.fields: row_data.append(str(r[15] or ""))
        if "Disability" in req.fields: row_data.append(str(r[9] or ""))
        writer.writerow(row_data)
        
    output.seek(0)
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=Members_Registry_Export.csv"}
    )

@router.post("/export/live_excel")
def export_members_live_excel(req: LiveExcelRecordsRequest):
    """Generate a native Excel file matching the Programs export format, using Records filters."""
    return generate_records_live_excel(req)

@router.delete("/{pwd_id}")
def delete_member(pwd_id: str):
    """Permanently delete a member record."""
    success, msg = database.delete_member(pwd_id)
    if not success:
        raise HTTPException(status_code=400, detail=msg)
    return {"status": "success", "message": msg}

