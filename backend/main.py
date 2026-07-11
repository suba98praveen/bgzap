import warnings
import asyncio
warnings.filterwarnings("ignore")

from io import BytesIO
from pathlib import Path
import os
import re
import smtplib
import ssl
from email.message import EmailMessage
import threading

from fastapi import FastAPI, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response, JSONResponse
from PIL import Image, ImageFilter, ImageEnhance
from rembg import remove, new_session
from pydantic import BaseModel

# =====================================================
# OPTIONAL AI IMPORTS
# App still starts for Remove BG even if upscale libs are missing.
# Upscale endpoint returns a clear error when AI libs/models are missing.
# =====================================================

AI_IMPORT_ERROR = None
try:
    import cv2
    import numpy as np
    import torch
    from basicsr.archs.rrdbnet_arch import RRDBNet
    from realesrgan import RealESRGANer
    from gfpgan import GFPGANer
except Exception as error:  # pragma: no cover
    cv2 = None
    np = None
    torch = None
    RRDBNet = None
    RealESRGANer = None
    GFPGANer = None
    AI_IMPORT_ERROR = error

# =====================================================
# APP
# =====================================================

app = FastAPI(title="BG Remover + AI Upscaler API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# =====================================================
# CONFIG
# =====================================================

BASE_DIR = Path(__file__).resolve().parent

REALESRGAN_MODEL_PATH = BASE_DIR / "weights" / "RealESRGAN_x4plus.pth"
GFPGAN_MODEL_PATH = BASE_DIR / "weights" / "GFPGANv1.4.pth"

TILE = 256
TILE_PAD = 10
PRE_PAD = 0

APPLY_DENOISE = True
DENOISE_STRENGTH = 2

FACE_WEIGHT = 0.35

APPLY_SHARPEN = True
SHARPEN_RADIUS = 1.2
SHARPEN_PERCENT = 90
SHARPEN_THRESHOLD = 3

CONTRAST_BOOST = 1.03
COLOR_BOOST = 1.02

SUPPORTED_UPSCALE = {1, 2, 4}

# =====================================================
# CONTACT EMAIL CONFIG
# =====================================================
# Keep SMTP_APP_PASSWORD only in server environment variables.
# Do NOT put Gmail app password in frontend code or GitHub.
SMTP_HOST = os.getenv("SMTP_HOST", "smtp.gmail.com")
SMTP_PORT = int(os.getenv("SMTP_PORT", "587"))
SMTP_EMAIL = os.getenv("SMTP_EMAIL", "bgremoverkit@gmail.com")
SMTP_APP_PASSWORD = os.getenv("SMTP_APP_PASSWORD", "")
CONTACT_RECEIVER = os.getenv("CONTACT_RECEIVER", "bgremoverkit@gmail.com")


class ContactRequest(BaseModel):
    name: str
    email: str
    subject: str
    message: str


# Lazy-loaded AI model cache
_ai_lock = threading.Lock()

# Queue/lock for heavy AI processing.
# This prevents multiple users from running CPU-heavy remove/upscale jobs at the same time.
_process_lock = asyncio.Lock()
bg_upsampler = None
face_enhancer = None

# =====================================================
# REMBG MODEL
# =====================================================

print("Loading background removal model...")
session = new_session("isnet-general-use")
print("Background removal model loaded successfully!")

# =====================================================
# HELPERS
# =====================================================

def pil_resize_fallback(image: Image.Image, upscale: int) -> Image.Image:
    """Fallback resize used only when upscale is 1 or for alpha masks."""
    if upscale == 1:
        return image

    return image.resize(
        (image.width * upscale, image.height * upscale),
        Image.LANCZOS,
    )


def ensure_ai_dependencies():
    if AI_IMPORT_ERROR is not None:
        raise RuntimeError(
            "AI upscale libraries are not loaded. Install/check torch, basicsr, "
            f"realesrgan, gfpgan, opencv-python. Original error: {AI_IMPORT_ERROR}"
        )

    if not REALESRGAN_MODEL_PATH.exists():
        raise FileNotFoundError(
            f"RealESRGAN model not found: {REALESRGAN_MODEL_PATH}. "
            "Put RealESRGAN_x4plus.pth in the same folder as main.py."
        )


def get_device():
    ensure_ai_dependencies()
    return torch.device("cuda" if torch.cuda.is_available() else "cpu")


def load_realesrgan():
    global bg_upsampler

    ensure_ai_dependencies()

    if bg_upsampler is not None:
        return bg_upsampler

    with _ai_lock:
        if bg_upsampler is not None:
            return bg_upsampler

        device = get_device()
        print(f"Loading RealESRGAN model on {device}...")

        model = RRDBNet(
            num_in_ch=3,
            num_out_ch=3,
            num_feat=64,
            num_block=23,
            num_grow_ch=32,
            scale=4,
        )

        bg_upsampler = RealESRGANer(
            scale=4,
            model_path=str(REALESRGAN_MODEL_PATH),
            model=model,
            tile=TILE,
            tile_pad=TILE_PAD,
            pre_pad=PRE_PAD,
            half=torch.cuda.is_available(),
            device=device,
        )

        print("RealESRGAN model loaded successfully!")
        return bg_upsampler


def load_gfpgan(background_upsampler):
    global face_enhancer

    ensure_ai_dependencies()

    if face_enhancer is not None:
        return face_enhancer

    if not GFPGAN_MODEL_PATH.exists():
        print(f"GFPGAN model not found: {GFPGAN_MODEL_PATH}. Face restore will be skipped.")
        return None

    with _ai_lock:
        if face_enhancer is not None:
            return face_enhancer

        print("Loading GFPGAN model...")

        face_enhancer = GFPGANer(
            model_path=str(GFPGAN_MODEL_PATH),
            upscale=4,
            arch="clean",
            channel_multiplier=2,
            bg_upsampler=background_upsampler,
        )

        print("GFPGAN model loaded successfully!")
        return face_enhancer


def image_has_face(img_bgr) -> bool:
    if cv2 is None:
        return False

    gray = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2GRAY)
    cascade_path = cv2.data.haarcascades + "haarcascade_frontalface_default.xml"
    face_cascade = cv2.CascadeClassifier(cascade_path)

    if face_cascade.empty():
        return False

    faces = face_cascade.detectMultiScale(
        gray,
        scaleFactor=1.1,
        minNeighbors=4,
        minSize=(25, 25),
    )

    return len(faces) > 0


