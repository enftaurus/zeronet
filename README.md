# DriveShift — Cloud Asset Migrator

DriveShift is a secure web application that allows users to connect multiple Google Drive accounts and seamlessly migrate files from a source Google Drive to a destination Google Drive. It features a modern, responsive user interface with real-time transfer tracking and support for large file migrations.

---

## Features & Functionality

* **Multi-Account OAuth Connection**: Authenticate and link multiple Google accounts (Personal, Work, Archive) within a single session.
* **Asset Discovery**: Scan and display your Google Drive storage metrics and folder structures.
* **Pipeline Migration**: Setup source and destination nodes to migrate files directly, retaining folder structures.
* **Live Pipeline Visualization**: Track transfer progress, completion percentages, speeds, and status in real-time.
* **Error Handling & Retries**: Automatic retries for individual files with full transaction logs for any failures.
* **Secure Token Management**: OAuth tokens are encrypted at rest using Fernet encryption key rotation and are never exposed in plaintext.

---

## Prerequisites

Before starting, ensure you have the following installed on your host machine:

1. **Docker (Mandatory)**: Docker and Docker Compose are **strictly required** on all operating systems (Windows, macOS, or Linux) to run the local PostgreSQL database container.
   * [Install Docker Desktop](https://www.docker.com/products/docker-desktop/) (Windows/macOS)
   * [Install Docker Engine](https://docs.docker.com/engine/install/) (Linux)
2. **Python 3.10+**: To run the backend FastAPI server.
3. **Node.js 18+ (with npm)**: To build and run the frontend React/Vite application.

---

## Step 1: Google Cloud Console Configuration

To connect Google Drive accounts, you must create a project in the Google Cloud Console and generate credentials.

1. **Create a Project**:
   * Open the [Google Cloud Console](https://console.cloud.google.com/).
   * Click the project dropdown at the top and select **New Project**. Give it a name (e.g., `DriveShift`) and click **Create**.

2. **Enable Google Drive API**:
   * Go to the [API Library](https://console.cloud.google.com/apis/library).
   * Search for **Google Drive API** and click on it.
   * Click the **Enable** button to authorize it for your project.

3. **Configure OAuth Consent Screen**:
   * Go to the [OAuth Consent Screen](https://console.cloud.google.com/apis/credentials/consent).
   * Select **External** (unless you are a Google Workspace organization user) and click **Create**.
   * Fill out the app name, support email, and developer contact information.
   * On the **Scopes** page, add the following scopes:
     * `.../auth/drive.readonly` (to read files from the source drive)
     * `.../auth/drive.file` (to write files to the destination drive)
     * `.../auth/userinfo.profile` (to display names/avatars)
     * `.../auth/userinfo.email` (to associate user records)
   * **Crucial Step (Test Users)**: Since this app is in development and not published/verified, **you must add the Google emails you want to migrate as Test Users**. On the *Test Users* tab, click **Add Users** and input the Gmail addresses you intend to log in with. Only these designated emails will be allowed to use the OAuth login flow.

4. **Create Credentials**:
   * Navigate to the [Credentials Page](https://console.cloud.google.com/apis/credentials).
   * Click **Create Credentials** -> **OAuth Client ID**.
   * Select **Web Application** as the application type.
   * Under **Authorized JavaScript Origins**, add:
     * `http://localhost:5173`
   * Under **Authorized Redirect URIs**, add:
     * `http://localhost:5173`
   * Click **Create** to receive your **Client ID** and **Client Secret**. Keep these ready.

---

## Step 2: Local Application Setup

We provide an automated developer script (`dev.sh`) that takes care of container configuration, virtual environment compilation, package installation, key generation, and schema creation.

1. **Clone and Navigate**:
   ```bash
   git clone https://github.com/enftaurus/zeronet.git
   cd zeronet
   ```

2. **Run the Development Script**:
   Start the helper script. It will run in the foreground, spin up the Docker container, and boot up both servers:
   ```bash
   chmod +x dev.sh
   ./dev.sh
   ```
   * *Note*: On the first run, the script will:
     * Copy the environment templates to build configuration files (`backend/.env` and `frontend/.env`).
     * Auto-generate safe `JWT_SECRET_KEY` and Fernet `TOKEN_ENCRYPTION_KEY` keys.
     * Deploy the Postgres database container and wait for it to be healthy.
     * Run the `schema.sql` database initialization automatically inside the container.
     * Install dependencies (`pip` for Python, `npm` for Node.js).
     * Start the Uvicorn FastAPI backend on port `8000`.
     * Start the Vite frontend server on port `5173`.

3. **Configure Environment Secrets**:
   Since the script cannot generate your Google credentials, both servers will prompt warnings until you supply them. Open the newly created configuration files and insert your Google OAuth keys:
   
   * In `backend/.env`:
     ```ini
     GOOGLE_CLIENT_ID=your-google-client-id-here.apps.googleusercontent.com
     GOOGLE_CLIENT_SECRET=your-google-client-secret-here
     ```
   * In `frontend/.env`:
     ```ini
     VITE_GOOGLE_CLIENT_ID=your-google-client-id-here.apps.googleusercontent.com
     ```

4. **Restart dev.sh**:
   Press `Ctrl+C` to cleanly stop the active containers and background processes, then run it again to pick up your environment updates:
   ```bash
   ./dev.sh
   ```

Open your browser to [http://localhost:5173](http://localhost:5173) and log in!

---

## Database Management

The Postgres database runs in a background container. If you want to connect directly using a DB GUI client (like pgAdmin or DBeaver), use these connection credentials:

* **Host**: `localhost`
* **Port**: `5432`
* **User**: `postgres`
* **Password**: `password`
* **Database**: `migrator`
