"""
Configuration constants for Butuan City PWD Federation Database
Contains all static data: barangays, skills, disability categories, colors, etc.
"""
from datetime import datetime
import calendar

APP_NAME = "Butuan City PWD Federation Database"

BUTUAN_BARANGAYS = [
    "Agao", "Agusan Pequeño", "Ambago", "Amparo", "Ampayon", "Anticala", "Antongalon", "Aupagan",
    "Baan KM 3", "Baan Riverside", "Babag", "Bading", "Bancasi", "Banza", "Baobaoan", "Basag",
    "Bayanihan", "Bilay", "Bitan-agan", "Bit-os", "Bobon", "Bonbon", "Bugabus (M.J. Santos)",
    "Bugsukan", "Buhangin", "Cabcabon", "Camayahan", "Dagohoy", "Dankias", "Datu Silongan",
    "De Oro", "Diego Silang", "Don Francisco", "Doongan", "Dulag", "Dumalagan", "Florida",
    "Fort Poyohon", "Golden Ribbon", "Holy Redeemer", "Humabon", "Imadejas", "J.P. Rizal",
    "Kinamlutan", "Lapu-Lapu", "Lemon", "Leon Kilat", "Libertad", "Limaha", "Los Angeles",
    "Lumbocan", "Maguinda", "Mahay", "Mahogany", "Maibu", "Mandamo", "Manila de Bugabus",
    "Maon", "Masao", "Maug", "New Society Village", "Nongnong", "Obrero", "Ong Yiu",
    "Pagatpatan", "Pangabugan", "Pianing", "Pigdaulan", "Pinamanculan", "Rajah Soliman",
    "Salvacion", "San Ignacio", "San Mateo", "San Vicente", "Santo Niño", "Sikatuna",
    "Sumile", "Sumilihon", "Tagabaca", "Taguibo", "Taligaman", "Tandang Sora", "Tiniwisan",
    "Tungao", "Urduja", "Villa Kananga"
]

SKILLS_LIST = [
    "Welding (Arc/Gas/Technician)", "Driving (Non-Prof/Prof License)", "Tailoring/Dressmaking",
    "Cooking/Food Processing/Catering", "Baking and Pastry Arts", "Carpentry and Woodworking",
    "Electronics Repair", "Cosmetology/Beauty Salon", "Massage Therapy (Hilot)",
    "Pottery and Ceramics", "Handicrafts/Weaving", "Slipper Making", "Computer Literacy",
    "Agriculture/Farming", "Plumbing", "Housekeeping", "Arts/Painting", "Music"
]

DISABILITY_CATEGORIES = [
    "Physical Disability", "Visual Impairment", "Hearing Impairment", "Speech/Language Impairment",
    "Intellectual Disability", "Learning Disability", "Psychosocial Disability", 
    "Rare Disease", "Chronic Illness (Stroke-related)"
]

MOBILITY_STATUS = [
    "Full Independence",
    "Adaptive Independence (Solo)",
    "Navigational Support (Situational)",
    "Guided Navigation (Continuous)",
    "Wheeled Mobility (Self-Directed)",
    "Wheeled Mobility (Supported)",
    "Residential / Home-Based"
]

VITAL_STATUS = ["Active", "Deceased", "Transferred Residence"]

