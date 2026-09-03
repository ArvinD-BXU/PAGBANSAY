"""
Database management module for PWD Federation
Handles SQLite connection, initialization, and all CRUD operations
"""
import sqlite3
import os
import re
import random
import traceback
from datetime import datetime, timedelta
from constants import BUTUAN_BARANGAYS, DISABILITY_CATEGORIES, SKILLS_LIST, EDUCATION_LEVELS, ORG_SCOPES, ORG_POSITIONS, BLOOD_TYPES, VOTER_STATUS

def get_db_path():
    """Returns the absolute path to the database file"""
    return os.path.join(os.path.dirname(os.path.abspath(__file__)), 'mahogany_pwd_federation.db')

def get_storage_path():
    """Returns the absolute path to the internal storage directory for photos/assets.
    Supports Portable format by keeping the folder next to the executable."""
    base_dir = os.path.dirname(os.path.abspath(__file__))
    storage_dir = os.path.join(base_dir, 'id_images')
    if not os.path.exists(storage_dir):
        os.makedirs(storage_dir, exist_ok=True)
    return storage_dir

def normalize_id(pwd_id):
    """
    Standardize ID for comparison by stripping all non-alphanumeric characters.
    PWD-BTU-001 -> PWDBTU001
    PWD BTU 001 -> PWDBTU001
    """
    if not pwd_id: return ""
    return re.sub(r'[^a-zA-Z0-9]', '', str(pwd_id)).upper()

def normalize_phone(phone):
    """
    Standardize a contact number for comparison by keeping digits only.
    0917-123-4567 -> 09171234567
    0917 123 4567 -> 09171234567
    """
    if not phone: return ""
    return re.sub(r'\D', '', str(phone))

