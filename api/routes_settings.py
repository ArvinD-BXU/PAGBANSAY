from fastapi import APIRouter, HTTPException, Query
import database
import csv
from datetime import datetime

router = APIRouter(prefix="/api/settings", tags=["settings"])

@router.get("/audit-logs")
def get_audit_logs(category: str = Query("All"), date_range: str = Query(None), search: str = Query(None)):
    try:
        # We fetch from the central database, not the isolated AuditLogger
        logs = database.get_activity_logs(filter_text=search, category_filter=category, date_range=date_range, limit=500)
        
        formatted_logs = []
        for log in logs:
            # Table schema (database.py): log_id(0), timestamp(1), action(2), description(3), category(4), reason(5), user(6)
            formatted_logs.append({
                "id": log[0],
                "timestamp": log[1],
                "action": log[2],
                "details": log[3],
                "category": log[4],
                "reason": log[5],
                "user": log[6]
            })
            
        return {"logs": formatted_logs}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/audit-logs/export")
def export_audit_logs(category: str = Query("All"), date_range: str = Query(None), search: str = Query(None)):
    """Export the filtered activity logs to a temp CSV file. Returns the path for the native Save As dialog."""
    try:
        # Limit to 5000 for export performance
        logs = database.get_activity_logs(filter_text=search, category_filter=category, date_range=date_range, limit=5000)

        # Smart human-readable filename: March_05_2026_8-23pm_All_Last30Days.csv
        now = datetime.now()
        date_part = now.strftime("%B_%d_%Y_")
        time_part = now.strftime("%I-%M%p").lower()
        if time_part.startswith("0"):
            time_part = time_part[1:]  # e.g. "04-25pm" -> "4-25pm"

        timestamp_str = date_part + time_part
        cat_slug = category.replace(" ", "")
        if search:
            filter_slug = f"{cat_slug}_Search_{search}"
        elif date_range:
            filter_slug = f"{cat_slug}_Last{date_range}Days"
        else:
            filter_slug = f"{cat_slug}_AllTime"

        filename = f"{timestamp_str}_{filter_slug}.csv"

        # Write to a temp file so pywebview can open a native Save As dialog
        import tempfile, os
        tmp_dir = tempfile.gettempdir()
        temp_path = os.path.join(tmp_dir, filename)

        with open(temp_path, "w", newline="", encoding="utf-8") as f:
            writer = csv.writer(f)
            writer.writerow(["Log ID", "Timestamp", "Action", "Description", "Category", "Reason", "Encoder / User"])
            writer.writerows(logs)

        return {"temp_path": temp_path, "filename": filename}

    except Exception as e:
        import traceback
        print(traceback.format_exc())
        raise HTTPException(status_code=500, detail=str(e))
