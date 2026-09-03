import sys
import os

# Add parent directory to sys.path so we can import internal modules like database and constants
script_dir = os.path.dirname(os.path.abspath(__file__))
parent_dir = os.path.dirname(script_dir)
if parent_dir not in sys.path:
    sys.path.append(parent_dir)

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

# Initialize FastAPI app
app = FastAPI(title="Refine Activity Pa more 1.2 - API")

# Setup CORS to allow the frontend to communicate with the API without cross-origin issues during development.
# The app always runs on a randomly assigned localhost port (see launcher.py's find_free_port()),
# so origins are matched by regex; a bare "http://127.0.0.1" allow-list entry would never match
# a real request since browsers always include the port in the Origin header.
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"http://(127\.0\.0\.1|localhost):\d+",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount the optimized preview folder as the default /images for fast UI rendering
images_path = os.path.join(parent_dir, "id_images", "preview")
os.makedirs(images_path, exist_ok=True)
app.mount("/images", StaticFiles(directory=images_path), name="images")

# Mount the 800x800 master folder for HD profiles like Member360
master_path = os.path.join(parent_dir, "id_images", "master")
os.makedirs(master_path, exist_ok=True)
app.mount("/master-images", StaticFiles(directory=master_path), name="master_images")

@app.get("/api/ping")
def ping():
    """Simple ping endpoint for the frontend to check server connection (the connection heartbeat!)."""
    return {"status": "pong"}

from constants import BUTUAN_BARANGAYS, DISABILITY_CATEGORIES, SKILLS_LIST, BLOOD_TYPES, EDUCATION_LEVELS, VOTER_STATUS, CIVIL_STATUS_LIST, ORG_SCOPES, ORG_POSITIONS, MOBILITY_STATUS

@app.get("/api/constants")
def get_constants():
    return {
        "barangays": BUTUAN_BARANGAYS,
        "disabilities": DISABILITY_CATEGORIES,
        "skills": SKILLS_LIST,
        "blood_types": BLOOD_TYPES,
        "education": EDUCATION_LEVELS,
        "voter_status": VOTER_STATUS,
        "civil_status": CIVIL_STATUS_LIST,
        "org_scopes": ORG_SCOPES,
        "org_positions": ORG_POSITIONS,
        "mobility_status": MOBILITY_STATUS
    }

import database
database.init_db()  # Ensure schema migrations run on every startup

from api.routes_members import router as members_router
from api.routes_programs import router as programs_router
from api.routes_analytics import router as analytics_router
from api.routes_settings import router as settings_router
from api.routes_auth import router as auth_router
from api.excel_exporter import router as export_router

app.include_router(members_router)
app.include_router(programs_router)
app.include_router(analytics_router)
app.include_router(settings_router)
app.include_router(auth_router)
app.include_router(export_router)

# Mount the static HTML UI to the root URL
web_path = os.path.join(parent_dir, "web")
os.makedirs(web_path, exist_ok=True)
app.mount("/", StaticFiles(directory=web_path, html=True), name="web")
