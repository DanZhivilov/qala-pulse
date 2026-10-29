FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt && apt-get update && apt-get install -y --no-install-recommends fonts-dejavu-core && rm -rf /var/lib/apt/lists/*
COPY backend ./backend
COPY dist ./dist
RUN useradd -m appuser && mkdir -p /app/data && chown -R appuser:appuser /app
USER appuser
ENV HOST=0.0.0.0 PORT=8765 DATA_DIR=/app/data
EXPOSE 8765
CMD ["python", "backend/app.py"]
