FROM python:3.12-slim
RUN apt-get update && apt-get install -y --no-install-recommends tesseract-ocr && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY static static
COPY app.py por.traineddata ./
ENV HOST=0.0.0.0 DATA=/dados
VOLUME /dados
EXPOSE 3000
CMD ["python","app.py"]
