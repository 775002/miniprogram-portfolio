FROM python:3.11-slim

WORKDIR /app

# 扫描件 OCR：tesseract + 中文语言包；PDF 转图：poppler
RUN apt-get update && apt-get install -y --no-install-recommends \
        tesseract-ocr tesseract-ocr-chi-sim poppler-utils \
    && rm -rf /var/lib/apt/lists/*

COPY . /app

# 演示账号；部署时请用 -e ACCUCHAIN_USER=... -e ACCUCHAIN_PASSWORD=... 覆盖
ENV ACCUCHAIN_USER=demo \
    ACCUCHAIN_PASSWORD=change-me \
    PYTHONUNBUFFERED=1

EXPOSE 8765

CMD ["python3", "-u", "server.py", "--host", "0.0.0.0", "--port", "8765"]
