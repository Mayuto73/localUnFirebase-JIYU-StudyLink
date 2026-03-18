export const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

const getDb = () => {
  const db = localStorage.getItem('mock_db');
  if (db) return JSON.parse(db);
  return { users: [], requests: [] };
};

const saveDb = (db: any) => {
  localStorage.setItem('mock_db', JSON.stringify(db));
};

export const api = {
  auth: {
    register: async (data: any) => {
      await delay(500);
      const db = getDb();
      if (db.users.find((u: any) => u.email === data.email)) {
        throw new Error('このメールアドレスは既に登録されています。');
      }
      const uid = Math.random().toString(36).substring(2, 15);
      const user = { uid, email: data.email, password: data.password, displayName: data.name, createdAt: new Date().toISOString() };
      db.users.push(user);
      saveDb(db);
      return { token: `mock-token-${uid}`, user: { uid, email: user.email, displayName: user.displayName } };
    },
    login: async (data: any) => {
      await delay(500);
      const db = getDb();
      const user = db.users.find((u: any) => u.email === data.email && u.password === data.password);
      if (!user) {
        throw new Error('メールアドレスまたはパスワードが間違っています。');
      }
      return { 
        token: `mock-token-${user.uid}`, 
        user: { 
          uid: user.uid, 
          email: user.email, 
          displayName: user.displayName,
          role: user.role,
          subjects: user.subjects
        } 
      };
    },
    me: async (token: string) => {
      await delay(200);
      const uid = token.replace('mock-token-', '');
      const db = getDb();
      const user = db.users.find((u: any) => u.uid === uid);
      if (!user) throw new Error('Not found');
      return {
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        role: user.role,
        subjects: user.subjects,
        createdAt: user.createdAt
      };
    }
  },
  users: {
    updateProfile: async (token: string, data: any) => {
      await delay(300);
      const uid = token.replace('mock-token-', '');
      const db = getDb();
      const userIndex = db.users.findIndex((u: any) => u.uid === uid);
      if (userIndex === -1) throw new Error('Not found');
      
      db.users[userIndex] = { ...db.users[userIndex], ...data };
      saveDb(db);
      return db.users[userIndex];
    },
    getAll: async () => {
      await delay(200);
      const db = getDb();
      return db.users.map((u: any) => ({
        uid: u.uid,
        email: u.email,
        displayName: u.displayName,
        role: u.role,
        subjects: u.subjects,
        createdAt: u.createdAt
      }));
    }
  },
  requests: {
    getAll: async (token: string) => {
      await delay(300);
      const uid = token.replace('mock-token-', '');
      const db = getDb();
      const user = db.users.find((u: any) => u.uid === uid);
      if (!user) throw new Error('Not found');

      let reqs = db.requests || [];
      if (user.role === 'manager') {
        // all
      } else if (user.role === 'teacher') {
        reqs = reqs.filter((r: any) => r.teacherId === uid);
      } else {
        reqs = reqs.filter((r: any) => r.studentId === uid);
      }
      return reqs.sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    },
    create: async (token: string, data: any) => {
      await delay(300);
      const uid = token.replace('mock-token-', '');
      const db = getDb();
      const user = db.users.find((u: any) => u.uid === uid);
      
      const newReq = {
        id: Math.random().toString(36).substring(2, 9),
        studentId: uid,
        studentName: user.displayName,
        ...data,
        status: 'pending_teacher',
        roomId: '',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      
      if (!db.requests) db.requests = [];
      db.requests.push(newReq);
      saveDb(db);
      return newReq;
    },
    update: async (id: string, data: any) => {
      await delay(300);
      const db = getDb();
      const reqIndex = db.requests.findIndex((r: any) => r.id === id);
      if (reqIndex === -1) throw new Error('Not found');
      
      db.requests[reqIndex] = { 
        ...db.requests[reqIndex], 
        ...data, 
        updatedAt: new Date().toISOString() 
      };
      saveDb(db);
      return db.requests[reqIndex];
    }
  }
};
