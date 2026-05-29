```markdown
# Mental Effort Tracker

## 📁 Project Structure

```
GraduationProject\
├── MentalEffortTracker\     # React Native Mobile App
│   ├── App.tsx
│   ├── StorageManager.ts
│   └── start.bat
├── backend\                 # Node.js Backend
│   └── server.js
└── start.bat                # One-click startup script
```

## 🚀 Startup Sequence

### Step 1 — Backend Server
```bash
cd GraduationProject\backend
node server.js
```

### Step 2 — ngrok HTTP Tunnel (App → Backend)
```bash
cd GraduationProject\backend
ngrok http 3000
```

### Step 3 — ngrok TCP Tunnel (happy direct connection to MySQL)
```bash
cd GraduationProject\backend
ngrok tcp 3306
```
> Share the displayed host and port with happy

### Step 4 — Metro Development Server
```bash
cd GraduationProject\MentalEffortTracker
npx react-native start --reset-cache
```

### Step 5 — Launch App
```bash
cd GraduationProject\MentalEffortTracker
npx react-native run-android
```

> Keep the first 4 windows open after all services are started

### One-Click Startup
Double-click `start.bat` in the root directory to automatically complete Steps 1-4

## ⚙️ Configuration

### Database (`backend/server.js`)
```javascript
password: 'your_password'
```

### API URL (`StorageManager.ts`)
```typescript
const API_BASE_URL = 'https://earmark-dart-cheating.ngrok-free.dev';
```

### User ID (`StorageManager.ts`)
```typescript
const USER_ID = 'U001';
```
```