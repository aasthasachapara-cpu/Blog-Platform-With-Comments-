# Blog Platform

A compact blogging platform with user authentication, CRUD blog posts, comments, RESTful APIs for local development, and a Vercel-safe browser storage fallback for static deployment.

## Run

```bash
python server.py
```

Open [http://localhost:8000](http://localhost:8000).

## Deploy on Vercel

Upload or import the project folder into Vercel. The `public` folder is served as the website.

Vercel does not run `server.py` as a normal long-running Python server, so the deployed site automatically uses browser `localStorage` for demo data. Local development still uses the Python REST API and SQLite database.

## Features

- Register, login, logout, and session-based authentication
- Create, edit, and delete your own posts
- Read all posts and open comment threads
- Add comments as a signed-in user
- SQLite database stored in `blog.db` locally
- Browser storage fallback on Vercel so the deployed website does not show JSON parsing errors

## API

- `POST /api/register`
- `POST /api/login`
- `POST /api/logout`
- `GET /api/me`
- `GET /api/posts`
- `POST /api/posts`
- `GET /api/posts/:id`
- `PUT /api/posts/:id`
- `DELETE /api/posts/:id`
- `POST /api/posts/:id/comments`
