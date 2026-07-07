#!/bin/bash

# Cleanup function to kill background processes on script exit
cleanup() {
    echo -e "\nStopping backend and frontend servers..."
    kill $(jobs -p) 2>/dev/null
    wait $(jobs -p) 2>/dev/null
    echo "Stopping PostgreSQL container..."
    (cd backend && docker compose down)
    echo "Servers stopped."
    exit 0
}

# Catch interrupt signals (e.g. Ctrl+C)
trap cleanup SIGINT SIGTERM

# Setup backend environment
if [ ! -f "backend/.env" ]; then
    echo "Creating backend/.env from example..."
    cp backend/.env.example backend/.env
    JWT_KEY=$(openssl rand -hex 32)
    sed -i.bak "s/your-jwt-secret-key/$JWT_KEY/" backend/.env
    # We will generate the fernet key after venv is created
    echo "⚠️  Please update Google and Supabase credentials in backend/.env if needed."
fi

# Setup frontend environment
if [ ! -f "frontend/.env" ]; then
    echo "Creating frontend/.env..."
    echo "VITE_BACKEND_URL=http://localhost:8000" > frontend/.env
    echo "VITE_API_URL=http://localhost:8000/api/" >> frontend/.env
    echo "⚠️  Please add VITE_GOOGLE_CLIENT_ID to frontend/.env"
fi

echo "Starting PostgreSQL container..."
(
    cd backend
    docker compose up -d
)

echo "Waiting for PostgreSQL to become healthy..."
while [ "$(docker inspect -f '{{.State.Health.Status}}' migrator_db 2>/dev/null)" != "healthy" ]; do
    sleep 1
    echo -n "."
done
echo -e "\n✅ PostgreSQL is healthy!"

echo "Initializing database schema if needed..."
TABLE_EXISTS=$(docker exec migrator_db psql -U postgres -d migrator -tAc "SELECT 1 FROM information_schema.tables WHERE table_name='users';" 2>/dev/null)
if [ "$TABLE_EXISTS" != "1" ]; then
    echo "Applying schema.sql..."
    cat backend/schema.sql | docker exec -i migrator_db psql -U postgres -d migrator
    echo "✅ Schema applied successfully."
else
    echo "✅ Schema already initialized."
fi

# Start the backend server in the background
echo "Starting backend server..."
(
    cd backend
    # Create virtual environment if it doesn't exist
    if [ ! -d "venv" ]; then
        echo "venv not found. Creating virtual environment..."
        python3 -m venv venv
        source venv/bin/activate
        echo "Installing requirements..."
        pip install -r requirements.txt
    else
        source venv/bin/activate
    fi

    # Generate token encryption key if it's still the default
    if grep -q "your-fernet-encryption-key" .env; then
        echo "Generating Fernet token encryption key..."
        TOKEN_KEY=$(python3 -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())")
        sed -i.bak "s/your-fernet-encryption-key/$TOKEN_KEY/" .env
        rm -f .env.bak
    fi

    uvicorn main:app --reload --port 8000
) &

# Start the frontend server in the background
echo "Starting frontend server..."
(
    cd frontend
    npm run dev
) &

echo "Checking backend health status..."
# Wait up to 30 seconds for the backend to become healthy
RETRIES=30
while [ $RETRIES -gt 0 ]; do
    if curl -s -f http://localhost:8000/health > /dev/null; then
        echo -e "\n✅ Backend is healthy and responding!"
        break
    fi
    sleep 1
    RETRIES=$((RETRIES - 1))
    echo -n "."
done

if [ $RETRIES -eq 0 ]; then
    echo -e "\n❌ Backend failed to start or did not become healthy in time."
    cleanup
fi

echo -e "\n🚀 Both servers are running! Press Ctrl+C to stop."

# Wait indefinitely until interrupted
wait
