"""
Audit Manager for Analytics Tab
Handles secure logging of data access events, parameters, and user actions.
Stores logs in local SQLite database for integrity.
"""
import sqlite3
import os
import json
from datetime import datetime

class AuditLogger:
    def __init__(self):
        self.db_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'audit_log.db')
        self.init_db()

    def init_db(self):
        """Initialize the audit database if it doesn't exist"""
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute('''
            CREATE TABLE IF NOT EXISTS access_logs (
                log_id INTEGER PRIMARY KEY AUTOINCREMENT,
                timestamp TEXT NOT NULL,
                user_action TEXT NOT NULL,
                target_subject TEXT,
                filter_params TEXT,
                result_count INTEGER,
                meta_info TEXT,
                encoder_name TEXT
            )
        ''')
        
        # Migration: Add encoder_name column if it doesn't exist
        cursor.execute("PRAGMA table_info(access_logs)")
        columns = [col[1] for col in cursor.fetchall()]
        if 'encoder_name' not in columns:
            cursor.execute("ALTER TABLE access_logs ADD COLUMN encoder_name TEXT")
            
        conn.commit()
        conn.close()

    def log_event(self, action, subject, filters, count, meta=None, encoder="Admin"):
        """
        Log a data access event.
        
        Args:
            action (str): Description of action (e.g. "VIEW_FENCE", "EXPORT_REPORT")
            subject (str): The dataset being viewed (e.g. "Program: Sports")
            filters (dict): Dictionary of active filters
            count (int): Number of records returned
            meta (str): Optional additional metadata
            encoder (str): The name of the active encoder (default: "Admin")
        """
        try:
            conn = sqlite3.connect(self.db_path)
            cursor = conn.cursor()
            
            timestamp = datetime.now().isoformat()
            filter_json = json.dumps(filters) if filters else "{}"
            
            cursor.execute('''
                INSERT INTO access_logs (timestamp, user_action, target_subject, filter_params, result_count, meta_info, encoder_name)
                VALUES (?, ?, ?, ?, ?, ?, ?)
            ''', (timestamp, action, subject, filter_json, count, meta, encoder))
            
            conn.commit()
            conn.close()
            return True
        except Exception as e:
            print(f"AUDIT LOG FAILURE: {e}")
            return False

    def get_recent_logs(self, limit=50):
        """Retrieve recent logs for audit review"""
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute('SELECT * FROM access_logs ORDER BY timestamp DESC LIMIT ?', (limit,))
        logs = cursor.fetchall()
        conn.close()
        return logs
