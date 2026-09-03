import sqlite3
import unittest
from datetime import datetime
from pathlib import Path


def _split(value):
    if value is None:
        return []
    return [x.strip() for x in str(value).split(',') if x.strip()]


def _has(value, wanted):
    return bool(wanted) and wanted in _split(value)


def _age(dob):
    if not dob:
        return -1
    try:
        d = datetime.strptime(str(dob)[:10], '%Y-%m-%d').date()
        today = datetime.today().date()
        return today.year - d.year - ((today.month, today.day) < (d.month, d.day))
    except (ValueError, TypeError):
        return -1


def _age_match(age, label):
    if age < 0:
        return False
    if 'Foundational' in label:
        return 0 <= age <= 5
    if 'School-Age' in label:
        return 6 <= age <= 17
    if 'Workforce' in label:
        return 18 <= age <= 59
    if 'Senior' in label:
        return age >= 60
    return True


class AnalyticsChunk10FilterMatrixTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.db = Path('mahogany_pwd_federation.db')

    def _members(self):
        conn = sqlite3.connect(self.db)
        rows = conn.execute('''
            SELECT pwd_id, birth_date, sex, civil_status, disability_cats,
                   barangay, skills, membership_status, education, is_voter
            FROM members
        ''').fetchall()
        conn.close()
        return rows

    def _service_rows(self):
        conn = sqlite3.connect(self.db)
        rows = conn.execute('''
            SELECT m.pwd_id, p.program_id, ps.session_date, m.sex,
                   m.barangay, m.birth_date, m.skills, m.disability_cats
            FROM session_attendances sa
            JOIN program_sessions ps ON sa.session_id = ps.session_id
            JOIN programs p ON ps.program_id = p.program_id
            JOIN members m ON sa.pwd_id = m.pwd_id
            WHERE ps.voided = 0
        ''').fetchall()
        conn.close()
        return rows

    def _report(self, **kwargs):
        from api.routes_analytics import generate_report
        defaults = dict(
            subject='Everyone', program_id=None, sex=None, disability=None,
            skill=None, age_segment=None, voter=None, civil_status=None,
            include_unskilled=True, time_period='All Time', barangay=None,
            pivot='Barangay',
        )
        defaults.update(kwargs)
        return generate_report(**defaults)

    def test_default_people_population_matches_independent_sql_scope(self):
        expected = sum(1 for r in self._members() if r[7] == 'Active')
        actual = self._report()['metadata']['total_people']
        self.assertEqual(actual, expected)

    def test_people_filter_combinations_never_expand_population(self):
        base = self._report()['metadata']['total_people']
        cases = [
            dict(sex='Male'),
            dict(sex='Female'),
            dict(barangay='Mahogany'),
            dict(civil_status='Single'),
            dict(voter='Registered'),
            dict(age_segment='Senior Citizens (60+)'),
        ]
        for params in cases:
            with self.subTest(params=params):
                result = self._report(**params)
                self.assertLessEqual(result['metadata']['total_people'], base)

    def test_chained_people_filters_are_monotonic(self):
        base = self._report()['metadata']['total_people']
        one = self._report(sex='Male')['metadata']['total_people']
        two = self._report(sex='Male', barangay='Mahogany')['metadata']['total_people']
        three = self._report(sex='Male', barangay='Mahogany', voter='Registered')['metadata']['total_people']
        self.assertLessEqual(one, base)
        self.assertLessEqual(two, one)
        self.assertLessEqual(three, two)

    def test_exclusive_people_pivots_reconcile_across_core_pivots(self):
        pivots = ['Barangay', 'Sex', 'Education Level', 'Civil Status', 'Voter Status', 'Age Segments (Strict)', 'Workforce Segments (PSA)']
        for pivot in pivots:
            with self.subTest(pivot=pivot):
                r = self._report(pivot=pivot)
                self.assertTrue(r['metadata']['validation']['passed'])
                self.assertEqual(sum(x['count'] for x in r['results']), r['metadata']['total_people'])

    def test_selected_skill_matrix_preserves_subset_and_metric_contract(self):
        for include_unskilled in (False, True):
            with self.subTest(include_unskilled=include_unskilled):
                r = self._report(
                    pivot='Skill',
                    skill='Welding (Arc/Gas/Technician)',
                    include_unskilled=include_unskilled,
                )
                self.assertLessEqual(r['metadata']['total_people'], 110)
                self.assertEqual(r['metadata']['metric']['denominator_unit'], 'unique_person')
                self.assertEqual(r['metadata']['metric']['denominator'], r['metadata']['total_people'])
                self.assertTrue(r['metadata']['validation']['passed'])

    def test_service_filter_matrix_reconciles_core_transaction_pivots(self):
        pivots = ['Barangay', 'Sex', 'Education Level', 'Civil Status', 'Year (Growth Trend)', 'Month (Seasonality)', 'Day of Week (Operational)']
        for pivot in pivots:
            with self.subTest(pivot=pivot):
                r = self._report(subject='Service', pivot=pivot)
                self.assertEqual(r['metadata']['metric']['unit_of_analysis'], 'valid_service_transaction')
                self.assertEqual(r['metadata']['metric']['denominator'], r['metadata']['total_observations'])
                self.assertTrue(r['metadata']['validation']['passed'])
                self.assertEqual(sum(x['count'] for x in r['results']), r['metadata']['total_observations'])

    def test_service_filters_only_reduce_or_hold_transaction_count(self):
        base = self._report(subject='Service', pivot='Barangay')['metadata']['total_observations']
        cases = [
            dict(program_id=21),
            dict(time_period='2025'),
            dict(sex='Male'),
            dict(barangay='Mahogany'),
            dict(skill='Welding (Arc/Gas/Technician)', include_unskilled=False),
            dict(disability='Physical Disability'),
        ]
        for params in cases:
            with self.subTest(params=params):
                value = self._report(subject='Service', pivot='Barangay', **params)['metadata']['total_observations']
                self.assertLessEqual(value, base)

    def test_voided_sessions_never_enter_service_baseline(self):
        conn = sqlite3.connect(self.db)
        total_joined = conn.execute('''
            SELECT COUNT(*)
            FROM session_attendances sa
            JOIN program_sessions ps ON sa.session_id = ps.session_id
        ''').fetchone()[0]
        valid = conn.execute('''
            SELECT COUNT(*)
            FROM session_attendances sa
            JOIN program_sessions ps ON sa.session_id = ps.session_id
            WHERE ps.voided = 0
        ''').fetchone()[0]
        voided = total_joined - valid
        conn.close()
        r = self._report(subject='Service', pivot='Barangay')
        self.assertEqual(r['metadata']['total_observations'], valid)
        self.assertGreater(voided, 0)

    def test_report_results_are_sorted_deterministically(self):
        r1 = self._report(pivot='Barangay')
        r2 = self._report(pivot='Barangay')
        self.assertEqual(r1['results'], r2['results'])

    def test_service_program_scope_is_consistent_for_multiple_programs(self):
        conn = sqlite3.connect(self.db)
        pids = [x[0] for x in conn.execute('SELECT DISTINCT program_id FROM program_sessions ORDER BY program_id LIMIT 3').fetchall()]
        conn.close()
        from api.routes_analytics import generate_report
        for pid in pids:
            with self.subTest(program_id=pid):
                r = generate_report(
                    subject='Service', program_id=pid, sex=None, disability=None,
                    skill=None, age_segment=None, voter=None, civil_status=None,
                    include_unskilled=True, time_period='All Time', barangay=None,
                    pivot='Barangay'
                )
                direct = sum(1 for row in self._service_rows() if row[1] == pid)
                self.assertEqual(r['metadata']['total_observations'], direct)


if __name__ == '__main__':
    unittest.main()
