import os
import sqlite3

import database


BASE = dict(
    first="Ana",
    middle="",
    last="Member",
    suffix="",
    dob="1995-01-01",
    sex="Female",
    disability_str="Visual Disability, Physical Disability",
    mobility_status="",
    remarks="",
    disability_context="",
    barangay="Barangay 1",
    address="",
    skills_str="",
    vital_status="Active",
    education="",
    org_scope="",
    org_position="",
    guardian_name="",
    guardian_rel="",
    guardian_contact="",
    member_contact="0917",
    member_email="",
    blood_type="Unknown",
    voter_status="Not Registered",
    photo_path="",
    civil_status="Single",
    status_effective_date="",
)


def setup_db(tmp_path, monkeypatch):
    db_path = tmp_path / "test.db"
    monkeypatch.setattr(database, "get_db_path", lambda: str(db_path))
    database.init_db()
    conn = sqlite3.connect(db_path)
    conn.execute("PRAGMA foreign_keys=ON")
    conn.execute("DELETE FROM session_attendances")
    conn.execute("DELETE FROM members")
    conn.execute("DELETE FROM programs")
    conn.execute("DELETE FROM activity_logs")
    conn.commit()
    conn.close()
    return db_path


def register_member(pwd_id):
    return database.save_member(
        pwd_id=pwd_id,
        is_update=False,
        original_id=None,
        **BASE,
    )


def add_attendance(db_path, pwd_id):
    conn = sqlite3.connect(db_path)
    conn.execute("PRAGMA foreign_keys=ON")
    conn.execute(
        """INSERT INTO programs(
            name,start_date,end_date,category,location,remarks,skin,
            participant_label,purpose,funding,initiators,organizers
        ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)""",
        ("Prog", "2026-01-01", "2026-01-01", "Cat", "Loc", "", "", "", "", "", "", ""),
    )
    program_id = conn.execute("SELECT last_insert_rowid()").fetchone()[0]
    conn.execute(
        """INSERT INTO program_sessions(
            program_id,session_date,description,duration,title,location,encoded_by
        ) VALUES(?,?,?,?,?,?,?)""",
        (program_id, "2026-01-01", "Session", "1 day", "Test", "Loc", "System"),
    )
    session_id = conn.execute("SELECT last_insert_rowid()").fetchone()[0]
    conn.execute(
        "INSERT INTO session_attendances(session_id,pwd_id,attendance_notes,created_date) VALUES(?,?,?,?)",
        (session_id, pwd_id, "", "2026-01-01 00:00:00"),
    )
    conn.commit()
    conn.close()


def test_conflict_excludes_same_logical_id_even_when_formatting_differs(tmp_path, monkeypatch):
    setup_db(tmp_path, monkeypatch)
    assert register_member("PWD-123-456")[0]

    conflict = database.check_id_conflict(
        "PWD 123 456",
        exclude_original="PWD-123-456",
    )
    assert conflict is None


def test_formatting_only_edit_does_not_migrate_primary_key_or_attendance(tmp_path, monkeypatch):
    db_path = setup_db(tmp_path, monkeypatch)
    assert register_member("PWD-123-456")[0]
    add_attendance(db_path, "PWD-123-456")

    ok, msg = database.save_member(
        pwd_id="PWD 123 456",
        is_update=True,
        original_id="PWD-123-456",
        **BASE,
    )
    assert ok, msg

    conn = sqlite3.connect(db_path)
    members = conn.execute("SELECT pwd_id FROM members").fetchall()
    attendance = conn.execute("SELECT pwd_id FROM session_attendances").fetchall()
    conn.close()

    assert members == [("PWD-123-456",)]
    assert attendance == [("PWD-123-456",)]


def test_true_id_migration_repoints_attendance_without_orphans(tmp_path, monkeypatch):
    db_path = setup_db(tmp_path, monkeypatch)
    assert register_member("PWD-123-456")[0]
    add_attendance(db_path, "PWD-123-456")

    ok, msg = database.save_member(
        pwd_id="PWD-999-888",
        is_update=True,
        original_id="PWD-123-456",
        **BASE,
    )
    assert ok, msg

    conn = sqlite3.connect(db_path)
    conn.execute("PRAGMA foreign_keys=ON")
    members = conn.execute("SELECT pwd_id FROM members").fetchall()
    attendance = conn.execute("SELECT pwd_id FROM session_attendances").fetchall()
    orphan_count = conn.execute(
        """SELECT COUNT(*)
           FROM session_attendances sa
           LEFT JOIN members m ON m.pwd_id = sa.pwd_id
           WHERE m.pwd_id IS NULL"""
    ).fetchone()[0]
    conn.close()

    assert members == [("PWD-999-888",)]
    assert attendance == [("PWD-999-888",)]
    assert orphan_count == 0
