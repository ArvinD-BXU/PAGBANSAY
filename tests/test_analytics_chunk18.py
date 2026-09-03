import sqlite3
import unittest
from collections import Counter
from datetime import datetime
from pathlib import Path

from api.routes_analytics import generate_report

DB = Path('mahogany_pwd_federation.db')


def _tokens(value):
    if value is None:
        return []
    return [t.strip() for t in str(value).split(',') if t.strip()]


def _has_token(value, wanted):
    return bool(wanted) and wanted in _tokens(value)


def _age(dob):
    try:
        d = datetime.strptime(str(dob)[:10], '%Y-%m-%d').date()
    except (ValueError, TypeError):
        return None
    today = datetime.today().date()
    return today.year - d.year - ((today.month, today.day) < (d.month, d.day))


def _age_group(age, requested):
    if age is None:
        return None
    if requested in ('Foundational (0-5)', 'Foundational'):
        return 0 <= age <= 5
    if requested in ('School-Age (6-17)', 'School-Age'):
        return 6 <= age <= 17
    if requested in ('Senior Citizens (60+)', 'Seniors (60+)', 'Seniors'):
        return age >= 60
    if requested in ('Workforce (18-59)', 'Workforce'):
        return 18 <= age <= 59
    return True


def _age_label(age):
    if age is None:
        return 'Unknown Age'
    if age <= 5:
        return 'Foundational (0-5)'
    if age <= 17:
        return 'School-Age (6-17)'
    if age <= 59:
        return 'Workforce (18-59)'
    return 'Seniors (60+)'


def _workforce_label(age):
    if age is None:
        return 'Unknown Age'
    if age < 15:
        return 'Minors (0-14)'
    if age <= 24:
        return 'Young Workforce (15-24)'
    if age <= 59:
        return 'Established Workforce (25-59)'
    return 'Retirees (60+)'


def _member_rows():
    con = sqlite3.connect(DB)
    try:
        return con.execute(
            '''SELECT pwd_id, birth_date, sex, civil_status, disability_cats,
                      barangay, skills, membership_status, education, is_voter
               FROM members'''
        ).fetchall()
    finally:
        con.close()


def _service_rows():
    con = sqlite3.connect(DB)
    try:
        return con.execute(
            '''SELECT m.pwd_id, p.program_id, p.name, ps.session_date,
                      p.category, m.sex, m.barangay, m.birth_date,
                      m.skills, m.disability_cats, m.civil_status,
                      m.education, m.is_voter
               FROM session_attendances sa
               JOIN program_sessions ps ON sa.session_id = ps.session_id
               JOIN programs p ON ps.program_id = p.program_id
               JOIN members m ON sa.pwd_id = m.pwd_id
               WHERE ps.voided = 0'''
        ).fetchall()
    finally:
        con.close()


