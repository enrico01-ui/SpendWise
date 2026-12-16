FROM python:3.11-slim

ARG INSTALL_PADDLE=false

RUN apt-get update \
    && apt-get install -y --no-install-recommends tesseract-ocr tesseract-ocr-ind \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY requirements-paddle.txt .
RUN if [ "$INSTALL_PADDLE" = "true" ]; then \
    pip install --no-cache-dir -r requirements-paddle.txt; \
    fi
RUN if [ "$INSTALL_PADDLE" = "true" ]; then \
    apt-get update \
    && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 libgomp1 \
    && rm -rf /var/lib/apt/lists/*; \
    fi
COPY app ./app
COPY eval ./eval
COPY configs ./configs
COPY ml ./ml

EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]