BLOOD_TYPES = ["Unknown", "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]

VOTER_STATUS = ["Not Registered", "Registered Voter", "SK Voter (Youth)", "Deactivated"]

CIVIL_STATUS_LIST = [
    "Single",
    "Married",
    "Widowed",
    "Separated (De Facto)",
    "Legally Separated",
    "Annulled",
    "Common Law / Live-in",
    "Solo Parent"
]

MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
DAYS = [str(i) for i in range(1, 32)]
YEARS = [str(i) for i in range(1920, 2027)]

EDUCATION_LEVELS = [
    "None / No Formal Schooling",
    "Elementary Undergraduate",
    "Elementary Graduate",
    "Junior High School Undergraduate",
    "Junior High School Graduate",
    "Senior High School Undergraduate",
    "Senior High School Graduate",
    "Technical-Vocational Graduate",
    "College Undergraduate",
    "College Graduate",
    "Post-Graduate (Masters Level)",
    "Post-Graduate (Doctoral Level)"
]

ORG_SCOPES = [
    "Regular Member (Local Resident)",
    "Barangay Chapter Officer (Local Leader)",
    "Federation Officer (City-wide Scope)",
    "CSO Representative (City-wide / Federation Body)"
]

# Analytics Pivot Options
PIVOT_CHOICES = [
    "Barangay",
    "Sex",
    "Age Segments (Strict)",
    "Workforce Segments (PSA)", 
    "Disability Type",
    "Livelihood Skill",
    "Education Level",
    "Voter Status",
    # --- TREND ANALYSIS ---
    "Year (Growth Trend)",
    "Month (Seasonality)",
    "Day of Week (Operational)"
]

ORG_POSITIONS = [
    "None / Regular Member",
    "President",
    "Vice-President",
    "Secretary",
    "Treasurer",
    "PIO (Public Information Officer)",
    "Auditor",
    "Business Manager",
    "Sergeant-at-Arms",
    "Board of Director / Trustee"
]

# Analytics Filter & Pivot Constants
SEX_FILTER = ["All Sexes", "Male", "Female"]
DISABILITY_FILTER = ["All Disability Types"] + DISABILITY_CATEGORIES
SKILLS_FILTER = ["All Skills", "(Unspecified)"] + SKILLS_LIST
AGE_FILTER = [
    "All Ages", 
    "Foundational Years (0-5)", 
    "School-Age Children (6-17)", 
    "Workforce Adults (18-59)", 
    "Senior Citizens (60+)"
]

VOTER_FILTER = ["All Voter Statuses"] + VOTER_STATUS

# UI Color Scheme
class Colors:
    # --- USER DESIGN SYSTEM MAPPING ---
    # Page Basics
    PAGE_BG = (255, 255, 255)       # #FFFFFF
    TEXT_BODY = (17, 17, 17)        # #111111
    
    # Headers
    HEADER_BG = (17, 24, 39)        # #111827
    TEXT_HEADER = (17, 24, 39)      # #111827
    HEADER_TEXT_W = (255, 255, 255) # #FFFFFF
    
    # Panels & Tables
    PANEL_BG = (245, 245, 245)      # #F5F5F5
    ROW_ALT = (249, 250, 251)       # #F9FAFB
    SELECTED_BG = (219, 234, 254)   # #DBEAFE
    SELECTED_BORDER = (37, 99, 235) # #2563EB
    
    # Buttons
    BTN_PRIMARY = (37, 99, 235)     # #2563EB (Blue)
    BTN_PRIMARY_HOVER = (29, 78, 216) # #1D4ED8
    
    BTN_SUCCESS = (5, 150, 105)     # #059669 (Green)
    BTN_SUCCESS_HOVER = (4, 120, 87) # #047857
    
    # --- BACKWARD COMPATIBILITY (Aliased to new system) ---
    BRAND_NAVY = HEADER_BG
    ACCENT_GREEN = BTN_SUCCESS
    ACCENT_RED = (192, 57, 43)     # Keeping Red for now
    ACCENT_BLUE = BTN_PRIMARY
    TEXT_NAVY = TEXT_HEADER
    BG_OFF_WHITE = PANEL_BG
    CARD_BG = ROW_ALT
    LABEL_GRAY = (100, 100, 100)
    ZEBRA_GRAY = ROW_ALT
    INSPECTOR_LABEL_BG = (235, 237, 239) # For Member 360 left column

def format_date_human(date_str, include_day=True):
    """
    Converts YYYY-MM-DD to a more readable format.
    Example: '2025-03-03' -> 'Monday, March 03, 2025'
    """
    if not date_str: return "N/A"
    try:
        # Some dates might have time components or different separators
        # We strip time if present and focus on the first 10 chars
        clean_date = str(date_str)[:10]
        dt = datetime.strptime(clean_date, '%Y-%m-%d')
        
        if include_day:
            return dt.strftime('%A, %B %d, %Y')
        else:
            return dt.strftime('%B %d, %Y')
    except (ValueError, TypeError):
        return str(date_str) # Fallback to original if parsing fails

def format_timestamp_human(timestamp_str):
    """
    Convert ISO timestamp to human-readable format.
    
    Input: "2024-02-17 15:07:11"
    Output: "February 17, 2024 at 3:07 PM"
    """
    if not timestamp_str: return "N/A"
    try:
        dt = datetime.strptime(str(timestamp_str)[:19], "%Y-%m-%d %H:%M:%S")
        return dt.strftime("%B %d, %Y at %I:%M %p")
    except (ValueError, TypeError):
        return str(timestamp_str)
