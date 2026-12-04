"""Behavior tests for the six preprocessing steps.

Images are synthetic (OpenCV putText), so no real receipt photo is needed in
the repository.
"""
import cv2
import numpy as np
import pytest

from app.preprocess import PreprocessConfig, adaptive_threshold, apply_pipeline
from app.preprocess import denoise, deskew, grayscale, perspective_crop, resize
from app.preprocess.config import (
    AdaptiveThresholdConfig,
    DenoiseConfig,
    DeskewConfig,
    GrayscaleConfig,
    PerspectiveCropConfig,
    ResizeConfig,
)
from app.preprocess.deskew import _rotate, estimate_skew

STEP_ORDER = (
    "resize",
    "grayscale",
    "denoise",
    "perspective_crop",
    "deskew",
    "adaptive_threshold",
)
LINES = [
    "TOKO MAJU JAYA", "Jl. Malioboro No. 12", "08/11/2026  14:32",
    "-----------------------", "Indomie Goreng  3 x 3.500  10.500",
    "Teh Botol  2 x 5.000  10.000", "Roti Tawar  1 x 15.000  15.000",
    "Susu UHT  2 x 6.000  12.000", "-----------------------",
    "SUBTOTAL  47.500", "TOTAL  Rp 47.500", "TUNAI  Rp 50.000",
    "KEMBALI  Rp 2.500", "Terima kasih",
]


def make_receipt(width: int = 620, height: int = 900) -> np.ndarray:
    image = np.full((height, width, 3), 245, np.uint8)
    y = 70
    for line in LINES:
        cv2.putText(
            image, line, (24, y), cv2.FONT_HERSHEY_SIMPLEX, 0.62,
            (25, 25, 25), 1, cv2.LINE_AA,
        )
        y += 52
    return image


def make_photo(rot: float = 6.0, seed: int = 0, noise: float = 10) -> np.ndarray:
    """Receipt on a dark table: rotated, slight perspective, shadow, noise."""
    rng = np.random.default_rng(seed)
    receipt = make_receipt()
    canvas_h, canvas_w = 1500, 1100
    table = np.full((canvas_h, canvas_w, 3), (40, 70, 95), np.uint8)
    rh, rw = receipt.shape[:2]
    src = np.float32([[0, 0], [rw, 0], [rw, rh], [0, rh]])
    base = np.float32(
        [[-rw / 2, -rh / 2], [rw / 2, -rh / 2], [rw / 2, rh / 2], [-rw / 2, rh / 2]]
    ) * 1.15
    theta = np.deg2rad(rot)
    rotation = np.array(
        [[np.cos(theta), -np.sin(theta)], [np.sin(theta), np.cos(theta)]],
        np.float32,
    )
    dst = base @ rotation.T + np.float32([canvas_w / 2, canvas_h / 2])
    dst += np.float32([[0, 0], [-25, 18], [14, -10], [0, 0]])
    matrix = cv2.getPerspectiveTransform(src, dst)
    warped = cv2.warpPerspective(receipt, matrix, (canvas_w, canvas_h))
    mask = cv2.warpPerspective(
        np.full((rh, rw), 255, np.uint8), matrix, (canvas_w, canvas_h)
    )
    out = np.where(mask[..., None] > 0, warped, table)
    shadow = np.linspace(1.0, 0.55, canvas_w)[None, :, None]
    out = (out * shadow).clip(0, 255).astype(np.uint8)
    noisy = out.astype(np.int16) + rng.normal(0, noise, out.shape).astype(np.int16)
    return noisy.clip(0, 255).astype(np.uint8)


@pytest.fixture(scope="module")
def photo() -> np.ndarray:
    return make_photo()


def enabled(config_class, **values):
    return config_class(enabled=True, **values)


# ---------------------------------------------------------------- resize
def test_resize_fits_inside_box_and_keeps_aspect(photo: np.ndarray) -> None:
    out = resize.step(photo, enabled(ResizeConfig, width=500, height=5000))
    assert out.shape[1] == 500
    assert out.shape[0] == round(photo.shape[0] * 500 / photo.shape[1])

    boxed = resize.step(photo, enabled(ResizeConfig, width=800, height=800))
    assert boxed.shape[0] <= 800 and boxed.shape[1] <= 800
    assert max(boxed.shape[:2]) == 800
    assert abs(boxed.shape[1] / boxed.shape[0] - photo.shape[1] / photo.shape[0]) < 0.01


