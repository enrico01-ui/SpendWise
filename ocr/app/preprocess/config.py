from pydantic import BaseModel, ConfigDict, Field, field_validator


class StepConfig(BaseModel):
    model_config = ConfigDict(extra="forbid")

    enabled: bool = False


class ResizeConfig(StepConfig):
    width: int = Field(default=1600, gt=0)
    height: int = Field(default=1600, gt=0)


class GrayscaleConfig(StepConfig):
    pass


class DenoiseConfig(StepConfig):
    strength: float = Field(default=10.0, ge=0)


class PerspectiveCropConfig(StepConfig):
    margin: float = Field(default=0.05, ge=0, lt=0.5)


class DeskewConfig(StepConfig):
    max_angle: float = Field(default=15.0, ge=0, le=45)


class AdaptiveThresholdConfig(StepConfig):
    block_size: int = Field(default=31, ge=3)
    c: int = 10

    @field_validator("block_size")
    @classmethod
    def block_size_must_be_odd(cls, value: int) -> int:
        if value % 2 == 0:
            raise ValueError("block_size must be odd")
        return value


class PreprocessConfig(BaseModel):
    model_config = ConfigDict(extra="forbid")

    resize: ResizeConfig = Field(default_factory=ResizeConfig)
    grayscale: GrayscaleConfig = Field(default_factory=GrayscaleConfig)
    denoise: DenoiseConfig = Field(default_factory=DenoiseConfig)
    perspective_crop: PerspectiveCropConfig = Field(
        default_factory=PerspectiveCropConfig
    )
    deskew: DeskewConfig = Field(default_factory=DeskewConfig)
    adaptive_threshold: AdaptiveThresholdConfig = Field(
        default_factory=AdaptiveThresholdConfig
    )
