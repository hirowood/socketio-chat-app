import express from 'express';
import { createServer } from 'http';
import { Server, Socket } from 'socket.io';
import cors from 'cors';
import path from 'path';

const app = express();
const httpServer = createServer(app);

const io = new Server(httpServer, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));

interface User {
  id: string;
  username: string;
  room: string;
}

interface Message {
  id: string;
  username: string;
  text: string;
  timestamp: Date;
  room: string;
}

const users = new Map<string, User>();

const roomMessages = new Map<string, Message[]>();

io.on('connection', (socket: Socket) => {
  console.log(`‘新しいユーザーが接続しました: ${socket.id}`);

  socket.on('join-room', ({ username, room }: {username: string; room: string }) => {
    const user: User = {
      id: socket.id,
      username,
      room
    };
    users.set(socket.id, user);
    socket.join(room);
    if(!roomMessages.has(room)) {
      roomMessages.set(room, []);
    }

    const messages = roomMessages.get(room) || [];
    socket.emit('message-history', messages);

    socket.to(room).emit('user-joined', {
      username,
      message: `${username}酸が入室`,
      timestamp: new Date()
    });

    const roomUsers = Array.from(users.values())
    .filter(u => u.room === room )
    .map(u => ({ id: u.id, username: u.username }));

    io.to(room).emit('users-update', roomUsers);
    console.log(`{username}が${room}に参加しました`);
  });

  socket.on('send-message', (messageText: string) => {
    const user = users.get(socket.id);
    if(!user) {
      socket.emit('error', 'ユーザー情報がみつかりません');
      return;
    }

    const message: Message = {
      id: `${Date.now()}-${Math.random()}`,
      username: user.username,
      text: messageText,
      timestamp: new Date(),
      room: user.room
    };

    const messages = roomMessages.get(user.room) || [];
    messages.push(message);

    if(messages.length > 100) {
      messages.shift();
    }

    roomMessages.set(user.room, messages);

    io.to(user.room).emit('new-message', message);

    console.log(`${user.username}: ${messageText}(${user.room})`);
  });
  
  socket.on('typing', (isTyping: boolean) => {
    const user = users.get(socket.id);
    if (user) {
      socket.to(user.room).emit('user-typing', {
        username: user.username,
        isTyping
      });
    }
  });

  socket.on('private-message', ({ targetUserId, message }: { targetUserId: string; message: string }) => {
    const sender = users.get(socket.id);
    if (!sender) return;

    // 特定のユーザーにのみメッセージを送信
    io.to(targetUserId).emit('private-message-received', {
      from: sender.username,
      message,
      timestamp: new Date()
    });

    console.log(`🔒 プライベートメッセージ: ${sender.username} -> ${targetUserId}`);
  });

  socket.on('disconnect', () => {
    const user = users.get(socket.id);
    
    if (user) {
      // ユーザーをマップから削除
      users.delete(socket.id);

      // ルーム内の他のユーザーに退室を通知
      socket.to(user.room).emit('user-left', {
        username: user.username,
        message: `${user.username}さんが退室しました`,
        timestamp: new Date()
      });

      // ユーザーリストを更新
      const roomUsers = Array.from(users.values())
        .filter(u => u.room === user.room)
        .map(u => ({ id: u.id, username: u.username }));
      
      io.to(user.room).emit('users-update', roomUsers);

      console.log(`👋 ${user.username}が切断しました`);
    }
  });

  socket.on('error', (error) => {
    console.error(`❌ Socket error: ${error}`);
  });


});

// REST APIエンドポイント（オプション）
app.get('/api/rooms', (req, res) => {
  const rooms = new Set<string>();
  users.forEach(user => rooms.add(user.room));
  res.json(Array.from(rooms));
});

app.get('/api/rooms/:room/users', (req, res) => {
  const roomUsers = Array.from(users.values())
    .filter(u => u.room === req.params.room)
    .map(u => ({ id: u.id, username: u.username }));
  res.json(roomUsers);
});

// サーバー起動
const PORT = process.env.PORT || 3000;
httpServer.listen(PORT, () => {
  console.log(`🚀 サーバーが起動しました: http://localhost:${PORT}`);
});