def test_resize_can_enlarge_and_handles_gray() -> None:
    small = np.zeros((100, 200), np.uint8)
    out = resize.step(small, enabled(ResizeConfig, width=400, height=400))
    assert out.shape == (200, 400)


def test_resize_returns_same_object_when_size_already_matches() -> None:
    image = np.zeros((100, 200, 3), np.uint8)
    assert resize.step(image, enabled(ResizeConfig, width=200, height=100)) is image


# ------------------------------------------------------------- grayscale
def test_grayscale_is_2d_and_matches_opencv(photo: np.ndarray) -> None:
    out = grayscale.step(photo, enabled(GrayscaleConfig))
    assert out.ndim == 2 and out.dtype == np.uint8
    assert np.array_equal(out, cv2.cvtColor(photo, cv2.COLOR_BGR2GRAY))


def test_grayscale_is_idempotent(photo: np.ndarray) -> None:
    once = grayscale.step(photo, enabled(GrayscaleConfig))
    assert grayscale.step(once, enabled(GrayscaleConfig)) is once


# --------------------------------------------------------------- denoise
def test_denoise_reduces_noise_on_flat_area() -> None:
    rng = np.random.default_rng(0)
    flat = np.clip(rng.normal(128, 12, (200, 200)), 0, 255).astype(np.uint8)
    out = denoise.step(flat, enabled(DenoiseConfig, strength=10))
    assert out.shape == flat.shape
    assert out.std() < flat.std() * 0.5


def test_denoise_strength_zero_is_a_no_op_and_color_is_supported(
    photo: np.ndarray,
) -> None:
    assert denoise.step(photo, enabled(DenoiseConfig, strength=0)) is photo
    out = denoise.step(photo[:300, :300], enabled(DenoiseConfig))
    assert out.shape == (300, 300, 3)


# ------------------------------------------------------- perspective crop
def test_crop_finds_receipt_and_straightens(photo: np.ndarray) -> None:
    gray = grayscale.step(photo, enabled(GrayscaleConfig))
    out = perspective_crop.step(gray, enabled(PerspectiveCropConfig, margin=0))
    assert out.shape != gray.shape
    height, width = out.shape[:2]
    assert abs(width / height - 620 / 900) < 0.06
    assert out.mean() > 120  # paper, not table


def test_crop_margin_extends_the_paper_edge_color(photo: np.ndarray) -> None:
    gray = grayscale.step(photo, enabled(GrayscaleConfig))
    tight = perspective_crop.step(gray, enabled(PerspectiveCropConfig, margin=0))
    padded = perspective_crop.step(gray, enabled(PerspectiveCropConfig, margin=0.1))
    assert padded.shape[0] > tight.shape[0] and padded.shape[1] > tight.shape[1]
    pad_y = int(round(tight.shape[0] * 0.1))
    pad_x = int(round(tight.shape[1] * 0.1))
    # The margin repeats the paper's edge, so it stays as dark as the paper
    # (a white border would be brighter than a shadowed receipt).
    assert abs(float(padded[:pad_y].mean()) - float(padded[pad_y:2 * pad_y].mean())) < 15
    assert abs(float(padded[:, -pad_x:].mean()) - float(padded[:, -2 * pad_x:-pad_x].mean())) < 15


def test_crop_gives_up_on_blank_image() -> None:
    blank = np.full((800, 600), 200, np.uint8)
    assert perspective_crop.step(blank, enabled(PerspectiveCropConfig)) is blank


def test_crop_gives_up_when_object_too_small() -> None:
    image = np.zeros((1000, 1000), np.uint8)
    cv2.rectangle(image, (400, 400), (500, 520), 255, -1)
    assert perspective_crop.step(image, enabled(PerspectiveCropConfig)) is image


def test_crop_gives_up_when_receipt_already_fills_frame() -> None:
    full = cv2.cvtColor(make_receipt(), cv2.COLOR_BGR2GRAY)
    assert perspective_crop.step(full, enabled(PerspectiveCropConfig)) is full


