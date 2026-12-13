FROM python:3.12-slim

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

COPY pyproject.toml ./
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir .

COPY . .

ENTRYPOINT ["python", "main.py"]
CMD ["--mode", "mixed", "--count", "50", "--concurrency", "10"]
