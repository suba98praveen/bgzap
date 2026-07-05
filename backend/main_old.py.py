from fastapi import FastAPI, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from rembg import remove, new_session
from PIL import Image
from io import BytesIO

# =====================================================
# APP
# =====================================================

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# =====================================================
# REMBG MODEL
# =====================================================

print("Loading background removal model...")
session = new_session("isnet-general-use")
print("Model loaded successfully!")

# =====================================================
# UPSCALE FUNCTION
# =====================================================

def upscale_4x(image):
    """4x upscale using PIL"""
    # First 2x
    width = image.width * 2
    height = image.height * 2
    temp = image.resize((width, height), Image.LANCZOS)
    
    # Second 2x (total 4x)
    width = temp.width * 2
    height = temp.height * 2
    result = temp.resize((width, height), Image.LANCZOS)
    
    return result

# =====================================================
# ROOT
# =====================================================

@app.get("/")
def root():
    return {"message": "BG Remover + Upscaler API Running"}

# =====================================================
# PROCESS IMAGE
# =====================================================

@app.post("/process-image")
async def process_image(
    file: UploadFile = File(...),
    remove_bg: bool = Form(False),
    upscale: int = Form(1)
):
    try:
        print(f"Processing image: {file.filename}")
        print(f"Remove BG: {remove_bg}, Upscale: {upscale}x")
        
        # Read image
        image_bytes = await file.read()

        # Remove background if requested
        if remove_bg:
            print("Removing background...")
            image_bytes = remove(image_bytes, session=session)

        # Convert to PIL Image
        image = Image.open(BytesIO(image_bytes)).convert("RGBA")

        # Upscale if requested
        if upscale == 2:
            print("Upscaling 2x...")
            width = image.width * 2
            height = image.height * 2
            image = image.resize((width, height), Image.LANCZOS)

        elif upscale == 4:
            print("Upscaling 4x...")
            image = upscale_4x(image)

        # Save to bytes
        output_buffer = BytesIO()
        image.save(output_buffer, format="PNG")
        output_buffer.seek(0)

        print("Processing complete!")
        return Response(
            content=output_buffer.getvalue(),
            media_type="image/png"
        )

    except Exception as e:
        print("ERROR:", str(e))
        return Response(content=str(e), status_code=500)

# =====================================================
# LOCAL RUN
# =====================================================

if __name__ == "__main__":
    import uvicorn
    print("Starting server on http://localhost:8000")
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)