import os

import cv2
import numpy as np
from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, Response
from pydantic import ValidationError

from app.engines import (
    OcrEngineUnavailableError,
    available_engines,
    engine_unavailable_message,
    supported_engines,
)
from app.images import UPLOADS_DIR, decode_image, save_processed_image
from app.models import (
    CategoryPredictionRequest,
    CategoryPredictionResponse,
    HealthResponse,
    OcrExtractResponse,
    OcrField,
    OcrFields,
    PHashResponse,
)
from app.category_model import predict_category
from app.pipeline import run_pipeline
from app.preprocess import PreprocessConfig, apply_pipeline

app = FastAPI(title="SpendWise OCR")


@app.exception_handler(HTTPException)
async def http_exception_handler(
    _request: Request,
    exc: HTTPException,
) -> JSONResponse:
    code = "VALIDATION_ERROR" if exc.status_code == 422 else "HTTP_ERROR"
    details = exc.detail if isinstance(exc.detail, dict) else None
    message = exc.detail if isinstance(exc.detail, str) else str(exc.detail)
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "error": {
                "code": code,
                "message": message,
                "details": details,
            }
        },
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(
    _request: Request,
    exc: RequestValidationError,
) -> JSONResponse:
    return JSONResponse(
        status_code=422,
        content={
            "error": {
                "code": "VALIDATION_ERROR",
                "message": "Request validation failed",
                "details": exc.errors(),
            }
        },
    )


@app.post("/ocr/extract", response_model=OcrExtractResponse)
async def extract(
    image: UploadFile = File(...),
    engine: str = Form(...),
    preprocess: str = Form(...),
    save_processed: bool = Form(False),
    image_path: str | None = Form(None),
) -> OcrExtractResponse:
    if engine not in supported_engines():
        raise HTTPException(
            status_code=422,
            detail=f"Unknown OCR engine: {engine}",
        )
    if engine not in available_engines():
        raise HTTPException(
            status_code=503,
            detail=engine_unavailable_message(engine),
        )

    try:
        preprocess_config = PreprocessConfig.model_validate_json(preprocess)
    except ValidationError as error:
        raise HTTPException(
            status_code=422,
            detail={
                "message": "Preprocessing configuration is invalid",
                "errors": error.errors(include_context=False, include_input=False),
            },
        ) from error

    contents = await image.read()
    decoded = decode_image(contents)
    try:
        result = run_pipeline(decoded, engine, preprocess_config)
    except OcrEngineUnavailableError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error
    if save_processed:
        if result.processed_image is None:
            raise RuntimeError("OCR pipeline did not return a processed image")
        save_processed_image(
            result.processed_image,
            image.filename or "image",
            image_path,
            UPLOADS_DIR,
        )

    return OcrExtractResponse(
        engine=result.engine,
        durationMs=result.duration_ms,
        confidence=result.confidence,
        rawText=result.raw_text,
        fields=OcrFields(
            merchant=OcrField(
                value=result.merchant,
                confidence=result.merchant_confidence,
            ),
            date=OcrField(value=result.date, confidence=result.date_confidence),
            total=OcrField(
                value=result.total,
                confidence=result.total_confidence,
            ),
            items=[
                {
                    "name": item.name,
                    "qty": item.qty,
                    "lineTotal": item.line_total,
                    "confidence": confidence,
                    "confidenceCalibrated": False,
                }
                for item, confidence in zip(
                    result.items,
                    result.item_confidences,
                    strict=True,
                )
            ],
        ),
        warnings=[],
    )


@app.post("/ocr/preprocess")
async def preprocess(
    image: UploadFile = File(...),
    preprocess: str = Form(...),
) -> Response:
    try:
        preprocess_config = PreprocessConfig.model_validate_json(preprocess)
    except ValidationError as error:
        raise HTTPException(
            status_code=422,
            detail={
                "message": "Preprocessing configuration is invalid",
                "errors": error.errors(include_context=False, include_input=False),
            },
        ) from error

    decoded = decode_image(await image.read())
    processed, _debug = apply_pipeline(decoded, preprocess_config)
    success, encoded = cv2.imencode(".png", processed)
    if not success:
        raise HTTPException(
            status_code=500,
            detail="Unable to encode preprocessed image",
        )
    return Response(content=encoded.tobytes(), media_type="image/png")


@app.post("/image/phash", response_model=PHashResponse)
async def perceptual_hash(image: UploadFile = File(...)) -> PHashResponse:
    decoded = decode_image(await image.read())
    gray = cv2.cvtColor(decoded, cv2.COLOR_BGR2GRAY)
    resized = cv2.resize(gray, (32, 32), interpolation=cv2.INTER_AREA)
    dct = cv2.dct(resized.astype(np.float32))
    low_frequency = dct[:8, :8]
    bits = low_frequency.flatten()
    median = float(np.median(bits))
    hash_value = sum(
        1 << index
        for index, value in enumerate(bits)
        if value > median
    )
    return PHashResponse(phash=f"{hash_value:016x}")


@app.post(
    "/category/predict",
    response_model=CategoryPredictionResponse,
)
def category_predict(
    request: CategoryPredictionRequest,
) -> CategoryPredictionResponse:
    return predict_category(request.text)


@app.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    return HealthResponse(status="ok", engines=available_engines())


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=int(os.getenv("OCR_PORT", "8000")))

