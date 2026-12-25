# ANFAC Vehicle Registration & Tracking System

Full-stack bilingual (English/Somali) application using React + Vite, Node.js/Express, and SQLite.

## Requirements
- Node.js 20+ and npm

## Run locally
1. Extract this ZIP.
2. Open a terminal in the extracted `ANFAC-fullstack` folder.
3. Run:
   ```bash
   npm install
   npm run install:all
   npm run dev
   ```
4. Open the frontend shown by Vite (normally http://localhost:5173).
   API server runs on http://localhost:4000.

SQLite database is created automatically at `server/data/anfac.sqlite`.

## Production
```bash
npm run build
npm start
```
The Express API runs on port 4000. Configure a production web server to serve `client/dist` and proxy `/api` to Express.

## Notes
- National ID and plate number are required and unique.
- Tracking codes are generated server-side in the format `ANF-BAJ-000001`, etc. Code sequence is persisted in SQLite.
- This is a local deployment starter; to make it accessible to multiple offices, deploy it on a server with backups, access control, HTTPS, and database protection.
- GPS captures a location point when user presses the capture button; it is not live tracking.
- Add authentication/authorization before public or multi-user deployment. National ID data is sensitive and should be handled with appropriate access controls.


## Login and logout

The app now requires an administrator session to use vehicle-management endpoints. On first server startup, it creates an initial administrator if the `users` table is empty. Default local credentials are:

- Username: `admin`
- Password: `Anfac@123`

**Change these before deployment.** Set `ADMIN_USERNAME`, `ADMIN_PASSWORD`, and a long random `SESSION_SECRET` in the server environment before the first startup. Example for Ubuntu (run in the server shell before starting the API):

```bash
export ADMIN_USERNAME='your-admin-name'
export ADMIN_PASSWORD='a-strong-unique-password'
export SESSION_SECRET='replace-with-a-long-random-secret'
export NODE_ENV=production
```

The initial account is created once; changing the environment variables afterward does not change an existing account password. Sessions use an HTTP-only, SameSite=Strict cookie and expire after 8 hours. For production, serve the application over HTTPS. Express's default in-memory session store is suitable for a small local setup but should be replaced with a persistent session store for robust production use.
