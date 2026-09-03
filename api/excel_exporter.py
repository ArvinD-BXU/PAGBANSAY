import os
import io
import re
from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from typing import List, Optional
import xlsxwriter
import sqlite3

from database import get_db_path, get_storage_path

# Export Router - No prefix so we can define exact paths easily
router = APIRouter(tags=["Export"])

class ExportMapping(BaseModel):
    key: str
    label: str
    cell: str

class LiveExcelExportRequest(BaseModel):
    filename: str
    sheet_title: Optional[str] = ""
    mappings: List[ExportMapping]

class LiveExcelRecordsRequest(BaseModel):
    filename: str
    sheet_title: Optional[str] = ""
    mappings: List[ExportMapping]
    filter_text: Optional[str] = ""
    active_only: bool = False
    filter_barangay: Optional[str] = None
    filter_civil: Optional[str] = None
    filter_gender: Optional[str] = None
    filter_disability: Optional[str] = None
    filter_education: Optional[str] = None
    filter_voter: Optional[str] = None
    filter_role: Optional[str] = None
    filter_skill: Optional[str] = None

def calculate_age(birth_date_str):
    if not birth_date_str:
        return ""
    try:
        from datetime import datetime
        birth_date = datetime.strptime(birth_date_str, "%Y-%m-%d").date()
        today = datetime.today().date()
        age = today.year - birth_date.year - ((today.month, today.day) < (birth_date.month, birth_date.day))
        return age
    except (ValueError, TypeError):
        return ""

def col_letter_to_index(col_str: str) -> int:
    """Converts Excel column string (e.g. 'A', 'AA') to 0-based index."""
    col_idx = 0
    for char in col_str.upper():
        col_idx = col_idx * 26 + (ord(char) - ord('A') + 1)
    return col_idx - 1

def parse_cell(cell_str: str):
    """Parses 'A4' -> (3, 0) meaning (row_idx, col_idx)."""
    match = re.match(r"^([A-Z]+)(\d+)$", cell_str.upper().strip())
    if not match:
        return None, None
    col_str, row_str = match.groups()
    return int(row_str) - 1, col_letter_to_index(col_str)

