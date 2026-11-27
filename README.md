# CRUD Operations

A React + Vite client and Express + MongoDB API for creating, viewing, editing, and deleting records. CRUD requests use REST; Socket.IO broadcasts successful changes so other connected clients update in real time.

## Project structure

```text
client/   React + Vite application
server/   Express API and Mongoose model
```

## Requirements

- Node.js 18.11 or newer and npm
- MongoDB running locally, or a MongoDB connection URI

## Run locally

1. Configure the API:

   ```powershell
   cd server
   Copy-Item .env.example .env
   ```

   Set `MONGODB_URI` in `server/.env` to your local MongoDB URI or MongoDB Atlas connection string. The API listens on port `5000` by default and allows the Vite development origins on ports `5173` and `5174`.

2. In the `server` directory, install dependencies and start the API:

   ```powershell
   npm install
   npm run dev
   ```

   Use `npm start` to run without Node's watch mode.

3. In a second terminal, start the client:

   ```powershell
   cd client
   Copy-Item .env.example .env
   npm install
   npm run dev
   ```

   Open the Vite URL printed in the terminal (normally `http://localhost:5173/`). Use `localhost`, not `127.0.0.1`, if Vite is listening only on the IPv6 localhost address.

## API

All record endpoints use `/api/records` and JSON:

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/records` | List records |
| `POST` | `/api/records` | Create `{ "name": "...", "age": 25, "phone": "..." }` |
| `PUT` | `/api/records/:id` | Replace a record |
| `PATCH` | `/api/records/:id` | Update supplied fields |
| `DELETE` | `/api/records/:id` | Delete a record |
| `GET` | `/api/health` | Check API availability |

Socket.IO runs on the same server and port as the API. After a successful create, update, or delete, the server broadcasts `records:changed`; connected clients then reload the records. Socket.IO's default transport fallback and reconnection behavior are enabled. All clients share the default namespace because this app has one shared records list.

With the API running, verify the health check and list endpoint:

```powershell
Invoke-RestMethod http://localhost:5000/api/health
Invoke-RestMethod http://localhost:5000/api/records
```

To test creating a record, use a temporary record and delete it afterward:

```powershell
$body = @{ name = "CRUD test"; age = 30; phone = "555-0100" } | ConvertTo-Json
$created = Invoke-RestMethod -Method Post -Uri http://localhost:5000/api/records -ContentType "application/json" -Body $body
$created
Invoke-RestMethod -Method Delete -Uri "http://localhost:5000/api/records/$($created.record._id)"
```
