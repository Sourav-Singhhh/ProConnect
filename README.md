# ProConnect

MERN professional networking MVP with JWT authentication, profiles, feed posts, likes, comments, and connections.

## Run backend

```bash
cd server
npm install
npm run dev
```

MongoDB must be running locally at `mongodb://127.0.0.1:27017/proconnect`.

## Run frontend

Open a second terminal:

```bash
cd client
npm install
npm run dev
```

Open `http://localhost:5173`.

## Main features

- Register and login
- JWT protected APIs and pages
- Create and edit professional profile
- Create posts and view feed
- Like and comment on posts
- Discover users and connect/disconnect