def apply_denoise(img_bgr):
    if not APPLY_DENOISE or cv2 is None:
        return img_bgr

    return cv2.fastNlMeansDenoisingColored(
        img_bgr,
        None,
        DENOISE_STRENGTH,
        DENOISE_STRENGTH,
        7,
        21,
    )


def post_process(img_bgr) -> Image.Image:
    img_rgb = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2RGB)
    output_img = Image.fromarray(img_rgb)

    if APPLY_SHARPEN:
        output_img = output_img.filter(
            ImageFilter.UnsharpMask(
                radius=SHARPEN_RADIUS,
                percent=SHARPEN_PERCENT,
                threshold=SHARPEN_THRESHOLD,
            )
        )

    if CONTRAST_BOOST != 1:
        output_img = ImageEnhance.Contrast(output_img).enhance(CONTRAST_BOOST)

    if COLOR_BOOST != 1:
        output_img = ImageEnhance.Color(output_img).enhance(COLOR_BOOST)

    return output_img


def enhance_non_face(img_bgr, background_upsampler, upscale: int):
    print(f"Mode: RealESRGAN only / {upscale}x")
    output, _ = background_upsampler.enhance(img_bgr, outscale=upscale)
    return output


def enhance_face(img_bgr, enhancer, background_upsampler, upscale: int):
    print(f"Mode: GFPGAN + RealESRGAN / {upscale}x")

    if enhancer is None:
        print("GFPGAN is not loaded. Using RealESRGAN only.")
        return enhance_non_face(img_bgr, background_upsampler, upscale)

    _, _, restored_img = enhancer.enhance(
        img_bgr,
        has_aligned=False,
        only_center_face=False,
        paste_back=True,
        weight=FACE_WEIGHT,
    )

    if restored_img is None:
        print("GFPGAN failed. Using RealESRGAN fallback.")
        restored_img = enhance_non_face(img_bgr, background_upsampler, upscale)

    # GFPGAN is configured as 4x. If user requested 2x, downscale final output.
    if upscale != 4:
        target_w = img_bgr.shape[1] * upscale
        target_h = img_bgr.shape[0] * upscale
        restored_img = cv2.resize(restored_img, (target_w, target_h), interpolation=cv2.INTER_LANCZOS4)

    return restored_img


def ai_upscale_pil(image: Image.Image, upscale: int, image_type: str = "auto") -> Image.Image:
    """AI upscale a PIL image and preserve alpha transparency when present."""
    if upscale == 1:
        return image.convert("RGBA")

    if upscale not in SUPPORTED_UPSCALE:
        raise ValueError("upscale must be 1, 2, or 4")

    ensure_ai_dependencies()

    background_upsampler = load_realesrgan()
    enhancer = load_gfpgan(background_upsampler) if image_type in {"auto", "face"} else None

    rgba_image = image.convert("RGBA")
    alpha = rgba_image.getchannel("A")
    has_transparency = alpha.getextrema()[0] < 255

    rgb = rgba_image.convert("RGB")
    img_rgb = np.array(rgb)
    img_bgr = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2BGR)

    print(f"Original size: {img_bgr.shape[1]}x{img_bgr.shape[0]}")

    img_bgr = apply_denoise(img_bgr)

    if image_type == "face":
        enhanced_bgr = enhance_face(img_bgr, enhancer, background_upsampler, upscale)
    elif image_type == "non_face":
        enhanced_bgr = enhance_non_face(img_bgr, background_upsampler, upscale)
    elif image_type == "auto":
        if image_has_face(img_bgr):
            enhanced_bgr = enhance_face(img_bgr, enhancer, background_upsampler, upscale)
        else:
            enhanced_bgr = enhance_non_face(img_bgr, background_upsampler, upscale)
    else:
        raise ValueError("image_type must be 'auto', 'face', or 'non_face'")

    final_img = post_process(enhanced_bgr).convert("RGBA")

    if has_transparency:
        upscaled_alpha = alpha.resize(final_img.size, Image.LANCZOS)
        final_img.putalpha(upscaled_alpha)

    if torch and torch.cuda.is_available():
        torch.cuda.empty_cache()

    return final_img


