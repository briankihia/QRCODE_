# Base Image
FROM python:3.11-slim

# Set environment variables
ENV PYTHONDONTWRITEBYTECODE 1
ENV PYTHONUNBUFFERED 1

# Install runtime dependencies for dlib and Postgres
RUN apt-get update && apt-get install -y --no-install-recommends \
    libopenblas-dev \
    liblapack-dev \
    libx11-6 \
    libpq-dev \
    && rm -rf /var/lib/apt/lists/*

# Set working directory
WORKDIR /app

# STEP 1: Install the pre-built dlib binary first
RUN pip install --no-cache-dir dlib-bin==19.24.2

# STEP 2: Install face-recognition without dependencies to prevent it from building dlib
RUN pip install --no-cache-dir face-recognition --no-dependencies

# STEP 3: Install the rest of the project
COPY attendance_system/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy the project files
COPY . .

# Copy and prepare the entrypoint script
# Note: entrypoint.sh is in the root of the project
RUN chmod +x /app/entrypoint.sh

# Set the entrypoint script
ENTRYPOINT ["/app/entrypoint.sh"]
