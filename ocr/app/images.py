from pathlib import Path

import cv2
import numpy as np
from fastapi import HTTPException

UPLOADS_DIR = Path("/app/uploads")


def decode_image(contents: bytes) -> np.ndarray:
    image = cv2.imdecode(
        np.frombuffer(contents, dtype=np.uint8),
        cv2.IMREAD_UNCHANGED,
    )
    if image is None:
        raise HTTPException(status_code=422, detail="Invalid image")
    if len(image.shape) == 2:
        return cv2.cvtColor(image, cv2.COLOR_GRAY2BGR)
    if image.shape[2] == 4:
        return cv2.cvtColor(image, cv2.COLOR_BGRA2BGR)
    return image


def save_processed_image(
    image: np.ndarray,
    filename: str,
    image_path: str | None = None,
    uploads_dir: Path = UPLOADS_DIR,
) -> Path:
    root = uploads_dir.resolve()
    if image_path is not None and "\\" in image_path:
        raise ValueError("Image path must use forward slashes")
    relative_path = Path(image_path) if image_path else Path(filename)
    if relative_path.is_absolute():
        raise ValueError("Image path must be relative to the uploads volume")
    if image_path:
        if not relative_path.parts or relative_path.parts[0] != "uploads":
            raise ValueError("Image path must be inside the uploads directory")
        relative_path = relative_path.relative_to("uploads")
        if relative_path.name != filename:
            raise ValueError("Image path filename must match the uploaded image")
    elif relative_path.name != filename or len(relative_path.parts) != 1:
        raise ValueError("Uploaded filename must not contain a directory")

    original_path = (root / relative_path).resolve()
    processed_path = original_path.with_name(
        f"{original_path.name}.processed.png"
    )
    if (
        root not in original_path.parents
        or root not in processed_path.resolve().parents
    ):
        raise ValueError("Image path must remain inside the uploads directory")
    if image_path and not original_path.is_file():
        raise FileNotFoundError(f"Original image does not exist: {image_path}")

    success, encoded = cv2.imencode(".png", image)
    if not success:
        raise ValueError("Unable to encode processed image as PNG")
    processed_path.write_bytes(encoded.tobytes())
    return processed_path