def reference_report(*, subject='Everyone', pivot='Barangay', program_id=None,
                     sex=None, disability=None, skill=None, age_segment=None,
                     voter=None, civil_status=None, include_unskilled=True,
                     time_period='All Time', barangay=None):
    '''Independent oracle: direct SQLite reads + standard-library aggregation.

    This intentionally does not import analytics_calculations and does not reuse
    production filtering/aggregation helpers.
    '''
    if subject == 'Everyone':
        rows = _member_rows()
        filtered = []
        for r in rows:
            pwd_id, dob, r_sex, r_civil, r_disab, r_brgy, r_skill, status, education, voter = r
            if status != 'Active':
                continue
            if sex and sex not in ('All', 'All Sexes') and r_sex != sex:
                continue
            if disability and disability not in ('All', 'All Disability Types') and not _has_token(r_disab, disability):
                continue
            if voter and voter not in ('All', 'All Voter Statuses') and voter != voter.strip():
                raise AssertionError('bad reference fixture')
            if voter and voter not in ('All', 'All Voter Statuses') and (r[9] or 'Unknown') != voter:
                continue
            if barangay and barangay not in ('All', 'All Barangays') and r_brgy != barangay:
                continue
            if civil_status and civil_status not in ('All', 'All Statuses') and r_civil != civil_status:
                continue
            if skill and skill not in ('All', 'All Skills'):
                has_skill = bool(_tokens(r_skill))
                if not has_skill:
                    if not include_unskilled:
                        continue
                elif not _has_token(r_skill, skill):
                    continue
            if age_segment and age_segment not in ('All', 'All Ages'):
                if not _age_group(_age(dob), age_segment):
                    continue
            filtered.append(r)

        people_count = len({r[0] for r in filtered})
        c = Counter()
        for pwd_id, dob, r_sex, r_civil, r_disab, r_brgy, r_skill, status, education, voter in filtered:
            if pivot == 'Barangay':
                c[r_brgy or 'Unspecified'] += 1
            elif pivot == 'Sex':
                c[r_sex or 'Unspecified'] += 1
            elif pivot in ('Education', 'Education Level'):
                c[education or 'Unspecified'] += 1
            elif pivot == 'Civil Status':
                c[r_civil or 'Unknown'] += 1
            elif pivot == 'Voter Status':
                c[voter or 'Unknown'] += 1
            elif pivot == 'Age Segments (Strict)':
                c[_age_label(_age(dob))] += 1
            elif pivot == 'Workforce Segments (PSA)':
                c[_workforce_label(_age(dob))] += 1
            elif pivot == 'Disability Type':
                vals = list(dict.fromkeys(_tokens(r_disab)))
                if vals:
                    for v in vals:
                        c[v] += 1
                else:
                    c['Unspecified'] += 1
            elif pivot == 'Skill':
                vals = list(dict.fromkeys(_tokens(r_skill)))
                if vals:
                    for v in vals:
                        c[v] += 1
                else:
                    c['No Skills Recorded'] += 1
            else:
                raise AssertionError(f'Unsupported reference People pivot: {pivot}')

        results = [{'label': label, 'count': count} for label, count in sorted(c.items(), key=lambda x: (-x[1], x[0]))]
        denom = people_count
        for item in results:
            item['percentage'] = round((item['count'] / denom) * 100, 1) if denom else 0.0
        return {'results': results, 'denominator': denom, 'total_people': people_count}

    if subject != 'Service':
        raise AssertionError(subject)

    rows = _service_rows()
    filtered = []
    now_year = datetime.today().year
    for r in rows:
        pwd_id, pid, pname, sdate, category, r_sex, r_brgy, dob, r_skill, r_disab, r_civil, r_edu, r_voter = r
        if program_id is not None and pid != program_id:
            continue
        if time_period and time_period not in ('All', 'All Time'):
            try:
                year = datetime.strptime(str(sdate)[:10], '%Y-%m-%d').year
            except (ValueError, TypeError):
                continue
            if time_period == 'This Year' and year != now_year:
                continue
            if time_period == 'Last Year' and year != now_year - 1:
                continue
            if str(time_period).isdigit() and year != int(time_period):
                continue
        if sex and sex not in ('All', 'All Sexes') and r_sex != sex:
            continue
        if disability and disability not in ('All', 'All Disability Types') and not _has_token(r_disab, disability):
            continue
        if voter and voter not in ('All', 'All Voter Statuses') and r_voter != voter:
            continue
        if barangay and barangay not in ('All', 'All Barangays') and r_brgy != barangay:
            continue
        if civil_status and civil_status not in ('All', 'All Statuses') and r_civil != civil_status:
            continue
        if skill and skill not in ('All', 'All Skills'):
            has_skill = bool(_tokens(r_skill))
            if not has_skill and not include_unskilled:
                continue
            if has_skill and not _has_token(r_skill, skill):
                continue
        if age_segment and age_segment not in ('All', 'All Ages') and not _age_group(_age(dob), age_segment):
            continue
        filtered.append(r)

    c = Counter()
    for pwd_id, pid, pname, sdate, category, r_sex, r_brgy, dob, r_skill, r_disab, r_civil, r_edu, r_voter in filtered:
        if pivot == 'Barangay':
            c[r_brgy or 'Unspecified'] += 1
        elif pivot == 'Sex':
            c[r_sex or 'Unspecified'] += 1
        elif pivot in ('Education', 'Education Level'):
            c[r_edu or 'Unknown'] += 1
        elif pivot == 'Civil Status':
            c[r_civil or 'Unknown'] += 1
        elif pivot == 'Voter Status':
            c[r_voter or 'Unknown'] += 1
        elif pivot == 'Age Segments (Strict)':
            c[_age_label(_age(dob))] += 1
        elif pivot == 'Workforce Segments (PSA)':
            c[_workforce_label(_age(dob))] += 1
        elif pivot == 'Year (Growth Trend)':
            try:
                c[str(datetime.strptime(str(sdate)[:10], '%Y-%m-%d').year)] += 1
            except (ValueError, TypeError):
                pass
        elif pivot == 'Month (Seasonality)':
            try:
                c[datetime.strptime(str(sdate)[:10], '%Y-%m-%d').strftime('%B')] += 1
            except (ValueError, TypeError):
                pass
        elif pivot == 'Day of Week (Operational)':
            try:
                c[datetime.strptime(str(sdate)[:10], '%Y-%m-%d').strftime('%A')] += 1
            except (ValueError, TypeError):
                pass
        elif pivot == 'Disability Type':
            vals = list(dict.fromkeys(_tokens(r_disab)))
            for v in vals or ['Unspecified']:
                c[v] += 1
        elif pivot == 'Skill':
            vals = list(dict.fromkeys(_tokens(r_skill)))
            if vals:
                for v in vals:
                    c[v] += 1
            else:
                c['No Skills Recorded'] += 1
        else:
            raise AssertionError(f'Unsupported reference Service pivot: {pivot}')

    results = [{'label': label, 'count': count} for label, count in sorted(c.items(), key=lambda x: (-x[1], x[0]))]
    denom = len(filtered)
    for item in results:
        item['percentage'] = round((item['count'] / denom) * 100, 1) if denom else 0.0
    return {'results': results, 'denominator': denom, 'total_people': len({r[0] for r in filtered})}


