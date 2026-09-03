import sqlite3
import unittest
from itertools import product
from pathlib import Path

from api.routes_analytics import generate_report
from tests.test_analytics_chunk18 import reference_report

DB = Path('mahogany_pwd_federation.db')


class AnalyticsChunk19BroadMatrixTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.member_pivots = [
            'Barangay', 'Sex', 'Civil Status', 'Education Level',
            'Voter Status', 'Age Segments (Strict)', 'Workforce Segments (PSA)',
            'Disability Type', 'Skill'
        ]
        cls.service_pivots = [
            'Barangay', 'Sex', 'Civil Status', 'Education Level', 'Voter Status', 'Age Segments (Strict)',
            'Workforce Segments (PSA)', 'Year (Growth Trend)',
            'Month (Seasonality)', 'Day of Week (Operational)',
            'Disability Type', 'Skill'
        ]
        con = sqlite3.connect(DB)
        try:
            cls.sex_values = [r[0] for r in con.execute("SELECT DISTINCT sex FROM members WHERE sex IS NOT NULL AND TRIM(sex) <> '' ORDER BY sex LIMIT 2")]
            cls.barangays = [r[0] for r in con.execute("SELECT DISTINCT barangay FROM members WHERE barangay IS NOT NULL AND TRIM(barangay) <> '' ORDER BY barangay LIMIT 3")]
            cls.disabilities = [r[0].split(',')[0].strip() for r in con.execute("SELECT disability_cats FROM members WHERE disability_cats IS NOT NULL AND TRIM(disability_cats) <> '' LIMIT 3")]
            cls.skills = [r[0].split(',')[0].strip() for r in con.execute("SELECT skills FROM members WHERE skills IS NOT NULL AND TRIM(skills) <> '' LIMIT 3")]
        finally:
            con.close()

    @staticmethod
    def _prod(**case):
        defaults = dict(subject='Everyone', pivot='Barangay', program_id=None, sex=None,
                        disability=None, skill=None, age_segment=None, voter=None,
                        civil_status=None, include_unskilled=True,
                        time_period='All Time', barangay=None)
        defaults.update(case)
        return generate_report(**defaults)

    def _assert_matches(self, **case):
        prod = self._prod(**case)
        ref = reference_report(**case)
        self.assertEqual(prod['metadata']['metric']['denominator'], ref['denominator'], case)
        self.assertEqual(prod['metadata']['total_people'], ref['total_people'], case)
        self.assertEqual(prod['results'], ref['results'], case)
        self.assertTrue(prod['metadata']['validation']['passed'], case)

    def test_people_pivots_across_key_filter_combinations(self):
        cases = []
        for pivot in self.member_pivots:
            cases.append(dict(subject='Everyone', pivot=pivot))
            for sex, barangay in product(self.sex_values[:2], self.barangays[:2]):
                cases.append(dict(subject='Everyone', pivot=pivot, sex=sex, barangay=barangay))
            for skill in self.skills[:2]:
                cases.append(dict(subject='Everyone', pivot=pivot, skill=skill, include_unskilled=False))
        for case in cases:
            with self.subTest(case=case):
                self._assert_matches(**case)

    def test_service_pivots_across_key_filter_combinations(self):
        cases = []
        for pivot in self.service_pivots:
            cases.append(dict(subject='Service', pivot=pivot))
            for sex, barangay in product(self.sex_values[:2], self.barangays[:2]):
                cases.append(dict(subject='Service', pivot=pivot, sex=sex, barangay=barangay))
            for skill in self.skills[:2]:
                cases.append(dict(subject='Service', pivot=pivot, skill=skill, include_unskilled=False))
            for disability in self.disabilities[:2]:
                cases.append(dict(subject='Service', pivot=pivot, disability=disability))
        for case in cases:
            with self.subTest(case=case):
                self._assert_matches(**case)

    def test_program_time_combination_grid(self):
        con = sqlite3.connect(DB)
        try:
            programs = [r[0] for r in con.execute('''
                SELECT DISTINCT p.program_id
                FROM session_attendances sa
                JOIN program_sessions ps ON sa.session_id = ps.session_id
                JOIN programs p ON ps.program_id = p.program_id
                WHERE ps.voided = 0
                ORDER BY p.program_id
                LIMIT 4
            ''')]
            years = [str(r[0]) for r in con.execute('''
                SELECT DISTINCT strftime('%Y', ps.session_date)
                FROM session_attendances sa
                JOIN program_sessions ps ON sa.session_id = ps.session_id
                WHERE ps.voided = 0 AND ps.session_date IS NOT NULL
                ORDER BY 1
                LIMIT 3
            ''')]
        finally:
            con.close()
        for pid, year in product(programs, years):
            with self.subTest(program_id=pid, time_period=year):
                self._assert_matches(subject='Service', pivot='Barangay', program_id=pid, time_period=year)

    def test_filter_monotonicity_independent_of_pivot(self):
        all_people = self._prod(subject='Everyone', pivot='Barangay')
        total_all = all_people['metadata']['total_people']
        for sex in self.sex_values[:2]:
            one = self._prod(subject='Everyone', pivot='Barangay', sex=sex)
            self.assertLessEqual(one['metadata']['total_people'], total_all)
            for barangay in self.barangays[:2]:
                two = self._prod(subject='Everyone', pivot='Barangay', sex=sex, barangay=barangay)
                self.assertLessEqual(two['metadata']['total_people'], one['metadata']['total_people'])

    def test_determinism_for_repeated_same_queries(self):
        cases = [
            dict(subject='Everyone', pivot='Skill'),
            dict(subject='Everyone', pivot='Barangay', sex=self.sex_values[0], barangay=self.barangays[0]),
            dict(subject='Service', pivot='Skill', skill=self.skills[0], include_unskilled=False),
            dict(subject='Service', pivot='Year (Growth Trend)'),
        ]
        for case in cases:
            with self.subTest(case=case):
                first = self._prod(**case)
                second = self._prod(**case)
                self.assertEqual(first, second)


if __name__ == '__main__':
    unittest.main()