# =====================================================
# CONTACT HELPERS
# =====================================================

def is_valid_email(email: str) -> bool:
    return bool(re.match(r"^[^\s@]+@[^\s@]+\.[^\s@]+$", email or ""))


def clean_contact_value(value: str, max_length: int) -> str:
    value = (value or "").strip()
    return value[:max_length]


def send_contact_email(contact: ContactRequest):
    if not SMTP_APP_PASSWORD:
        raise RuntimeError(
            "SMTP_APP_PASSWORD is not configured. "
            "Create a Gmail App Password and add it to the server environment."
        )

    name = clean_contact_value(contact.name, 120)
    email = clean_contact_value(contact.email, 180)
    subject = clean_contact_value(contact.subject, 180)
    message = clean_contact_value(contact.message, 5000)

    msg = EmailMessage()
    msg["From"] = SMTP_EMAIL
    msg["To"] = CONTACT_RECEIVER
    msg["Reply-To"] = email
    msg["Subject"] = f"[BG Remover Kit Contact] {subject}"

    msg.set_content(
        f"New contact message from BG Remover Kit\n\n"
        f"Name: {name}\n"
        f"Email: {email}\n"
        f"Subject: {subject}\n\n"
        f"Message:\n{message}\n"
    )

    context = ssl.create_default_context()

    with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=30) as server:
        server.starttls(context=context)
        server.login(SMTP_EMAIL, SMTP_APP_PASSWORD)
        server.send_message(msg)

# =====================================================
# ROUTES
# =====================================================

@app.get("/")
def root():
    device = "unavailable"
    if torch is not None:
        device = "cuda" if torch.cuda.is_available() else "cpu"

    return {
        "message": "BG Remover + AI Upscaler API Running",
        "device": device,
        "ai_import_error": str(AI_IMPORT_ERROR) if AI_IMPORT_ERROR else None,
    }


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/contact")
async def contact(payload: ContactRequest):
    try:
        name = clean_contact_value(payload.name, 120)
        email = clean_contact_value(payload.email, 180)
        subject = clean_contact_value(payload.subject, 180)
        message = clean_contact_value(payload.message, 5000)

        if not name or not email or not subject or not message:
            return JSONResponse(
                content={"error": "Please fill in all contact form fields."},
                status_code=400,
            )

        if not is_valid_email(email):
            return JSONResponse(
                content={"error": "Please enter a valid email address."},
                status_code=400,
            )

        if len(message) < 5:
            return JSONResponse(
                content={"error": "Please enter a longer message."},
                status_code=400,
            )

        contact_data = ContactRequest(
            name=name,
            email=email,
            subject=subject,
            message=message,
        )

        send_contact_email(contact_data)

        return {
            "status": "success",
            "message": "Your message has been sent successfully.",
        }

    except Exception as error:
        print("CONTACT EMAIL ERROR:", str(error))
        return JSONResponse(
            content={
                "error": (
                    "Could not send your message right now. "
                    "Please email bgremoverkit@gmail.com directly."
                )
            },
            status_code=500,
        )



@app.post("/process-image")
async def process_image(
    file: UploadFile = File(...),
    remove_bg: bool = Form(False),
    upscale: int = Form(1),
    image_type: str = Form("auto"),
):
    try:
        if upscale not in SUPPORTED_UPSCALE:
            return JSONResponse(
                content={"error": "upscale must be 1, 2, or 4"},
                status_code=400,
            )

        # Read upload before entering the heavy AI queue.
        image_bytes = await file.read()

        print()
        print("========================================")
        print("Queue status: waiting for AI processing lock...")
        print(f"Processing image: {file.filename}")
        print(f"Remove BG: {remove_bg}, Upscale: {upscale}x, Type: {image_type}")

        # Only one heavy AI job runs at a time.
        # Other requests wait here instead of overloading the 2-core CPU VPS.
        async with _process_lock:
            print("Queue status: processing started")

            if remove_bg:
                print("Removing background...")
                image_bytes = remove(image_bytes, session=session)

            image = Image.open(BytesIO(image_bytes)).convert("RGBA")

            if upscale > 1:
                image = ai_upscale_pil(image, upscale, image_type=image_type)
            else:
                image = image.convert("RGBA")

            output_buffer = BytesIO()
            image.save(output_buffer, format="PNG", optimize=True)
            output_buffer.seek(0)

            print(f"Processing complete! Output size: {image.width}x{image.height}")

            return Response(
                content=output_buffer.getvalue(),
                media_type="image/png",
            )

    except Exception as error:
        print("ERROR:", str(error))
        return JSONResponse(
            content={"error": str(error)},
            status_code=500,
        )

# =====================================================
# LOCAL RUN
# =====================================================

if __name__ == "__main__":
    import uvicorn

    print("Starting server on http://localhost:8000")
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
