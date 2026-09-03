import os
import sqlite3
import tempfile
import unittest
from contextlib import closing

import database


OLD_MEMBERS_SCHEMA = """
CREATE TABLE members (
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
    member_email TEXT DEFAULT '',
    blood_type TEXT DEFAULT 'Unknown',
    is_voter TEXT DEFAULT 'Not Registered',
    photo_path TEXT DEFAULT '',
    disability_context TEXT DEFAULT ''
)
"""


class StatusEffectiveDateMigrationTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.old_path = database.get_db_path
        database.get_db_path = lambda: os.path.join(self.tmp.name, "test.db")

    def tearDown(self):
        database.get_db_path = self.old_path
        self.tmp.cleanup()

    def test_fresh_schema_contains_status_effective_date_and_seeds(self):
        database.init_db()
        with closing(sqlite3.connect(database.get_db_path())) as conn:
            cols = [r[1] for r in conn.execute("PRAGMA table_info(members)").fetchall()]
            version = conn.execute("PRAGMA user_version").fetchone()[0]
            member_count = conn.execute("SELECT COUNT(*) FROM members").fetchone()[0]
        self.assertIn("status_effective_date", cols)
        self.assertEqual(cols[-1], "status_effective_date")
        self.assertEqual(version, 3)
        self.assertGreater(member_count, 0)

    def test_existing_database_migrates_additively_and_preserves_data(self):
        db = database.get_db_path()
        with closing(sqlite3.connect(db)) as conn:
            conn.executescript(OLD_MEMBERS_SCHEMA)
            conn.execute(
                "INSERT INTO members (pwd_id, first_name, last_name, birth_date, sex, membership_status) "
                "VALUES (?,?,?,?,?,?)",
                ("PWD-LEGACY", "Legacy", "Member", "1980-01-01", "Male", "Deceased"),
            )
            conn.execute("PRAGMA user_version = 2")
            conn.commit()

        database.init_db()
        with closing(sqlite3.connect(db)) as conn:
            cols = [r[1] for r in conn.execute("PRAGMA table_info(members)").fetchall()]
            version = conn.execute("PRAGMA user_version").fetchone()[0]
            row = conn.execute(
                "SELECT membership_status, status_effective_date FROM members WHERE pwd_id='PWD-LEGACY'"
            ).fetchone()

        self.assertIn("status_effective_date", cols)
        self.assertEqual(cols[-1], "status_effective_date")
        self.assertEqual(version, 3)
        self.assertEqual(row, ("Deceased", None))

    def test_new_deceased_transition_requires_effective_date(self):
        database.init_db()
        ok, message = database.save_member(
            pwd_id="PWD-NEW", first="New", middle="", last="Member", suffix="", dob="1980-01-01",
            sex="Male", disability_str="", mobility_status="", remarks="", disability_context="",
            barangay="Agao", address="", skills_str="", vital_status="Deceased", education="",
            org_scope="", org_position="", is_update=False, original_id=None,
            guardian_name="", guardian_rel="", guardian_contact="", member_contact="", member_email="",
            blood_type="Unknown", voter_status="Not Registered", photo_path="", civil_status="Single",
            status_effective_date=""
        )
        self.assertFalse(ok)
        self.assertIn("required", message.lower())

    def test_invalid_and_future_dates_are_rejected(self):
        database.init_db()
        base = dict(
            pwd_id="PWD-NEW", first="New", middle="", last="Member", suffix="", dob="1980-01-01",
            sex="Male", disability_str="", mobility_status="", remarks="", disability_context="",
            barangay="Agao", address="", skills_str="", vital_status="Active", education="",
            org_scope="", org_position="", is_update=False, original_id=None,
            guardian_name="", guardian_rel="", guardian_contact="", member_contact="", member_email="",
            blood_type="Unknown", voter_status="Not Registered", photo_path="", civil_status="Single",
        )
        ok, message = database.save_member(**base, status_effective_date="2026-99-99")
        self.assertFalse(ok)
        self.assertIn("YYYY-MM-DD", message)
        ok, message = database.save_member(**base, status_effective_date="2999-01-01")
        self.assertFalse(ok)
        self.assertIn("future", message.lower())

    def test_valid_status_effective_date_is_persisted(self):
        database.init_db()
        ok, message = database.save_member(
            pwd_id="PWD-NEW", first="New", middle="", last="Member", suffix="", dob="1980-01-01",
            sex="Male", disability_str="", mobility_status="", remarks="", disability_context="",
            barangay="Agao", address="", skills_str="", vital_status="Deceased", education="",
            org_scope="", org_position="", is_update=False, original_id=None,
            guardian_name="", guardian_rel="", guardian_contact="", member_contact="", member_email="",
            blood_type="Unknown", voter_status="Not Registered", photo_path="", civil_status="Single",
            status_effective_date="2026-01-15"
        )
        self.assertTrue(ok, message)
        with closing(sqlite3.connect(database.get_db_path())) as conn:
            row = conn.execute(
                "SELECT membership_status, status_effective_date FROM members WHERE pwd_id='PWD-NEW'"
            ).fetchone()
        self.assertEqual(row, ("Deceased", "2026-01-15"))


if __name__ == "__main__":
    unittest.main()
