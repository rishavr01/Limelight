# LIMELIGHT ERP

React/Vite frontend and Express/MongoDB backend for the LIMELIGHT advertising operations system. Frontend styling uses regular CSS files; Tailwind is not used.

## Run locally on Windows PowerShell

1. Install dependencies:

   ```powershell
   cd backend
   npm install
   cd ..\frontend
   npm install
   ```

2. Copy `backend/.env.example` to `backend/.env` and enter your MongoDB URI, a long random `JWT_SECRET`, a separate `INITIAL_ADMIN_SETUP_KEY`, and the frontend origin. Copy `frontend/.env.example` to `frontend/.env` if the API is not at `http://localhost:5000/api`.

3. In one terminal start the backend:

   ```powershell
   cd backend
   npm run dev
   ```

4. In another terminal start the frontend:

   ```powershell
   cd frontend
   npm run dev
   ```

The frontend is normally available at `http://localhost:5173`. Create the first superadmin once using `POST /api/auth/setup-admin`, sending the setup key in the `x-setup-key` header and a name, email, and password of at least 12 characters in the JSON body. Keep the setup key private. The endpoint refuses to create a second superadmin.

## Implemented operational areas

- JWT sign in, role checks, account status enforcement, login throttling, password changes, and superadmin password resets.
- Employee records and role scoped employee management.
- Attendance records with employee self check-in and check-out and calculated working time.
- Corporate clients, state/city/area records, outlets, and work orders with employee assignment and status history.
- Inventory, suppliers, and stock movements that prevent negative stock and keep a movement history.
- Draft purchase orders, order placement, receipt into stock, and linked stock movement records.
- Draft invoice creation, separate invoice release, partial payments, and cash/UPI/bank transaction recording.
- Salary calculation records with approval/payment steps, employee leave requests, and admin review.
- Work-order image uploads with Cloudinary storage, category tags, uploader metadata, and permission checks.
- Audit events, role scoped notifications with authenticated Socket.IO delivery, and filtered operational reports with CSV and print-to-PDF export.
- Regular responsive CSS screens; Tailwind was removed from frontend dependencies.

## Known remaining work

This repository is still an incremental ERP implementation. It does not yet include the full requested scope: supplier payment/settlement workflows, native PDF/XLSX generation (reports currently export CSV and use browser print), scheduled deadline/attendance alerts, advanced multi-outlet work-order forms, employee attendance correction requests, full session management, database backup/restore, or production deployment configuration. Existing documents in the old generic `ERPRecord` collection are not automatically migrated into the new domain collections. Configure Cloudinary environment variables before using work-photo uploads. These remaining features and a full deployment review should be completed before using the system as the company's sole operational or financial record.
