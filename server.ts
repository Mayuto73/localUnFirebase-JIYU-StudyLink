import express from 'express';
import { createServer as createViteServer } from 'vite';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import cors from 'cors';
import path from 'path';
import fs from 'fs';

const JWT_SECRET = process.env.JWT_SECRET || 'super-secret-key-for-dev';
const DB_FILE = './database.json';

// Simple JSON database
let db = {
  users: [] as any[],
  requests: [] as any[]
};

if (fs.existsSync(DB_FILE)) {
  try {
    db = JSON.parse(fs.readFileSync(DB_FILE, 'utf-8'));
  } catch (e) {
    console.error('Failed to load database.json', e);
  }
}

const saveDb = () => {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
};

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());
  app.use(cors());

  // Middleware to authenticate JWT
  const authenticateToken = (req: any, res: any, next: any) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (token == null) return res.sendStatus(401);

    jwt.verify(token, JWT_SECRET, (err: any, user: any) => {
      if (err) return res.sendStatus(403);
      req.user = user;
      next();
    });
  };

  // Auth Routes
  app.post('/api/auth/register', async (req, res) => {
    const { email, password, name } = req.body;
    try {
      if (db.users.find(u => u.email === email)) {
        return res.status(400).json({ error: 'このメールアドレスは既に登録されています。' });
      }

      const hashedPassword = await bcrypt.hash(password, 10);
      const uid = Math.random().toString(36).substring(2, 15);
      
      const newUser = {
        uid,
        email,
        password: hashedPassword,
        displayName: name,
        role: 'student', // default
        subjects: null,
        createdAt: new Date().toISOString()
      };
      
      db.users.push(newUser);
      saveDb();
      
      const token = jwt.sign({ uid, email }, JWT_SECRET, { expiresIn: '7d' });
      res.json({ token, user: { uid, email, displayName: name } });
    } catch (error: any) {
      res.status(500).json({ error: '登録エラーが発生しました。' });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    const { email, password } = req.body;
    try {
      const user = db.users.find(u => u.email === email);
      if (!user) {
        return res.status(400).json({ error: 'メールアドレスまたはパスワードが間違っています。' });
      }
      
      const validPassword = await bcrypt.compare(password, user.password);
      if (!validPassword) {
        return res.status(400).json({ error: 'メールアドレスまたはパスワードが間違っています。' });
      }
      
      const token = jwt.sign({ uid: user.uid, email: user.email }, JWT_SECRET, { expiresIn: '7d' });
      res.json({ 
        token, 
        user: { 
          uid: user.uid, 
          email: user.email, 
          displayName: user.displayName,
          role: user.role,
          subjects: user.subjects
        } 
      });
    } catch (error) {
      res.status(500).json({ error: 'ログインエラーが発生しました。' });
    }
  });

  app.get('/api/auth/me', authenticateToken, async (req: any, res) => {
    try {
      const user = db.users.find(u => u.uid === req.user.uid);
      if (!user) return res.sendStatus(404);
      
      const { password, ...userWithoutPassword } = user;
      res.json(userWithoutPassword);
    } catch (error) {
      res.status(500).json({ error: 'ユーザー情報の取得に失敗しました。' });
    }
  });

  app.put('/api/users/profile', authenticateToken, async (req: any, res) => {
    const { role, subjects, name } = req.body;
    try {
      const userIndex = db.users.findIndex(u => u.uid === req.user.uid);
      if (userIndex === -1) return res.sendStatus(404);

      if (name) db.users[userIndex].displayName = name;
      db.users[userIndex].role = role;
      db.users[userIndex].subjects = subjects || null;
      
      saveDb();
      
      const { password, ...userWithoutPassword } = db.users[userIndex];
      res.json(userWithoutPassword);
    } catch (error) {
      res.status(500).json({ error: 'プロフィールの更新に失敗しました。' });
    }
  });

  app.get('/api/users', authenticateToken, async (req, res) => {
    try {
      const users = db.users.map(({ password, ...u }) => u);
      res.json(users);
    } catch (error) {
      res.status(500).json({ error: 'ユーザー一覧の取得に失敗しました。' });
    }
  });

  // Requests Routes
  app.get('/api/requests', authenticateToken, async (req: any, res) => {
    try {
      const user = db.users.find(u => u.uid === req.user.uid);
      if (!user) return res.sendStatus(404);

      let requests = [];
      
      if (user.role === 'manager') {
        requests = [...db.requests].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      } else if (user.role === 'teacher') {
        requests = db.requests.filter(r => r.teacherId === req.user.uid)
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      } else {
        requests = db.requests.filter(r => r.studentId === req.user.uid)
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      }
      
      res.json(requests);
    } catch (error) {
      res.status(500).json({ error: 'リクエストの取得に失敗しました。' });
    }
  });

  app.post('/api/requests', authenticateToken, async (req: any, res) => {
    const { teacherId, teacherName, subject, date, startTime, endTime } = req.body;
    try {
      const user = db.users.find(u => u.uid === req.user.uid);
      if (!user) return res.sendStatus(404);
      
      const newRequest = {
        id: Date.now().toString(),
        studentId: req.user.uid,
        studentName: user.displayName,
        teacherId,
        teacherName,
        subject,
        date,
        startTime,
        endTime,
        status: 'pending_teacher',
        roomId: '',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      
      db.requests.push(newRequest);
      saveDb();
      
      res.json(newRequest);
    } catch (error) {
      res.status(500).json({ error: 'リクエストの作成に失敗しました。' });
    }
  });

  app.put('/api/requests/:id', authenticateToken, async (req: any, res) => {
    const { status, roomId } = req.body;
    const { id } = req.params;
    try {
      const reqIndex = db.requests.findIndex(r => r.id === id);
      if (reqIndex === -1) return res.sendStatus(404);

      db.requests[reqIndex].status = status;
      db.requests[reqIndex].roomId = roomId || '';
      db.requests[reqIndex].updatedAt = new Date().toISOString();
      
      saveDb();
      
      res.json(db.requests[reqIndex]);
    } catch (error) {
      res.status(500).json({ error: 'リクエストの更新に失敗しました。' });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