@router.post("/api/programs/sessions/{session_id}/export/live_excel")
def generate_live_excel(session_id: str, req: LiveExcelExportRequest):
    if not req.mappings:
        raise HTTPException(status_code=400, detail="No field mappings provided.")

    # 1. Preliminary Sort Logic based on Field Layout
    fn_col = 999
    ln_col = 999
    for m in req.mappings:
        row_idx, col_idx = parse_cell(m.cell)
        if col_idx is not None:
            if m.key == "[1]": fn_col = col_idx  # First Name
            elif m.key == "[3]": ln_col = col_idx  # Last Name

    if fn_col < ln_col:
        order_clause = "ORDER BY m.barangay ASC, m.first_name ASC, m.last_name ASC"
    else:
        order_clause = "ORDER BY m.barangay ASC, m.last_name ASC, m.first_name ASC"

    # 2. Fetch attendee data
    query = f"""
        SELECT 
            m.pwd_id, m.first_name, m.middle_name, m.last_name, m.suffix, m.birth_date, m.sex, 
            m.civil_status, m.is_solo_parent, m.disability_cats, m.mobility_status, m.remarks_notes, 
            m.barangay, m.house_address, m.skills, m.membership_status, m.education, m.org_scope, 
            m.org_position, m.guardian_name, m.guardian_rel, m.guardian_contact, m.member_contact, 
            m.member_email, m.blood_type, m.is_voter, m.photo_path
        FROM session_attendances sa
        JOIN members m ON sa.pwd_id = m.pwd_id
        WHERE sa.session_id = ?
        {order_clause}
    """
    conn = sqlite3.connect(get_db_path())
    try:
        cur = conn.cursor()
        cur.execute(query, (session_id,))
        attendees = cur.fetchall()
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        conn.close()

    # 2. XlsxWriter setup
    output = io.BytesIO()
    workbook = xlsxwriter.Workbook(output, {'in_memory': True})
    
    safe_sheet_title = req.sheet_title[:31] if req.sheet_title else "Session Attendees"
    if not safe_sheet_title:
        safe_sheet_title = "Attendees"
    worksheet = workbook.add_worksheet(safe_sheet_title)

    # 3. Formats (Professional Default Aesthetics)
    header_format = workbook.add_format({
        'bold': True,
        'font_name': 'Aptos',
        'font_size': 14,
        'bg_color': '#e0f2fe', # Soft Professional Blue
        'font_color': '#0369a1',
        'border': 1,
        'border_color': '#94a3b8',
        'align': 'center',
        'valign': 'vcenter'
    })
    
    cell_format = workbook.add_format({
        'font_name': 'Aptos',
        'font_size': 11,
        'border': 1,
        'border_color': '#cbd5e1',
        'valign': 'vcenter'
    })
    
    title_format = workbook.add_format({
        'bold': True,
        'font_name': 'Aptos',
        'font_size': 16,
        'valign': 'vcenter'
    })

    # Use the dynamic storage path helper from database module
    images_dir = get_storage_path()

    max_col_used = 0
    header_rows = set()
    img_col_indices = set()

    # Write Optional Sheet Title at A1 (0, 0)
    if req.sheet_title:
        worksheet.write(0, 0, req.sheet_title, title_format)

    # Pre-parse mappings
    parsed_mappings = []
    for m in req.mappings:
        row_idx, col_idx = parse_cell(m.cell)
        if row_idx is not None and col_idx is not None:
            parsed_mappings.append({
                "key": m.key,
                "label": m.label,
                "start_row": row_idx,
                "col": col_idx
            })
            max_col_used = max(max_col_used, col_idx)
            header_rows.add(row_idx)
            if m.key == "photo":
                img_col_indices.add(col_idx)

    # Set Header Row heights to ~30
    for header_row in header_rows:
        worksheet.set_row(header_row, 30)

    # Set Column widths
    for c in range(max_col_used + 1):
        if c in img_col_indices:
            worksheet.set_column(c, c, 12) # Slightly wider for image
        else:
            worksheet.set_column(c, c, 20) # 20 units (~150px) to prevent cut off

    # 4. Write data matrix
    row_heights = {}

    for field_map in parsed_mappings:
        worksheet.write(field_map["start_row"], field_map["col"], field_map["label"], header_format)
        
        current_row = field_map["start_row"] + 1
        for row_tuple in attendees:
            cell_val = ""
            
            # Value Extraction based on key
            if field_map["key"] == "age":
                cell_val = calculate_age(row_tuple[5]) # birth_date is index 5
            elif field_map["key"] == "photo":
                cell_val = row_tuple[26] # photo_path is index 26
            elif isinstance(field_map["key"], str) and field_map["key"].startswith("[") and field_map["key"].endswith("]"):
                col_i = int(field_map["key"].strip("[]"))
                cell_val = row_tuple[col_i] if row_tuple[col_i] else ""
            
            if cell_val is None:
                cell_val = ""
            
            # Injection
            if field_map["key"] == "photo" and cell_val:
                filename = os.path.basename(cell_val)
                
                # Look for the optimized Excel-specific thumbnail
                excel_img_path = os.path.abspath(os.path.join(images_dir, 'excel', filename))
                
                # Check for legacy master/thumb location for older unmigrated data
                if not os.path.exists(excel_img_path):
                     excel_img_path = os.path.abspath(os.path.join(images_dir, filename))

                if os.path.exists(excel_img_path):
                    # 75 pixels height equals exactly 56.25 points in Excel
                    row_heights[current_row] = max(row_heights.get(current_row, 20), 56.25)
                    
                    # Insert pre-sized 75x75 thumbnail with no scaling and a 2px padding offset
                    worksheet.insert_image(
                        current_row, field_map["col"], str(excel_img_path), 
                        {
                            'x_scale': 1.0, 
                            'y_scale': 1.0, 
                            'object_position': 1, 
                            'x_offset': 2, 
                            'y_offset': 2
                        }
                    )
                    worksheet.write(current_row, field_map["col"], "", cell_format)
                else:
                    row_heights[current_row] = max(row_heights.get(current_row, 20), 20)
                    worksheet.write(current_row, field_map["col"], "(No Photo)", cell_format)
            else:
                row_heights[current_row] = max(row_heights.get(current_row, 20), 20)
                worksheet.write(current_row, field_map["col"], str(cell_val), cell_format)

            current_row += 1

    # Apply calculated row heights
    for r, h in row_heights.items():
        worksheet.set_row(r, h)

    # Save template to program (use a fresh connection since the previous one is closed)
    import json
    import database as db_module
    try:
        conn2 = sqlite3.connect(get_db_path())
        cur2 = conn2.cursor()
        cur2.execute("SELECT program_id FROM program_sessions WHERE session_id = ?", (session_id,))
        prog_row = cur2.fetchone()
        conn2.close()
        if prog_row:
            template_json = json.dumps([m.dict() for m in req.mappings])
            db_module.save_program_export_template(prog_row[0], template_json)
    except Exception:
        pass

    workbook.close()
    output.seek(0)
    
    filename = req.filename.replace(" ", "_")
    if not filename.lower().endswith(".xlsx"):
        filename += ".xlsx"

    # Save to a temp file and return the path as JSON
    import tempfile
    temp_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "temp_exports")
    os.makedirs(temp_dir, exist_ok=True)
    temp_path = os.path.join(temp_dir, filename)
    with open(temp_path, 'wb') as f:
        f.write(output.read())
    
    return {"temp_path": temp_path, "filename": filename}

