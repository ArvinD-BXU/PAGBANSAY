from fastapi import APIRouter, HTTPException
import database
from api.models import (
    ProgramCreateRequest, ProgramUpdateRequest, 
    SessionCreateRequest, SessionUpdateRequest, 
    AttendanceAddRequest, BatchAttendanceRequest,
    SessionVoidRequest
)

router = APIRouter(prefix="/api/programs", tags=["programs"])

@router.get("")
def get_programs():
    rows = database.get_all_programs()
    return {"programs": rows}

@router.post("")
def create_program(prog: ProgramCreateRequest):
    success, msg, pid = database.create_program(
        name=prog.name, start_date=prog.start_date, end_date=prog.end_date,
        category=prog.category, location=prog.location, remarks=prog.remarks,
        skin=prog.skin, participant_label=prog.participant_label,
        purpose=prog.purpose, funding=prog.funding, initiators=prog.initiators,
        organizers=prog.organizers
    )
    if not success:
        raise HTTPException(status_code=400, detail=msg)
    return {"status": "success", "program_id": pid}

@router.get("/{program_id}")
def get_program(program_id: int):
    row = database.get_program_details(program_id)
    if not row:
        raise HTTPException(status_code=404, detail="Program not found")
    return {"program": row}

@router.put("/{program_id}")
def update_program(program_id: int, prog: ProgramUpdateRequest):
    success = database.update_program_profile(
        program_id, name=prog.name, participant_label=prog.participant_label,
        purpose=prog.purpose, funding=prog.funding, initiators=prog.initiators,
        organizers=prog.organizers, remarks=prog.remarks, skin=prog.skin,
        category=prog.category
    )
    if not success:
        raise HTTPException(status_code=400, detail="Failed to update program")
    return {"status": "success"}

@router.get("/{program_id}/export_template")
def get_export_template(program_id: int):
    template = database.get_program_export_template(program_id)
    return {"export_template": template}

# --- Sessions ---
@router.get("/{program_id}/sessions")
def get_program_sessions(program_id: int):
    rows = database.get_program_sessions(program_id)
    return {"sessions": rows}

@router.post("/{program_id}/sessions")
def create_session(program_id: int, req: SessionCreateRequest):
    success, msg_or_id = database.create_session(
        program_id, req.date_str, req.desc, req.duration, req.title, req.location, req.encoded_by
    )
    if not success:
        raise HTTPException(status_code=400, detail=msg_or_id)
    return {"status": "success", "session_id": msg_or_id}

@router.post("/sessions/{session_id}/void")
def void_session(session_id: int, req: SessionVoidRequest):
    if not req.reason.strip():
        raise HTTPException(status_code=400, detail="A reason is mandatory to void an entry.")
    
    success, msg = database.void_session(session_id, user=req.user, reason=req.reason)
    if not success:
        raise HTTPException(status_code=400, detail=msg)
    return {"status": "success", "message": msg}

@router.get("/sessions/{session_id}")
def get_session(session_id: int):
    row = database.get_session_details(session_id)
    if not row:
        raise HTTPException(status_code=404, detail="Session not found")
    # row is a tuple: (session_id, session_date, description, duration, created_date, title, encoded_by, location)
    return {
        "session": {
            "session_id": row[0],
            "session_date": row[1],
            "description": row[2] or "",
            "title": row[5] or "",
            "encoded_by": row[6] or "",
            "location": row[7] or ""
        }
    }

@router.put("/sessions/{session_id}")
def update_session(session_id: int, req: SessionUpdateRequest):
    success, msg = database.update_session_details(
        session_id, req.date_str, req.desc, req.title, req.location or "", req.encoded_by or ""
    )
    if not success:
        raise HTTPException(status_code=400, detail=msg)
    return {"status": "success", "message": msg}

# --- Attendances ---
@router.get("/sessions/{session_id}/attendances")
def get_session_attendances(session_id: int):
    rows = database.get_session_attendances(session_id)
    return {"attendances": rows}

@router.post("/sessions/{session_id}/attendances/batch")
def add_batch_attendance(session_id: int, req: BatchAttendanceRequest):
    s_count, f_count, d_count, errs = database.batch_add_attendance(session_id, req.pwd_ids)
    return {
        "success_count": s_count, 
        "fail_count": f_count, 
        "duplicates": d_count, 
        "errors": errs
    }

@router.delete("/sessions/{session_id}/attendances/{pwd_id}")
def remove_session_attendance(session_id: int, pwd_id: str, reason: str = "Removed via Context Menu"):
    success, msg = database.remove_attendance(session_id, pwd_id, reason=reason, user="System UI")
    if not success:
        raise HTTPException(status_code=400, detail=msg)
    return {"status": "success", "message": msg}