# ---------------------------------------------------------------- deskew
@pytest.mark.parametrize("angle", [-12, -5, -1.5, 2, 6, 13])
def test_deskew_recovers_known_angle(angle: float) -> None:
    base = cv2.cvtColor(make_receipt(), cv2.COLOR_BGR2GRAY)
    skewed = _rotate(base, angle, True, 255, cv2.INTER_CUBIC)
    assert abs(estimate_skew(skewed, 15)[0] + angle) < 0.5
    fixed = deskew.step(skewed, enabled(DeskewConfig, max_angle=15))
    assert abs(estimate_skew(fixed, 15)[0]) < 0.5


def test_deskew_never_rotates_beyond_max_angle() -> None:
    base = cv2.cvtColor(make_receipt(), cv2.COLOR_BGR2GRAY)
    skewed = _rotate(base, 12, True, 255, cv2.INTER_CUBIC)
    assert abs(estimate_skew(skewed, 5)[0]) <= 5.0 + 1e-6
    assert deskew.step(skewed, enabled(DeskewConfig, max_angle=0)) is skewed


def test_deskew_leaves_straight_receipt_untouched() -> None:
    base = cv2.cvtColor(make_receipt(), cv2.COLOR_BGR2GRAY)
    assert deskew.step(base, enabled(DeskewConfig)) is base


def test_deskew_gives_up_without_text_lines() -> None:
    noise = np.random.default_rng(1).integers(0, 255, (800, 600), dtype=np.uint8)
    blank = np.full((800, 600), 200, np.uint8)
    assert deskew.step(noise, enabled(DeskewConfig)) is noise
    assert deskew.step(blank, enabled(DeskewConfig)) is blank


def test_deskew_keeps_channels_for_color_input() -> None:
    skewed = _rotate(make_receipt(), 5, True, (255, 255, 255), cv2.INTER_CUBIC)
    out = deskew.step(skewed, enabled(DeskewConfig))
    assert out.ndim == 3 and out.shape[2] == 3


# ---------------------------------------------------- adaptive threshold
def test_threshold_output_is_binary_2d(photo: np.ndarray) -> None:
    out = adaptive_threshold.step(photo, enabled(AdaptiveThresholdConfig))
    assert out.ndim == 2 and out.dtype == np.uint8
    assert set(np.unique(out)) <= {0, 255}


def test_threshold_survives_shadow_where_global_threshold_fails() -> None:
    """In a shadow a global threshold blackens everything; adaptive keeps text."""
    gray = cv2.cvtColor(make_receipt(), cv2.COLOR_BGR2GRAY).astype(np.float32)
    width = gray.shape[1]
    shadow = np.ones((1, width), np.float32)
    shadow[:, width // 2:] = 0.4
    dark = (gray * shadow).astype(np.uint8)  # paper ~98, text ~10
    region = slice(width * 3 // 4, width)
    adaptive = adaptive_threshold.step(dark, enabled(AdaptiveThresholdConfig))
    _, global_bin = cv2.threshold(dark, 128, 255, cv2.THRESH_BINARY)
    assert (global_bin[:, region] == 0).mean() > 0.99
    assert (adaptive[:, region] == 0).mean() < 0.15


def test_threshold_c_controls_how_much_faint_text_survives() -> None:
    faint = np.clip(
        cv2.cvtColor(make_receipt(), cv2.COLOR_BGR2GRAY).astype(float) * 0.15 + 217,
        0, 255,
    ).astype(np.uint8)  # low contrast, like a faded thermal receipt
    low_c = adaptive_threshold.step(faint, enabled(AdaptiveThresholdConfig, c=2))
    high_c = adaptive_threshold.step(faint, enabled(AdaptiveThresholdConfig, c=25))
    assert (low_c == 0).sum() > (high_c == 0).sum()


# ----------------------------------------------------------- full pipeline
def test_all_steps_are_pure_and_pipeline_runs_in_order(photo: np.ndarray) -> None:
    snapshot = photo.copy()
    config = PreprocessConfig.model_validate(
        {name: {"enabled": True} for name in STEP_ORDER}
    )

    processed, debug = apply_pipeline(photo, config)

    assert np.array_equal(photo, snapshot)  # input untouched
    assert [entry["step"] for entry in debug] == list(STEP_ORDER)
    assert processed.ndim == 2 and set(np.unique(processed)) <= {0, 255}