def generate_records_live_excel(req: LiveExcelRecordsRequest):
    if not req.mappings:
        raise HTTPException(status_code=400, detail="No field mappings provided.")

    import database
    attendees = database.search_members(
        req.filter_text, req.active_only, req.filter_barangay, req.filter_civil,
        req.filter_gender, req.filter_disability, req.filter_education, req.filter_voter, req.filter_role, req.filter_skill
    )

    output = io.BytesIO()
    workbook = xlsxwriter.Workbook(output, {'in_memory': True})
    
    safe_sheet_title = req.sheet_title[:31] if req.sheet_title else "Records Export"
    if not safe_sheet_title:
        safe_sheet_title = "Members"
    worksheet = workbook.add_worksheet(safe_sheet_title)

    header_format = workbook.add_format({
        'bold': True,
        'font_name': 'Aptos',
        'font_size': 14,
        'bg_color': '#e0f2fe',
        'font_color': '#0369a1',
        'border': 1,
        'border_color': '#94a3b8',
        'align': 'center',
        'valign': 'vcenter'
    })
    
    cell_format = workbook.add_format({
        'font_name': 'Aptos',
        'font_size': 11,
        'border': 1,
        'border_color': '#cbd5e1',
        'valign': 'vcenter'
    })
    
    title_format = workbook.add_format({
        'bold': True,
        'font_name': 'Aptos',
        'font_size': 16,
        'valign': 'vcenter'
    })

    images_dir = get_storage_path()

    max_col_used = 0
    header_rows = set()
    img_col_indices = set()

    if req.sheet_title:
        worksheet.write(0, 0, req.sheet_title, title_format)

    parsed_mappings = []
    for m in req.mappings:
        row_idx, col_idx = parse_cell(m.cell)
        if row_idx is not None and col_idx is not None:
            parsed_mappings.append({
                "key": m.key,
                "label": m.label,
                "start_row": row_idx,
                "col": col_idx
            })
            max_col_used = max(max_col_used, col_idx)
            header_rows.add(row_idx)
            if m.key == "photo":
                img_col_indices.add(col_idx)

    for header_row in header_rows:
        worksheet.set_row(header_row, 30)

    for c in range(max_col_used + 1):
        if c in img_col_indices:
            worksheet.set_column(c, c, 12)
        else:
            worksheet.set_column(c, c, 20)

    row_heights = {}

    for field_map in parsed_mappings:
        worksheet.write(field_map["start_row"], field_map["col"], field_map["label"], header_format)
        current_row = field_map["start_row"] + 1
        
        for row_tuple in attendees:
            cell_val = ""
            
            if field_map["key"] == "age":
                cell_val = calculate_age(row_tuple[5])
            elif field_map["key"] == "photo":
                cell_val = row_tuple[26]
            elif isinstance(field_map["key"], str) and field_map["key"].startswith("[") and field_map["key"].endswith("]"):
                col_i = int(field_map["key"].strip("[]"))
                cell_val = row_tuple[col_i] if row_tuple[col_i] else ""
            
            if cell_val is None:
                cell_val = ""
            
            if field_map["key"] == "photo" and cell_val:
                filename = os.path.basename(cell_val)
                
                excel_img_path = os.path.abspath(os.path.join(images_dir, 'excel', filename))
                if not os.path.exists(excel_img_path):
                     excel_img_path = os.path.abspath(os.path.join(images_dir, filename))

                if os.path.exists(excel_img_path):
                    row_heights[current_row] = max(row_heights.get(current_row, 20), 56.25)
                    worksheet.insert_image(
                        current_row, field_map["col"], str(excel_img_path), 
                        {'x_scale': 1.0, 'y_scale': 1.0, 'object_position': 1, 'x_offset': 2, 'y_offset': 2}
                    )
                    worksheet.write(current_row, field_map["col"], "", cell_format)
                else:
                    row_heights[current_row] = max(row_heights.get(current_row, 20), 20)
                    worksheet.write(current_row, field_map["col"], "(No Photo)", cell_format)
            else:
                row_heights[current_row] = max(row_heights.get(current_row, 20), 20)
                worksheet.write(current_row, field_map["col"], str(cell_val), cell_format)

            current_row += 1

    for r, h in row_heights.items():
        worksheet.set_row(r, h)

    workbook.close()
    output.seek(0)
    
    filename = req.filename.replace(" ", "_")
    if not filename.lower().endswith(".xlsx"):
        filename += ".xlsx"

    import tempfile
    temp_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "temp_exports")
    os.makedirs(temp_dir, exist_ok=True)
    temp_path = os.path.join(temp_dir, filename)
    
    with open(temp_path, 'wb') as f:
        f.write(output.read())
        
    return {"status": "success", "temp_path": temp_path, "filename": filename}
