from fastapi import APIRouter, HTTPException, Body
import json
import os
import hashlib
import binascii

router = APIRouter(prefix="/api/auth", tags=["auth"])

PREFS_PATH = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "user_preferences.json")

def load_prefs() -> dict:
    if not os.path.exists(PREFS_PATH):
        return {}
    with open(PREFS_PATH, "r") as f:
        data = json.load(f)
        return data if isinstance(data, dict) else {}

def save_prefs(prefs: dict):
    with open(PREFS_PATH, "w") as f:
        json.dump(prefs, f, indent=2)

def hash_pin(pin: str, salt: str = ""):
    """Hash a numeric PIN using PBKDF2."""
    if not salt:
        salt = binascii.hexlify(os.urandom(16)).decode('ascii')
    
    pwdhash = hashlib.pbkdf2_hmac('sha256', pin.encode('utf-8'), salt.encode('utf-8'), 100000)
    pwdhash = binascii.hexlify(pwdhash).decode('ascii')
    return f"{salt}${pwdhash}"

def verify_pin(stored_hash, provided_pin):
    """Verify a PIN against a stored hash."""
    if not stored_hash: return True # No PIN set
    try:
        salt, hash_val = stored_hash.split('$')
        check_hash = hash_pin(provided_pin, salt)
        return check_hash == stored_hash
    except (ValueError, AttributeError, TypeError):
        # Malformed stored hash (missing '$' separator, wrong type, etc.)
        return False

@router.get("/encoders")
def get_encoders():
    prefs = load_prefs()
    return prefs.get("encoders", [])

@router.get("/preferences")
def get_auth_preferences():
    prefs = load_prefs()
    # If require_pin_startup is on, we force lock it if not already locked
    is_locked = prefs.get("is_locked", False)
    security_toggles = prefs.get("security_toggles", {
        "require_pin_startup": False,
        "require_pin_update": False,
        "require_pin_delete": False,
        "require_pin_export": False
    })
    
    if security_toggles.get("require_pin_startup"):
        is_locked = True
        
    active_encoder_name = prefs.get("active_encoder", "Admin")
    encoders = prefs.get("encoders", [])
    active_role = "Admin"
    for e in encoders:
        if isinstance(e, dict) and e.get("name") == active_encoder_name:
            active_role = e.get("role", "Admin")
            break

    return {
        "is_locked": is_locked,
        "active_encoder": active_encoder_name,
        "active_role": active_role,
        "security_toggles": security_toggles
    }

@router.post("/lock")
def lock_application():
    prefs = load_prefs()
    prefs["is_locked"] = True
    save_prefs(prefs)
    return {"status": "success"}

@router.post("/verify")
def verify_auth(payload: dict = Body(...)):
    name = payload.get("name")
    pin = payload.get("pin")
    
    prefs = load_prefs()
    encoders = prefs.get("encoders", [])
    
    encoder = next((e for e in encoders if isinstance(e, dict) and e.get("name") == name), None)
    if not encoder:
        raise HTTPException(status_code=404, detail="Encoder not found")
    
    if verify_pin(encoder.get("pin_hash"), str(pin)):
        # Update active encoder on successful verification
        prefs["active_encoder"] = name
        prefs["is_locked"] = False
        save_prefs(prefs)
        return {"status": "success", "encoder": encoder}
    else:
        raise HTTPException(status_code=401, detail="Invalid PIN")

@router.post("/set-pin")
def set_encoder_pin(payload: dict = Body(...)):
    name = payload.get("name")
    new_pin = payload.get("new_pin")
    
    if not name or not new_pin:
        raise HTTPException(status_code=400, detail="Name and PIN are required")
        
    prefs = load_prefs()
    encoders = prefs.get("encoders", [])
    
    for encoder in encoders:
        if isinstance(encoder, dict) and encoder.get("name") == name:
            encoder["pin_hash"] = hash_pin(str(new_pin))
            save_prefs(prefs)
            return {"status": "success"}
    
    raise HTTPException(status_code=404, detail="Encoder not found")

@router.post("/add-encoder")
def add_encoder(payload: dict = Body(...)):
    name = payload.get("name")
    role = payload.get("role", "Regular Encoder")
    
    if not name:
        raise HTTPException(status_code=400, detail="Name is required")
        
    prefs = load_prefs()
    encoders = prefs.get("encoders", [])
    
    # Check if name already exists
    if any((e.get("name") or "").lower() == name.lower() for e in encoders if isinstance(e, dict)):
        raise HTTPException(status_code=400, detail="Encoder with this name already exists")
        
    encoders.append({
        "name": name,
        "role": role,
        "pin_hash": "",  # Empty hash means no PIN set yet
        "photo_url": ""  # Can be expanded later
    })
    
    prefs["encoders"] = encoders
    save_prefs(prefs)
    return {"status": "success", "message": f"Encoder '{name}' added successfully."}

@router.post("/settings")
def update_security_settings(payload: dict = Body(...)):
    """Update global security toggles from the Admin dashboard."""
    prefs = load_prefs()
    
    if "security_toggles" in payload:
        prefs["security_toggles"] = payload["security_toggles"]
    
    if "is_locked" in payload:
        prefs["is_locked"] = payload["is_locked"]
        
    save_prefs(prefs)
    return {"status": "success"}
