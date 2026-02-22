import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const db = new Database("unameit.db");

// Initialize Database
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE,
    display_name TEXT,
    avatar_url TEXT,
    bio TEXT,
    followers_count INTEGER DEFAULT 0,
    following_count INTEGER DEFAULT 0,
    likes_count INTEGER DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS videos (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    video_url TEXT,
    thumbnail_url TEXT,
    description TEXT,
    music_name TEXT,
    likes_count INTEGER DEFAULT 0,
    comments_count INTEGER DEFAULT 0,
    shares_count INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS likes (
    user_id TEXT,
    video_id TEXT,
    PRIMARY KEY(user_id, video_id)
  );

  CREATE TABLE IF NOT EXISTS followers (
    follower_id TEXT,
    following_id TEXT,
    PRIMARY KEY(follower_id, following_id)
  );
`);

// Seed some data if empty
const userCount = db.prepare("SELECT COUNT(*) as count FROM users").get() as { count: number };
if (userCount.count === 0) {
  const insertUser = db.prepare("INSERT INTO users (id, username, display_name, avatar_url, bio) VALUES (?, ?, ?, ?, ?)");
  insertUser.run("1", "johndoe", "John Doe", "https://picsum.photos/seed/john/200", "Living life one video at a time.");
  insertUser.run("2", "janedoe", "Jane Doe", "https://picsum.photos/seed/jane/200", "Creative soul.");
  
  const insertVideo = db.prepare("INSERT INTO videos (id, user_id, video_url, thumbnail_url, description, music_name) VALUES (?, ?, ?, ?, ?, ?)");
  insertVideo.run("v1", "1", "https://player.vimeo.com/external/370331493.sd.mp4?s=7b2319734503378a30c0aaad77215fd96121ad97&profile_id=139&oauth2_token_id=57447761", "https://picsum.photos/seed/v1/400/600", "Neon vibes #nightlife", "Original Sound - John Doe");
  insertVideo.run("v2", "2", "https://player.vimeo.com/external/517090081.sd.mp4?s=454c2d573f8e335c16a929fab44c4055aa29479e&profile_id=165&oauth2_token_id=57447761", "https://picsum.photos/seed/v2/400/600", "Autumn is here! 🍂", "Lofi Beats - Jane Doe");
  insertVideo.run("v3", "1", "https://player.vimeo.com/external/403209977.sd.mp4?s=949390629f57cf202773f7f69a4589a4c8d59646&profile_id=165&oauth2_token_id=57447761", "https://picsum.photos/seed/v3/400/600", "Ocean breeze #nature", "Waves - Nature Sounds");
}

async function startServer() {
  const app = express();
  const httpServer = createServer(app);
  const io = new Server(httpServer, {
    cors: {
      origin: "*",
    },
  });

  app.use(express.json());

  // API Routes
  app.get("/api/videos", (req, res) => {
    const videos = db.prepare(`
      SELECT v.*, u.username, u.display_name, u.avatar_url 
      FROM videos v 
      JOIN users u ON v.user_id = u.id 
      ORDER BY v.created_at DESC
    `).all();
    res.json(videos);
  });

  app.get("/api/videos/followed", (req, res) => {
    const { userId } = req.query;
    const videos = db.prepare(`
      SELECT v.*, u.username, u.display_name, u.avatar_url 
      FROM videos v 
      JOIN users u ON v.user_id = u.id 
      JOIN followers f ON v.user_id = f.following_id
      WHERE f.follower_id = ?
      ORDER BY v.created_at DESC
    `).all(userId);
    res.json(videos);
  });

  app.get("/api/users/:id/profile", (req, res) => {
    const userId = req.params.id;
    const user = db.prepare("SELECT * FROM users WHERE id = ?").get(userId) as any;
    if (!user) return res.status(404).json({ error: "User not found" });

    const followersCount = db.prepare("SELECT COUNT(*) as count FROM followers WHERE following_id = ?").get(userId) as any;
    const followingCount = db.prepare("SELECT COUNT(*) as count FROM followers WHERE follower_id = ?").get(userId) as any;
    const totalLikesReceived = db.prepare("SELECT SUM(likes_count) as count FROM videos WHERE user_id = ?").get(userId) as any;

    res.json({
      ...user,
      followers_count: followersCount.count,
      following_count: followingCount.count,
      likes_received_count: totalLikesReceived.count || 0
    });
  });

  app.post("/api/users/:id/follow", (req, res) => {
    const { followerId } = req.body;
    const followingId = req.params.id;
    if (followerId === followingId) return res.status(400).json({ error: "Cannot follow yourself" });

    try {
      db.prepare("INSERT INTO followers (follower_id, following_id) VALUES (?, ?)").run(followerId, followingId);
      res.json({ success: true, following: true });
    } catch (e) {
      db.prepare("DELETE FROM followers WHERE follower_id = ? AND following_id = ?").run(followerId, followingId);
      res.json({ success: true, following: false });
    }
  });

  app.get("/api/users/:id/followers", (req, res) => {
    const users = db.prepare(`
      SELECT u.* FROM users u
      JOIN followers f ON u.id = f.follower_id
      WHERE f.following_id = ?
    `).all(req.params.id);
    res.json(users);
  });

  app.get("/api/users/:id/following", (req, res) => {
    const users = db.prepare(`
      SELECT u.* FROM users u
      JOIN followers f ON u.id = f.following_id
      WHERE f.follower_id = ?
    `).all(req.params.id);
    res.json(users);
  });

  app.get("/api/users/:id/liked-videos", (req, res) => {
    const videos = db.prepare(`
      SELECT v.*, u.username, u.display_name, u.avatar_url 
      FROM videos v 
      JOIN users u ON v.user_id = u.id 
      JOIN likes l ON v.id = l.video_id
      WHERE l.user_id = ?
      ORDER BY v.created_at DESC
    `).all(req.params.id);
    res.json(videos);
  });

  app.get("/api/users/:id/is-following", (req, res) => {
    const { followerId } = req.query;
    const followingId = req.params.id;
    const follow = db.prepare("SELECT 1 FROM followers WHERE follower_id = ? AND following_id = ?").get(followerId, followingId);
    res.json({ isFollowing: !!follow });
  });

  app.post("/api/videos", (req, res) => {
    const { userId, description, videoUrl, musicName } = req.body;
    const id = "v" + Date.now();
    const thumbnailUrl = `https://picsum.photos/seed/${id}/400/600`;
    
    try {
      db.prepare("INSERT INTO videos (id, user_id, video_url, thumbnail_url, description, music_name) VALUES (?, ?, ?, ?, ?, ?)")
        .run(id, userId, videoUrl, thumbnailUrl, description, musicName || "Original Sound");
      res.json({ success: true, videoId: id });
    } catch (e) {
      res.status(500).json({ error: "Failed to upload video" });
    }
  });

  app.post("/api/videos/:id/like", (req, res) => {
    const { userId } = req.body;
    const videoId = req.params.id;
    try {
      db.prepare("INSERT INTO likes (user_id, video_id) VALUES (?, ?)").run(userId, videoId);
      db.prepare("UPDATE videos SET likes_count = likes_count + 1 WHERE id = ?").run(videoId);
      res.json({ success: true });
    } catch (e) {
      db.prepare("DELETE FROM likes WHERE user_id = ? AND video_id = ?").run(userId, videoId);
      db.prepare("UPDATE videos SET likes_count = likes_count - 1 WHERE id = ?").run(videoId);
      res.json({ success: true, unliked: true });
    }
  });

  // Real-time Live features
  io.on("connection", (socket) => {
    console.log("User connected:", socket.id);

    socket.on("join-live", (roomId) => {
      socket.join(roomId);
      console.log(`User joined live room: ${roomId}`);
    });

    socket.on("send-like", (roomId) => {
      io.to(roomId).emit("new-like");
    });

    socket.on("disconnect", () => {
      console.log("User disconnected");
    });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  const PORT = 3000;
  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