class AnalyticsChunk18IndependentReferenceTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.cases = [
            dict(subject='Everyone', pivot='Barangay'),
            dict(subject='Everyone', pivot='Sex'),
            dict(subject='Everyone', pivot='Civil Status'),
            dict(subject='Everyone', pivot='Education Level'),
            dict(subject='Everyone', pivot='Voter Status'),
            dict(subject='Everyone', pivot='Age Segments (Strict)'),
            dict(subject='Everyone', pivot='Workforce Segments (PSA)'),
            dict(subject='Everyone', pivot='Disability Type'),
            dict(subject='Everyone', pivot='Skill'),
            dict(subject='Everyone', pivot='Skill', skill='Welding (Arc/Gas/Technician)', include_unskilled=False),
            dict(subject='Everyone', pivot='Skill', skill='Welding (Arc/Gas/Technician)', include_unskilled=True),
            dict(subject='Service', pivot='Barangay'),
            dict(subject='Service', pivot='Sex'),
            dict(subject='Service', pivot='Year (Growth Trend)'),
            dict(subject='Service', pivot='Month (Seasonality)'),
            dict(subject='Service', pivot='Day of Week (Operational)'),
            dict(subject='Service', pivot='Disability Type'),
            dict(subject='Service', pivot='Skill'),
            dict(subject='Service', pivot='Barangay', program_id=21),
            dict(subject='Service', pivot='Barangay', time_period='2025'),
            dict(subject='Service', pivot='Sex', sex='Male'),
            dict(subject='Service', pivot='Barangay', skill='Welding (Arc/Gas/Technician)', include_unskilled=False),
            dict(subject='Service', pivot='Barangay', disability='Physical Disability'),
        ]

    def _prod(self, **case):
        defaults = dict(program_id=None, sex=None, disability=None, skill=None,
                        age_segment=None, voter=None, civil_status=None,
                        include_unskilled=True, time_period='All Time', barangay=None)
        defaults.update(case)
        return generate_report(**defaults)

    def test_production_matches_independent_reference_for_core_cases(self):
        for case in self.cases:
            with self.subTest(case=case):
                ref = reference_report(**case)
                prod = self._prod(**case)
                self.assertEqual(prod['metadata']['metric']['denominator'], ref['denominator'])
                self.assertEqual(prod['metadata']['total_people'], ref['total_people'])
                self.assertEqual(prod['results'], ref['results'])

    def test_independent_reference_confirms_service_status_is_not_a_scope_filter(self):
        ref = reference_report(subject='Service', pivot='Barangay', program_id=21)
        prod = self._prod(subject='Service', pivot='Barangay', program_id=21)
        self.assertEqual(prod['metadata']['total_observations'], ref['denominator'])
        self.assertGreater(prod['metadata']['total_people'], 0)
        # There are historical service records for people whose current status is not Active.
        con = sqlite3.connect(DB)
        try:
            historical = con.execute('''
                SELECT COUNT(DISTINCT sa.pwd_id)
                FROM session_attendances sa
                JOIN program_sessions ps ON sa.session_id = ps.session_id
                JOIN members m ON sa.pwd_id = m.pwd_id
                WHERE ps.voided = 0 AND m.membership_status != 'Active'
            ''').fetchone()[0]
        finally:
            con.close()
        self.assertGreater(historical, 0)


if __name__ == '__main__':
    unittest.main()
