"""Plain-language methodology copy for Analytics.

This module holds only human-readable strings — the sentences that explain
what an Analytics result means, not how it's calculated. It's kept separate
from analytics_calculations.py on purpose: editing wording here can never
accidentally change a calculation, and changing a calculation there can
never accidentally leave stale wording behind.

Each constant maps to exactly one place it's used in analytics_calculations.py.
If you're rewording something, this is the only file you should need to touch.
"""

# --- Service metrics: attribute pivots (e.g. grouped by Disability Type, Skill) ---
SERVICE_ATTRIBUTE_POPULATION_DEFINITION = (
    "Valid service transactions — sessions that weren't voided. "
    "A member's past service still counts here even if their status has since changed."
)
SERVICE_ATTRIBUTE_PERCENTAGE_DEFINITION = (
    "The share of valid service transactions that involve this attribute; "
    "one transaction can count toward more than one attribute."
)

# --- Service metrics: non-attribute pivots (e.g. grouped by Barangay, Civil Status) ---
SERVICE_POPULATION_DEFINITION = (
    "Valid service transactions — sessions that weren't voided. "
    "A member's past service still counts here even if their status has since changed."
)
SERVICE_PERCENTAGE_DEFINITION = (
    "The share this category makes up of all valid service transactions in the filtered set."
)

# --- Shared across both Service branches ---
SERVICE_VALIDITY_RULE = "Only transactions from non-voided sessions are counted."
SERVICE_UNCERTAINTY_REASON = (
    "Analytics reports complete observed administrative service transactions, "
    "not a sample estimate."
)

# --- People metrics ---
PEOPLE_POPULATION_DEFINITION = "Active members, narrowed down by whatever filters are selected."
PEOPLE_ATTRIBUTE_PERCENTAGE_DEFINITION = "The share of filtered people who have this attribute."
PEOPLE_PERCENTAGE_DEFINITION = "The share of filtered people who fall into this category."
PEOPLE_VALIDITY_RULE = "Only members with active status are counted."
PEOPLE_UNCERTAINTY_REASON = (
    "Analytics reports complete observed administrative member records, not a sample estimate."
)