def init_db():
    """Initialize database with schema and seed data if empty"""
    db_path = get_db_path()
    conn = sqlite3.connect(db_path)
    cursor = conn.cursor()
    cursor.execute("PRAGMA foreign_keys = ON")
    
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS members (
            pwd_id TEXT PRIMARY KEY,
            first_name TEXT NOT NULL,
            middle_name TEXT,
            last_name TEXT NOT NULL,
            suffix TEXT,
            birth_date TEXT,
            sex TEXT,
            civil_status TEXT DEFAULT 'Single',
            is_solo_parent INTEGER DEFAULT 0,
            disability_cats TEXT,
            mobility_status TEXT,
            remarks_notes TEXT,
            barangay TEXT,
            house_address TEXT,
            skills TEXT,
            membership_status TEXT,
            education TEXT,
            org_scope TEXT,
            org_position TEXT,
            guardian_name TEXT DEFAULT '',
            guardian_rel TEXT DEFAULT '',
            guardian_contact TEXT DEFAULT '',
            member_contact TEXT DEFAULT '',
            member_email TEXT DEFAULT ''
        )
    ''')
    
    # Migration: Add columns if they don't exist
    current_ver = cursor.execute("PRAGMA user_version").fetchone()[0]
    
    if current_ver < 1:
        columns = [
            ("education", "TEXT DEFAULT 'None / No Formal Schooling'"),
            ("org_scope", "TEXT DEFAULT 'Regular Member (Local Resident)'"),
            ("org_position", "TEXT DEFAULT 'None / Regular Member'"),
            ("guardian_name", "TEXT DEFAULT ''"),
            ("guardian_rel", "TEXT DEFAULT ''"),
            ("guardian_contact", "TEXT DEFAULT ''"),
            ("member_contact", "TEXT DEFAULT ''"),
            ("member_email", "TEXT DEFAULT ''"),
            ("blood_type", "TEXT DEFAULT 'Unknown'"),
            ("is_voter", "TEXT DEFAULT 'Not Registered'"),
            ("photo_path", "TEXT DEFAULT ''"),
            ("civil_status", "TEXT DEFAULT 'Single'"),
            ("is_solo_parent", "INTEGER DEFAULT 0")
        ]
        
        for col, definition in columns:
            try:
                cursor.execute(f"ALTER TABLE members ADD COLUMN {col} {definition}")
            except sqlite3.OperationalError: pass
            
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_members_name ON members(last_name, first_name)")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_members_brgy ON members(barangay)")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_members_scope ON members(org_scope)")
        
        cursor.execute("PRAGMA user_version = 1")

    if current_ver < 2:
        try:
            cursor.execute("ALTER TABLE members ADD COLUMN disability_context TEXT DEFAULT ''")
        except sqlite3.OperationalError: pass
        cursor.execute("PRAGMA user_version = 2")

    if current_ver < 3:
        try:
            cursor.execute("ALTER TABLE members ADD COLUMN status_effective_date TEXT")
        except sqlite3.OperationalError: pass
        cursor.execute("PRAGMA user_version = 3")

    cursor.execute("SELECT COUNT(*) FROM members")
    if cursor.fetchone()[0] == 0:
        firsts = ["Juan", "Maria", "Jose", "Andres", "Melchora", "Gabriela", "Antonio", "Marcelo", "Apolinario", "Teresa"]
        lasts = ["Dela Cruz", "Clara", "Rizal", "Bonifacio", "Aquino", "Silang", "Luna", "del Pilar", "Mabini", "Ferrer"]
        fake_data = []
        id_count = 1
        
        for brgy in BUTUAN_BARANGAYS:
            for i in range(5):
                pid = f"PWD-BTU-{id_count:04d}"
                cats = ", ".join(random.sample(DISABILITY_CATEGORIES, random.randint(1, 2)))
                chosen_skills = random.sample(SKILLS_LIST, random.randint(1, 3))
                if brgy == "Mahogany": chosen_skills.append("Welding (Arc/Gas/Technician)")
                skils = ", ".join(chosen_skills)
                birth_year = random.randint(1950, 2005)
                birth_date = f"{birth_year}-{random.randint(1, 12):02d}-{random.randint(1, 28):02d}"
                
                edu = random.choice(EDUCATION_LEVELS)
                scope = random.choice(ORG_SCOPES)
                pos = random.choice(ORG_POSITIONS)
                status = random.choice(["Active", "Active", "Active", "Inactive", "Deceased"])
                blood = random.choice(BLOOD_TYPES[1:]) if random.random() > 0.2 else "Unknown"
                
                age_now = datetime.now().year - birth_year
                if age_now < 18: voter = "Not Registered"
                elif age_now <= 30: voter = random.choice(["Registered Voter", "Not Registered", "SK Voter (Youth)"])
                else: voter = random.choice(["Registered Voter", "Not Registered"])

                # Randomly assign a seeded photo (id_0001.png to id_1000.png)
                seeded_photo = f"id_{random.randint(1, 1000):04d}.png"

                fake_data.append((pid, random.choice(firsts), random.choice(lasts), random.choice(lasts), "", 
                                 birth_date, random.choice(["Male", "Female"]), "Single", 0, cats, "Ambulant", 
                                 "Seeded Record", brgy, "Purok 1", skils, status, edu, scope, pos,
                                 "", "", "", "", "", blood, voter, seeded_photo))
                id_count += 1
        
        cursor.executemany("""
            INSERT INTO members (
                pwd_id, first_name, middle_name, last_name, suffix, birth_date, sex, civil_status,
                is_solo_parent, disability_cats, mobility_status, remarks_notes, barangay, house_address,
                skills, membership_status, education, org_scope, org_position, guardian_name, guardian_rel,
                guardian_contact, member_contact, member_email, blood_type, is_voter, photo_path
            ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
        """, fake_data)
    
    # Programs Tables
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS programs (
            program_id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            start_date TEXT,
            end_date TEXT,
            category TEXT,
            location TEXT,
            remarks TEXT,
            created_date TEXT,
            participant_label TEXT DEFAULT 'Member',
            purpose TEXT,
            funding TEXT DEFAULT '',
            initiators TEXT DEFAULT '',
            organizers TEXT DEFAULT ''
        )
    ''')
    
    # Migrations for Programs
    for col in ["participant_label", "purpose", "funding", "initiators", "organizers", "skin", "export_template"]:
        try: cursor.execute(f"ALTER TABLE programs ADD COLUMN {col} TEXT DEFAULT ''")
        except sqlite3.OperationalError: pass
            
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS program_sessions (
            session_id INTEGER PRIMARY KEY AUTOINCREMENT,
            program_id INTEGER NOT NULL,
            session_date TEXT NOT NULL,
            description TEXT,
            duration TEXT,
            created_date TEXT,
            title TEXT,
            encoded_by TEXT,
            FOREIGN KEY (program_id) REFERENCES programs(program_id) ON DELETE CASCADE
        )
    ''')
    
    for col in ["title", "encoded_by", "voided", "void_reason", "location"]:
        col_def = "TEXT"
        if col == "voided": col_def = "INTEGER DEFAULT 0"
        try: cursor.execute(f"ALTER TABLE program_sessions ADD COLUMN {col} {col_def}")
        except sqlite3.OperationalError: pass

    cursor.execute('''
        CREATE TABLE IF NOT EXISTS session_attendances (
            attendance_id INTEGER PRIMARY KEY AUTOINCREMENT,
            session_id INTEGER NOT NULL,
            pwd_id TEXT NOT NULL,
            attendance_notes TEXT,
            created_date TEXT,
            FOREIGN KEY (session_id) REFERENCES program_sessions(session_id) ON DELETE CASCADE,
            FOREIGN KEY (pwd_id) REFERENCES members(pwd_id) ON DELETE CASCADE,
            UNIQUE(session_id, pwd_id)
        )
    ''')
    
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS program_tags (
            tag_id INTEGER PRIMARY KEY AUTOINCREMENT,
            program_id INTEGER NOT NULL,
            tag_name TEXT NOT NULL,
            FOREIGN KEY (program_id) REFERENCES programs(program_id) ON DELETE CASCADE,
            UNIQUE(program_id, tag_name)
        )
    ''')
    
    # ACTIVITY LOGS (New Phase)
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS activity_logs (
            log_id INTEGER PRIMARY KEY AUTOINCREMENT,
            timestamp TEXT NOT NULL,
            action TEXT NOT NULL,
            description TEXT NOT NULL,
            category TEXT NOT NULL,
            reason TEXT,
            user TEXT DEFAULT 'System/User'
        )
    ''')
    
    conn.commit()
    conn.close()

# --- MEMBER FUNCTIONS ---
def search_members(filter_text="", active_only=True, filter_barangay=None, filter_civil=None, filter_gender=None, filter_disability=None, filter_education=None, filter_voter=None, filter_role=None, filter_skill=None):
    conn = sqlite3.connect(get_db_path())
    cur = conn.cursor()
    query = """
        SELECT 
            pwd_id, first_name, middle_name, last_name, suffix, birth_date, sex, 
            civil_status, is_solo_parent, disability_cats, mobility_status, remarks_notes, 
            barangay, house_address, skills, membership_status, education, org_scope, 
            org_position, guardian_name, guardian_rel, guardian_contact, member_contact, 
            member_email, blood_type, is_voter, photo_path
        FROM members WHERE 1=1
    """
    params = []
    
    if active_only:
        query += " AND membership_status != 'Deceased' AND membership_status != 'Inactive'"
        
    if filter_text:
        query += " AND (last_name LIKE ? OR first_name LIKE ? OR pwd_id LIKE ?)"
        p = f"%{filter_text}%"
        params.extend([p, p, p])
        
    if filter_barangay and filter_barangay != "- ALL -":
        query += " AND barangay = ?"
        params.append(filter_barangay)
        
    if filter_gender and filter_gender != "- ALL -":
        query += " AND sex = ?"
        params.append(filter_gender)
        
    if filter_civil and filter_civil != "- ALL -":
        query += " AND civil_status = ?"
        params.append(filter_civil)
        
    if filter_disability and filter_disability != "- ALL -":
        query += " AND disability_cats LIKE ?"
        params.append(f"%{filter_disability}%")
        
    if filter_education and filter_education != "- ALL -":
        query += " AND education = ?"
        params.append(filter_education)
        
    if filter_skill and filter_skill != "- ALL -":
        query += " AND skills LIKE ?"
        params.append(f"%{filter_skill}%")
        
    query += " ORDER BY last_name, first_name LIMIT 500"
    
    cur.execute(query, params)
    rows = cur.fetchall()
    conn.close()
    return rows

def get_member_details(pwd_id):
    conn = sqlite3.connect(get_db_path())
    cur = conn.cursor()
    cur.execute("""
        SELECT 
            pwd_id, first_name, middle_name, last_name, suffix, birth_date, sex, 
            civil_status, is_solo_parent, disability_cats, mobility_status, remarks_notes, 
            barangay, house_address, skills, membership_status, education, org_scope, 
            org_position, guardian_name, guardian_rel, guardian_contact, member_contact, 
            member_email, blood_type, is_voter, photo_path, disability_context,
            status_effective_date
        FROM members WHERE pwd_id = ?
    """, (pwd_id,))
    row = cur.fetchone()
    conn.close()
    return row

def get_member_service_history(pwd_id):
    """Get list of all programs/sessions attended by a member"""
    conn = sqlite3.connect(get_db_path())
    cur = conn.cursor()
    cur.execute("""
        SELECT p.name, ps.session_date, ps.title, sa.created_date
        FROM session_attendances sa
        JOIN program_sessions ps ON sa.session_id = ps.session_id
        JOIN programs p ON ps.program_id = p.program_id
        WHERE sa.pwd_id = ?
        ORDER BY ps.session_date DESC
    """, (pwd_id,))
    rows = cur.fetchall()
    conn.close()
    return rows

# --- PROGRAM FUNCTIONS ---
def get_all_programs():
    conn = sqlite3.connect(get_db_path())
    cur = conn.cursor()
    # Sort programs by their latest session date, then by name
    cur.execute("""
        SELECT 
            p.program_id, 
            p.name, 
            p.skin,
            (SELECT MAX(session_date) FROM program_sessions WHERE program_id = p.program_id AND COALESCE(voided, 0) = 0) as last_activity
        FROM programs p
        ORDER BY last_activity DESC NULLS LAST, p.name ASC
    """)
    rows = cur.fetchall()
    conn.close()
    return rows

def create_program(name, start_date, end_date, category, location, remarks, skin="", participant_label="Member", purpose="", funding="", initiators="", organizers=""):
    conn = sqlite3.connect(get_db_path())
    cur = conn.cursor()
    try:
        # If no skin provided, let the backend randomize it before inserting
        if not skin:
            skin = random.choice(["Sky Blue", "Emerald", "Sunset", "Amethyst", "Coral", "Slate"])
            
        cur.execute("""
            INSERT INTO programs (name, start_date, end_date, category, location, remarks, created_date, participant_label, skin, purpose, funding, initiators, organizers) 
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (name, start_date, end_date, category, location, remarks, datetime.now().strftime("%Y-%m-%d"), participant_label, skin, purpose, funding, initiators, organizers))
        pid = cur.lastrowid
        conn.commit()
        return True, "Success", pid
    except Exception as e:
        return False, str(e), None
    finally:
        conn.close()

def update_program_profile(program_id, name, participant_label, purpose, funding, initiators, organizers, remarks, skin="", category=""):
    conn = sqlite3.connect(get_db_path())
    cur = conn.cursor()
    try:
        # Fetch old data for change tracking
        cur.execute("SELECT * FROM programs WHERE program_id=?", (program_id,))
        old = cur.fetchone()
        
        cur.execute("""
            UPDATE programs 
            SET name=?, participant_label=?, purpose=?, funding=?, initiators=?, organizers=?, remarks=?, skin=?, category=?
            WHERE program_id=?
        """, (name, participant_label, purpose, funding, initiators, organizers, remarks, skin, category, program_id))
        conn.commit()
        
        # Build change log (program columns: 1=name, 8=participant_label, 9=purpose, 10=funding, 11=initiators, 12=organizers, 6=remarks, 13=skin)
        if old:
            field_map = [
                (1, name, "Program Name"),
                (8, participant_label, "Participant Label"),
                (9, purpose, "Purpose"),
                (10, funding, "Funding Source"),
                (11, initiators, "Initiators"),
                (12, organizers, "Organizers"),
                (6, remarks, "Remarks"),
                (4, category, "Category")
            ]
            changes = []
            for idx, new_val, label in field_map:
                old_val = str(old[idx] or "") if idx < len(old) else ""
                new_val_str = str(new_val or "")
                if old_val != new_val_str:
                    changes.append(f"\u2022 {label}: \"{old_val}\" \u2192 \"{new_val_str}\"")
            
            if changes:
                detail = "\n".join(changes)
                log_action("UPDATE_PROGRAM_PROFILE",
                           f"Updated program '{name}' (ID: {program_id}):\n{detail}",
                           "Program Ops")
            else:
                log_action("UPDATE_PROGRAM_PROFILE",
                           f"Opened and saved program '{name}' (ID: {program_id}) with no changes.",
                           "Program Ops")
        
        return True
    except Exception as e:
        log_error("DB_ERROR", str(e), "update_program_profile", traceback.format_exc())
        return False
    finally:
        conn.close()

def delete_program(program_id):
    conn = sqlite3.connect(get_db_path())
    cur = conn.cursor()
    try:
        cur.execute("DELETE FROM programs WHERE program_id=?", (program_id,))
        conn.commit()
        return True, "Deleted"
    except Exception as e:
        return False, str(e)
    finally:
        conn.close()

def get_program_details(program_id):
    conn = sqlite3.connect(get_db_path())
    cur = conn.cursor()
    cur.execute("SELECT * FROM programs WHERE program_id=?", (program_id,))
    row = cur.fetchone()
    conn.close()
    return row

def save_program_export_template(program_id, template_json: str):
    conn = sqlite3.connect(get_db_path())
    cur = conn.cursor()
    try:
        cur.execute("UPDATE programs SET export_template=? WHERE program_id=?", (template_json, program_id))
        conn.commit()
    except Exception:
        pass
    finally:
        conn.close()

def get_program_export_template(program_id):
    conn = sqlite3.connect(get_db_path())
    cur = conn.cursor()
    try:
        cur.execute("SELECT export_template FROM programs WHERE program_id=?", (program_id,))
        row = cur.fetchone()
        return row[0] if row else ""
    except Exception:
        return ""
    finally:
        conn.close()

def get_program_sessions(program_id):
    conn = sqlite3.connect(get_db_path())
    cur = conn.cursor()
    cur.execute("""
        SELECT 
            ps.session_id, ps.session_date, ps.description, ps.duration, 
            ps.created_date, ps.title, ps.encoded_by,
            (SELECT COUNT(*) FROM session_attendances WHERE session_id = ps.session_id) as att_count,
            ps.location
        FROM program_sessions ps
        WHERE ps.program_id=? AND COALESCE(ps.voided, 0) = 0
        ORDER BY ps.session_date DESC
    """, (program_id,))
    rows = cur.fetchall()
    conn.close()
    return rows

def get_session_details(session_id):
    conn = sqlite3.connect(get_db_path())
    cur = conn.cursor()
    cur.execute("""
        SELECT session_id, session_date, description, duration, created_date, title, encoded_by, location
        FROM program_sessions 
        WHERE session_id=?
    """, (session_id,))
    row = cur.fetchone()
    conn.close()
    return row

def create_session(program_id, date_str, desc, duration="1 day", title="", location="", encoded_by=""):
    conn = sqlite3.connect(get_db_path())
    cur = conn.cursor()
    try:
        cur.execute("""
            INSERT INTO program_sessions (program_id, session_date, description, duration, created_date, title, location, encoded_by)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """, (program_id, date_str, desc, duration, datetime.now().strftime("%Y-%m-%d"), title, location, encoded_by))
        session_id = cur.lastrowid
        conn.commit()
        return True, session_id
    except Exception as e:
        return False, str(e)
    finally:
        conn.close()

def update_session_details(session_id, date_str, description, title, location="", encoded_by=""):
    """Update session details including Date (Correction Feature)"""
    conn = sqlite3.connect(get_db_path())
    cur = conn.cursor()
    try:
        cur.execute("""
            UPDATE program_sessions 
            SET session_date=?, description=?, title=?, location=?, encoded_by=?
            WHERE session_id=?
        """, (date_str, description, title, location, encoded_by, session_id))
        conn.commit()
        return True, "Updated"
    except Exception as e:
        return False, str(e)
    finally:
        conn.close()

def delete_session(session_id):
    conn = sqlite3.connect(get_db_path())
    cur = conn.cursor()
    try:
        cur.execute("DELETE FROM program_sessions WHERE session_id=?", (session_id,))
        conn.commit()
        return True, "Deleted"
    except Exception as e:
        return False, str(e)
    finally:
        conn.close()

def void_session(session_id, user="System", reason=""):
    """
    Soft delete an activity entry (folder) by setting voided=1 and writing an audit log.
    """
    conn = sqlite3.connect(get_db_path())
    cur = conn.cursor()
    try:
        # Get details before voiding for the log
        cur.execute("SELECT title, session_date FROM program_sessions WHERE session_id=?", (session_id,))
        row = cur.fetchone()
        
        cur.execute("""
            UPDATE program_sessions 
            SET voided=1, void_reason=? 
            WHERE session_id=?
        """, (reason, session_id))
        
        if row:
            log_action("VOID_SESSION", f"Voided Activity Entry '{row[0]}' ({row[1]})", "Program Ops", reason, user)
            
        conn.commit()
        return True, "Activity entry has been voided successfully."
    except Exception as e:
        return False, str(e)
    finally:
        conn.close()

def get_session_attendances(session_id):
    conn = sqlite3.connect(get_db_path())
    cur = conn.cursor()
    # Need: pwd_id, fname, lname, brgy, role, created_at, photo
    cur.execute("""
        SELECT m.pwd_id, m.first_name, m.last_name, m.barangay, m.org_position, sa.created_date, m.photo_path 
        FROM session_attendances sa 
        JOIN members m ON sa.pwd_id = m.pwd_id 
        WHERE sa.session_id=? 
        ORDER BY m.last_name
    """, (session_id,))
    rows = cur.fetchall()
    conn.close()
    return rows

def add_attendance(session_id, pwd_id, notes=""):
    conn = sqlite3.connect(get_db_path())
    cur = conn.cursor()
    try:
        cur.execute("INSERT INTO session_attendances (session_id, pwd_id, attendance_notes, created_date) VALUES (?, ?, ?, ?)",
                    (session_id, pwd_id, notes, datetime.now().strftime("%Y-%m-%d %H:%M:%S")))
        conn.commit()
        return True, "Added"
    except sqlite3.IntegrityError:
        return False, "Already added"
    except Exception as e:
        return False, str(e)
    finally:
        conn.close()

def batch_add_attendance(session_id, pwd_ids):
    conn = sqlite3.connect(get_db_path())
    cur = conn.cursor()
    success_count = 0
    fail_count = 0
    duplicate_count = 0
    errors = []
    
    try:
        placeholders = ','.join(['?'] * len(pwd_ids))
        cur.execute(f"SELECT pwd_id FROM session_attendances WHERE session_id=? AND pwd_id IN ({placeholders})", (session_id, *pwd_ids))
        existing = set(row[0] for row in cur.fetchall())
        duplicate_count = len(existing)
        
        to_insert = []
        now = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
        for pid in pwd_ids:
            if pid not in existing:
                to_insert.append((session_id, pid, "", now))
        
        if to_insert:
            cur.executemany("INSERT INTO session_attendances (session_id, pwd_id, attendance_notes, created_date) VALUES (?,?,?,?)", to_insert)
            conn.commit()
            success_count = len(to_insert)
            
    except Exception as e:
        conn.rollback()
        fail_count = len(pwd_ids)
        errors.append(str(e))
    finally:
        conn.close()
        
    return success_count, fail_count, duplicate_count, errors

def remove_attendance(session_id, pwd_id, reason="Manual Removal", remarks="", user="User"):
    conn = sqlite3.connect(get_db_path())
    cur = conn.cursor()
    try:
        # Get details before deleting for the log
        cur.execute("SELECT m.first_name, m.last_name, ps.title, ps.session_date FROM session_attendances sa JOIN members m ON sa.pwd_id = m.pwd_id JOIN program_sessions ps ON sa.session_id = ps.session_id WHERE sa.session_id=? AND sa.pwd_id=?", (session_id, pwd_id))
        row = cur.fetchone()
        
        desc = f"Removed participant {pwd_id}"
        if row: desc = f"Removed {row[0]} {row[1]} from activity '{row[2]}' ({row[3]})"
            
        full_reason = reason
        if remarks: full_reason += f" - {remarks}"

        cur.execute("DELETE FROM session_attendances WHERE session_id=? AND pwd_id=?", (session_id, pwd_id))
        
        cur.execute("""
            INSERT INTO activity_logs (timestamp, action, description, category, reason, user)
            VALUES (?, ?, ?, ?, ?, ?)
        """, (datetime.now().strftime('%Y-%m-%d %H:%M:%S'), "REMOVE_PARTICIPANT", desc, "Participation", full_reason, user))
        
        conn.commit()
        return True, "Attendance removed and logged."
    except Exception as err:
        return False, f"Database Error: {err}"
    finally:
        conn.close()

def log_action(action, description, category="System", reason="", user="User"):
    conn = sqlite3.connect(get_db_path())
    cur = conn.cursor()
    try:
        cur.execute("""
            INSERT INTO activity_logs (timestamp, action, description, category, reason, user)
            VALUES (?, ?, ?, ?, ?, ?)
        """, (datetime.now().strftime('%Y-%m-%d %H:%M:%S'), action, description, category, reason, user))
        conn.commit()
    except sqlite3.Error as e:
        # Don't let a logging failure break the calling operation, but don't
        # lose the error silently either -- audit gaps are hard to notice.
        print(f"[activity_log] failed to write log entry: {e}")
    finally: conn.close()

def log_error(error_type, error_message, context="", stack_trace=""):
    """
    Log system errors and exceptions to the activity log.
    
    Args:
        error_type: Category (DB_ERROR, UI_ERROR, VALIDATION_ERROR, etc.)
        error_message: The error message
        context: Where the error occurred (function name, user action)
        stack_trace: Full stack trace for debugging
    """
    log_action(
        action=f"ERROR_{error_type}",
        description=f"{context}: {error_message}",
        category="System Error",
        reason=stack_trace[:500] if stack_trace else ""
    )

def get_activity_logs(filter_text="", category_filter="All", date_range=None, limit=1000):
    conn = sqlite3.connect(get_db_path())
    cur = conn.cursor()
    query = "SELECT * FROM activity_logs WHERE 1=1"
    params = []
    
    if category_filter and category_filter != "All":
        query += " AND category = ?"
        params.append(category_filter)
        
    if filter_text:
        query += " AND (description LIKE ? OR user LIKE ? OR reason LIKE ?)"
        p = f"%{filter_text}%"
        params.extend([p, p, p])
    
    if date_range:
        try:
            days = int(date_range)
            cutoff = (datetime.now() - timedelta(days=days)).strftime('%Y-%m-%d %H:%M:%S')
            query += " AND timestamp >= ?"
            params.append(cutoff)
        except ValueError:
            pass
        
    query += f" ORDER BY log_id DESC LIMIT {int(limit)}"
    
    cur.execute(query, params)
    logs = cur.fetchall()
    conn.close()
    return logs

# --- TAGS ---
def add_program_tag(program_id, tag_name):
    conn = sqlite3.connect(get_db_path())
    cur = conn.cursor()
    try:
        normalized_tag = tag_name.strip().lstrip('#').lower()
        cur.execute("INSERT INTO program_tags (program_id, tag_name) VALUES (?, ?)", (program_id, normalized_tag))
        conn.commit()
        return True, f"Tag '#{normalized_tag}' added."
    except sqlite3.IntegrityError:
        return False, "This tag already exists on this program."
    except sqlite3.Error as e:
        return False, f"Error adding tag: {e}"
    finally: conn.close()

def remove_program_tag(program_id, tag_name):
    conn = sqlite3.connect(get_db_path())
    cur = conn.cursor()
    try:
        normalized_tag = tag_name.strip().lstrip('#').lower()
        cur.execute("DELETE FROM program_tags WHERE program_id=? AND tag_name=?", (program_id, normalized_tag))
        conn.commit()
        return True, "Tag removed."
    except sqlite3.Error as e:
        return False, f"Error removing tag: {e}"
    finally: conn.close()

def get_program_tags(program_id):
    conn = sqlite3.connect(get_db_path())
    cur = conn.cursor()
    cur.execute("SELECT tag_name FROM program_tags WHERE program_id = ?", (program_id,))
    tags = [row[0] for row in cur.fetchall()]
    conn.close()
    return tags

def update_program_tags(program_id, tag_string):
    new_tags = set(t.strip().lstrip('#').lower() for t in tag_string.split(',') if t.strip())
    current_tags = set(get_program_tags(program_id))
    
    for tag in (new_tags - current_tags): add_program_tag(program_id, tag)
    for tag in (current_tags - new_tags): remove_program_tag(program_id, tag)
    return True, f"Tags synced."

# --- ANALYTICS ---
def get_attendee_availment_count(pwd_id, program_id):
    conn = sqlite3.connect(get_db_path())
    cur = conn.cursor()
    cur.execute("""
        SELECT COUNT(*) FROM session_attendances sa 
        JOIN program_sessions ps ON sa.session_id = ps.session_id 
        WHERE sa.pwd_id=? AND ps.program_id=?
    """, (pwd_id, program_id))
    count = cur.fetchone()[0]
    conn.close()
    return count

def get_program_attendance_summary(program_id, year=None):
    """
    Get attendance summary for a program with optional year filter.
    Returns: [(pwd_id, first_name, last_name, barangay, total_sessions, first_visit, last_visit), ...]
    """
    conn = sqlite3.connect(get_db_path())
    cur = conn.cursor()
    
    query = """
        SELECT 
            m.pwd_id,
            m.first_name,
            m.last_name,
            m.barangay,
            COUNT(sa.session_id) as total_sessions,
            MIN(ps.session_date) as first_visit,
            MAX(ps.session_date) as last_visit
        FROM session_attendances sa
        JOIN program_sessions ps ON sa.session_id = ps.session_id
        JOIN members m ON sa.pwd_id = m.pwd_id
        WHERE ps.program_id = ?
    """
    
    params = [program_id]
    
    if year:
        query += " AND strftime('%Y', ps.session_date) = ?"
        params.append(str(year))
    
    query += " GROUP BY m.pwd_id ORDER BY m.last_name, m.first_name"
    
    cur.execute(query, params)
    rows = cur.fetchall()
    conn.close()
    return rows

def get_analytics_data():
    """
    Get all member data for analytics filtering and pivoting.
    Returns: {'all_members': [(pwd_id, first_name, ..., voter_status), ...]}
    """
    conn = sqlite3.connect(get_db_path())
    cur = conn.cursor()
    
    # Explicit columns required because SQLite ALTER TABLE adds columns to the end, breaking SELECT * indexed unpacking
    cur.execute("""
        SELECT 
            pwd_id, first_name, middle_name, last_name, suffix, birth_date, sex, 
            civil_status, is_solo_parent, disability_cats, mobility_status, remarks_notes, 
            barangay, house_address, skills, membership_status, education, org_scope, 
            org_position, guardian_name, guardian_rel, guardian_contact, member_contact, 
            member_email, blood_type, is_voter, photo_path
        FROM members ORDER BY last_name, first_name
    """)
    all_members = cur.fetchall()
    conn.close()
    
    return {'all_members': all_members}

def get_service_analytics_data():
    """
    Get transaction-level service data for Service Mode analytics.
    Returns only valid service transactions (voided sessions excluded).
    Audit/history data for voided sessions remains in the database and is not deleted.
    Returns: {
        'transactions': [(pwd_id, program_id, prog_name, date, cat, sex, brgy, dob, skill, disab), ...],
        'total_services': int
    }
    """
    conn = sqlite3.connect(get_db_path())
    cur = conn.cursor()
    
    # Join attendances with sessions, programs, and member details
    # Each row represents one service transaction (one person attending one session)
    cur.execute("""
        SELECT 
            m.pwd_id,
            p.program_id,
            p.name as program_name,
            ps.session_date,
            p.category,
            m.sex,
            m.barangay,
            m.birth_date,
            m.skills,
            m.disability_cats,
            m.civil_status,
            m.education,
            m.is_voter
        FROM session_attendances sa
        JOIN program_sessions ps ON sa.session_id = ps.session_id
        JOIN programs p ON ps.program_id = p.program_id
        JOIN members m ON sa.pwd_id = m.pwd_id
        WHERE ps.voided = 0
        ORDER BY ps.session_date DESC
    """)
    
    transactions = cur.fetchall()
    total_services = len(transactions)
    
    conn.close()
    
    return {
        'transactions': transactions,
        'total_services': total_services
    } 

def get_quick_stats_sql(program_id, year=None, month=None):
    conn = sqlite3.connect(get_db_path())
    cur = conn.cursor()
    conditions = ["ps.program_id = ?"]
    params = [program_id]
    if year:
        conditions.append("strftime('%Y', ps.session_date) = ?")
        params.append(str(year))
    if month:
        conditions.append("strftime('%m', ps.session_date) = ?")
        params.append(str(month))
        
    where_clause = " AND ".join(conditions)
    
    cur.execute(f"SELECT COUNT(DISTINCT sa.pwd_id) FROM session_attendances sa JOIN program_sessions ps ON sa.session_id = ps.session_id WHERE {where_clause}", params)
    total = cur.fetchone()[0]
    
    # Simple stats for now to save space/time
    stats = {"total": total, "male": 0, "female": 0, "seniors": 0, "minors": 0, "youth": 0}
    if total > 0:
        cur.execute(f"""
            SELECT 
                SUM(CASE WHEN m.sex = 'Male' THEN 1 ELSE 0 END),
                SUM(CASE WHEN m.sex = 'Female' THEN 1 ELSE 0 END)
            FROM session_attendances sa 
            JOIN program_sessions ps ON sa.session_id = ps.session_id 
            JOIN members m ON sa.pwd_id = m.pwd_id
            WHERE {where_clause}
        """, params)
        row = cur.fetchone()
        stats["male"] = row[0] or 0
        stats["female"] = row[1] or 0
        
    conn.close()
    return stats

# ===========================
# PHASE 3: REGISTRATION Logic
# ===========================
def check_duplicate_person(first_name, last_name, birth_date):
    """Check if a person already exists (fuzzy match)"""
    conn = sqlite3.connect(get_db_path())
    cur = conn.cursor()
    
    # 1. Exact Match on Name + DOB
    cur.execute("""
        SELECT pwd_id, first_name, last_name, barangay 
        FROM members 
        WHERE first_name = ? AND last_name = ? AND birth_date = ?
    """, (first_name, last_name, birth_date))
    exact = cur.fetchall()
    
    if exact:
        conn.close()
        return exact

    # 2. Fuzzy Match (Same Last Name + DOB) - Potential Typo in First Name
    cur.execute("""
        SELECT pwd_id, first_name, last_name, barangay 
        FROM members 
        WHERE last_name = ? AND birth_date = ?
    """, (last_name, birth_date))
    fuzzy = cur.fetchall()
    
    conn.close()
    return fuzzy

def check_duplicate_phone(member_contact, exclude_original=None):
    """
    Check if a Contact Number is already used by another member.
    Matches on digits-only so formatting differences (dashes/spaces) don't
    cause a missed match. Returns a list of (pwd_id, first_name, last_name,
    member_contact) rows for every other member sharing that number.
    """
    normalized_target = normalize_phone(member_contact)
    if not normalized_target:
        return []

    conn = sqlite3.connect(get_db_path())
    cur = conn.cursor()
    cur.execute("""
        SELECT pwd_id, first_name, last_name, member_contact
        FROM members
        WHERE member_contact IS NOT NULL AND member_contact != ''
    """)
    rows = cur.fetchall()
    conn.close()

    excluded_normalized = normalize_id(exclude_original) if exclude_original else ""
    matches = []
    for row in rows:
        r_id, r_contact = str(row[0]), row[3]
        if excluded_normalized and normalize_id(r_id) == excluded_normalized:
            continue
        if normalize_phone(r_contact) == normalized_target:
            matches.append(row)
    return matches

def check_id_conflict(pwd_id, exclude_original=None):
    """Check if ID is taken (strict normalized check)"""
    conn = sqlite3.connect(get_db_path())
    cur = conn.cursor()
    
    normalized = normalize_id(pwd_id)
    if not normalized:
        conn.close()
        return None
    
    # Fetch all members to check normalized ID to catch format variations
    cur.execute("SELECT pwd_id, first_name, last_name FROM members")
    rows = cur.fetchall()
    conn.close()
    
    excluded_normalized = normalize_id(exclude_original) if exclude_original else ""
    for row in rows:
        r_id = str(row[0])
        # Exclude the record being edited by LOGICAL ID, not raw formatting.
        # This means PWD-123-456 and PWD 123 456 are treated as the same ID.
        if excluded_normalized and normalize_id(r_id) == excluded_normalized:
            continue
        if normalize_id(r_id) == normalized:
            return row
            
    return None

def save_member(pwd_id, first, middle, last, suffix, dob, sex, disability_str, mobility_status, remarks, disability_context,
                barangay, address, skills_str, vital_status, education, 
                org_scope, org_position, is_update, original_id,
                guardian_name, guardian_rel, guardian_contact,
                member_contact, member_email, blood_type, voter_status,
                photo_path, civil_status, status_effective_date=""):
    
    # Structured status-effective date validation. Existing legacy status records
    # may remain undated until deliberately reviewed; new status transitions into
    # Deceased/Transferred require a structured date.
    non_active_statuses = {"Deceased", "Transferred Residence"}
    if status_effective_date:
        try:
            parsed_status_date = datetime.strptime(str(status_effective_date), "%Y-%m-%d").date()
            if parsed_status_date > datetime.now().date():
                return False, "Status Effective Date cannot be in the future."
            status_effective_date = parsed_status_date.isoformat()
        except (TypeError, ValueError):
            return False, "Status Effective Date must use the format YYYY-MM-DD."
    if not is_update and vital_status in non_active_statuses and not status_effective_date:
        return False, "Status Effective Date is required when registering a deceased or transferred member."

    conn = sqlite3.connect(get_db_path())
    cur = conn.cursor()
    
    try:
        # 1. Determine SQL Action
        if is_update:
            # Fetch current record for field-level change tracking
            cur.execute("SELECT * FROM members WHERE pwd_id = ?", (original_id,))
            old_record = cur.fetchone()
            old_status = str(old_record[15] or '') if old_record and len(old_record) > 15 else ''
            row_status_date = cur.execute("SELECT status_effective_date FROM members WHERE pwd_id = ?", (original_id,)).fetchone()
            old_status_effective_date = row_status_date[0] if row_status_date else None
            if vital_status in non_active_statuses and vital_status != old_status and not status_effective_date:
                return False, "Status Effective Date is required when changing a member to a deceased or transferred status."
            
            # Preserve old photo path if a new one is not provided
            if not photo_path and old_record and len(old_record) > 26:
                photo_path = old_record[26]
                

            # Distinguish formatting-only changes from a true logical ID migration.
            # If the normalized IDs are identical, retain the existing stored PK so
            # historical foreign keys do not churn merely because a user typed
            # different spaces/dashes. A different normalized ID is a real migration.
            logical_id_changed = normalize_id(original_id) != normalize_id(pwd_id)
            stored_pwd_id = pwd_id if logical_id_changed else original_id

            if logical_id_changed:
                # SQLite enforces the member FK immediately by default. Defer FK
                # checking for this transaction so dependent attendance rows can be
                # repointed before the member primary key changes.
                cur.execute("PRAGMA defer_foreign_keys = ON")
                cur.execute("""
                    UPDATE session_attendances
                    SET pwd_id=?
                    WHERE pwd_id=?
                """, (stored_pwd_id, original_id))

            cur.execute("""
                UPDATE members SET 
                    pwd_id=?, first_name=?, middle_name=?, last_name=?, suffix=?, 
                    birth_date=?, sex=?, disability_cats=?, mobility_status=?, remarks_notes=?, disability_context=?,
                    barangay=?, house_address=?, skills=?, membership_status=?,
                    education=?, org_scope=?, org_position=?,
                    guardian_name=?, guardian_rel=?, guardian_contact=?,
                    member_contact=?, member_email=?, blood_type=?, is_voter=?,
                    photo_path=?, civil_status=?, status_effective_date=?
                WHERE pwd_id=?
            """, (stored_pwd_id, first, middle, last, suffix, dob, sex, disability_str, mobility_status, remarks, disability_context,
                  barangay, address, skills_str, vital_status, education, org_scope, org_position,
                  guardian_name, guardian_rel, guardian_contact, member_contact, member_email,
                  blood_type, voter_status, photo_path, civil_status, status_effective_date,
                  original_id))
            
            # Build field-level change details
            # Members table columns (from schema): 0=pwd_id, 1=first_name, 2=middle_name, 3=last_name,
            # 4=suffix, 5=birth_date, 6=sex, 7=civil_status, 8=is_solo_parent, 9=disability_cats,
            # 10=mobility_status, 11=remarks_notes, 12=barangay, 13=house_address, 14=skills,
            # 15=membership_status, 16=education, 17=org_scope, 18=org_position,
            # 19=guardian_name, 20=guardian_rel, 21=guardian_contact, 22=member_contact,
            # 23=member_email, 24+=blood_type, is_voter, photo_path (migration columns)
            changes = []
            if old_record:
                field_checks = [
                    (0, stored_pwd_id, "PWD ID"),
                    (1, first, "First Name"),
                    (2, middle, "Middle Name"),
                    (3, last, "Last Name"),
                    (4, suffix, "Suffix"),
                    (5, dob, "Birth Date"),
                    (6, sex, "Sex"),
                    (9, disability_str, "Disability Categories"),
                    (11, remarks, "Remarks/Notes"),
                    (12, barangay, "Barangay"),
                    (13, address, "House Address"),
                    (14, skills_str, "Skills"),
                    (15, vital_status, "Membership Status"),
                    (16, education, "Education"),
                    (17, org_scope, "Org Scope"),
                    (18, org_position, "Org Position"),
                    (7, civil_status, "Civil Status")
                ]
                # Guardian and contact fields (indices 19-23)
                if len(old_record) > 19:
                    field_checks.extend([
                        (19, guardian_name, "Guardian Name"),
                        (20, guardian_rel, "Guardian Relationship"),
                        (21, guardian_contact, "Guardian Contact"),
                        (22, member_contact, "Member Contact"),
                        (23, member_email, "Member Email"),
                    ])
                # Migration columns (blood_type, is_voter, photo_path) — indices 24+
                if len(old_record) > 24:
                    field_checks.extend([
                        (24, blood_type, "Blood Type"),
                        (25, voter_status, "Voter Status"),
                    ])
                for idx, new_val, label in field_checks:
                    if idx < len(old_record):
                        old_val = str(old_record[idx] or "")
                        new_val_str = str(new_val or "")
                        if old_val != new_val_str:
                            changes.append(f"\u2022 {label}: \"{old_val}\" \u2192 \"{new_val_str}\"")
            
            if str(old_status_effective_date or '') != str(status_effective_date or ''):
                changes.append(f"\u2022 Status Effective Date: \"{old_status_effective_date or ''}\" → \"{status_effective_date or ''}\"")
            
            action_log = "UPDATE_MEMBER_PROFILE"
            if logical_id_changed:
                changes.insert(0, f"• PWD ID migration: \"{original_id}\" → \"{stored_pwd_id}\"")
            elif str(original_id) != str(pwd_id):
                changes.append(f"• PWD ID formatting ignored: \"{original_id}\" → \"{pwd_id}\"")
            if changes:
                detail = "\n".join(changes)
                desc = f"Updated {first} {last} ({stored_pwd_id}):\n{detail}"
            else:
                desc = f"Saved profile for {first} {last} ({stored_pwd_id}) with no changes."
            
        else:
            # INSERT
            cur.execute("""
                INSERT INTO members (
                    pwd_id, first_name, middle_name, last_name, suffix, 
                    birth_date, sex, disability_cats, mobility_status, remarks_notes, disability_context,
                    barangay, house_address, skills, membership_status,
                    education, org_scope, org_position,
                    guardian_name, guardian_rel, guardian_contact,
                    member_contact, member_email, blood_type, is_voter,
                    photo_path, civil_status, status_effective_date
                ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
            """, (pwd_id, first, middle, last, suffix, dob, sex, disability_str, mobility_status, remarks, disability_context,
                  barangay, address, skills_str, vital_status, education, org_scope, org_position,
                  guardian_name, guardian_rel, guardian_contact, member_contact, member_email,
                  blood_type, voter_status, photo_path, civil_status, status_effective_date))
                  
            action_log = "REGISTER_MEMBER"
            desc = f"Registered new member: {first} {last} ({pwd_id})"

        # Log it
        # Safe log: timestamp, action, description, category, reason, user
        cur.execute("""
            INSERT INTO activity_logs (timestamp, action, description, category, reason, user)
            VALUES (?, ?, ?, ?, ?, ?)
        """, (datetime.now().strftime('%Y-%m-%d %H:%M:%S'), action_log, desc, "Member Ops", "", "System"))

        conn.commit()
        return True, "Member record saved successfully."
        
    except sqlite3.IntegrityError as e:
        log_error("DB_ERROR", str(e), "save_member", traceback.format_exc())
        if "UNIQUE" in str(e):
            return False, "This PWD ID is already registered."
        return False, f"Database Integrity Error: {e}"
        
    except Exception as e:
        log_error("DB_ERROR", str(e), "save_member", traceback.format_exc())
        return False, f"Database Error: {e}"
        
    finally:
        conn.close()

def get_member_by_id(pwd_id):
    """Alias for get_member_details (used in tab_records)"""
    return get_member_details(pwd_id)

def get_search_suggestions(query):
    """Dynamic autocomplete suggestions"""
    conn = sqlite3.connect(get_db_path())
    cur = conn.cursor()
    # Search Name or ID
    p = f"%{query}%"
    cur.execute("SELECT pwd_id, first_name, last_name FROM members WHERE pwd_id LIKE ? OR last_name LIKE ? OR first_name LIKE ? LIMIT 10", (p, p, p))
    rows = cur.fetchall()
    conn.close()
    
    results = []
    for r in rows:
        results.append(f"{r[1]} {r[2]} ({r[0]})")
    return results

def delete_member(pwd_id):
    """Permanently delete a member and log the event."""
    try:
        conn = sqlite3.connect(get_db_path())
        cursor = conn.cursor()
        
        # Get name for logging before delete
        cursor.execute("SELECT first_name, last_name FROM members WHERE pwd_id = ?", (pwd_id,))
        row = cursor.fetchone()
        if not row:
            conn.close()
            return False, "Member not found"
        
        name = f"{row[0]} {row[1]}"
        
        cursor.execute("DELETE FROM members WHERE pwd_id = ?", (pwd_id,))
        conn.commit()
        conn.close()
        
        # Log the destruction of data
        from audit_manager import AuditLogger
        logger = AuditLogger()
        logger.log_event("DELETE_MEMBER", "System", {"pwd_id": pwd_id, "name": name}, 0, f"Permanently deleted member: {name} ({pwd_id})")
        
        return True, "Member deleted"
    except Exception as e:
        return False, str(e)
