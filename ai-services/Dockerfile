# Multi-stage build for BondFlow Pro AI Services
FROM python:3.9-slim AS builder

# Set working directory
WORKDIR /app

# Install system dependencies
RUN apt-get update && apt-get install -y \
    gcc \
    g++ \
    && rm -rf /var/lib/apt/lists/*

# Copy requirements
COPY requirements.txt .

# Install Python dependencies
RUN pip install --no-cache-dir --user -r requirements.txt

# Production stage
FROM python:3.9-slim AS production

# Install dumb-init for proper signal handling
RUN apt-get update && apt-get install -y dumb-init && rm -rf /var/lib/apt/lists/*

# Create app user
RUN groupadd -r bondflow && useradd -r -g bondflow bondflow

# Set working directory
WORKDIR /app

# Copy Python packages from builder
COPY --from=builder /root/.local /home/bondflow/.local

# Copy application code
COPY --chown=bondflow:bondflow . .

# Create models directory
RUN mkdir -p models && chown bondflow:bondflow models

# Set user
USER bondflow

# Add local Python packages to PATH
ENV PATH=/home/bondflow/.local/bin:$PATH

# Expose port
EXPOSE 8000

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD python -c "import requests; requests.get('http://localhost:8000/health')"

# Start the application
ENTRYPOINT ["dumb-init", "--"]
CMD ["python", "main.py"]