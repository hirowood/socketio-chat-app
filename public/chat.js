// Socket.IOクライアントの初期化
let socket = null;
let currentUser = null;
let currentRoom = null;
let typingTimer = null;
let isTyping = false;

// チャットに参加
function joinChat() {
    const username = document.getElementById('username').value.trim();
    const room = document.getElementById('room').value.trim();

    if (!username || !room) {
        alert('ユーザー名とルーム名を入力してください');
        return;
    }

    currentUser = username;
    currentRoom = room;

    // Socket.IOに接続
    socket = io('http://localhost:3000');

    // 接続成功時
    socket.on('connect', () => {
        console.log('サーバーに接続しました');
        updateConnectionStatus('🟢 接続中');

        // ルームに参加
        socket.emit('join-room', { username, room });

        // UIを切り替え
        document.getElementById('login-form').style.display = 'none';
        document.getElementById('chat-container').style.display = 'flex';
        document.getElementById('room-name').textContent = `ルーム: ${room}`;
    });

    // メッセージ履歴を受信
    socket.on('message-history', (messages) => {
        messages.forEach(msg => {
            displayMessage(msg);
        });
    });

    // 新しいメッセージを受信
    socket.on('new-message', (message) => {
        displayMessage(message);
    });

    // ユーザーが参加
    socket.on('user-joined', (data) => {
        displaySystemMessage(data.message);
    });

    // ユーザーが退室
    socket.on('user-left', (data) => {
        displaySystemMessage(data.message);
    });

    // ユーザーリストの更新
    socket.on('users-update', (users) => {
        updateUsersList(users);
    });

    // タイピング中の通知
    socket.on('user-typing', (data) => {
        updateTypingIndicator(data);
    });

    // プライベートメッセージを受信
    socket.on('private-message-received', (data) => {
        displayPrivateMessage(data);
    });

    // 切断時
    socket.on('disconnect', () => {
        console.log('サーバーから切断されました');
        updateConnectionStatus('🔴 切断');
    });

    // エラー処理
    socket.on('error', (error) => {
        console.error('エラー:', error);
        alert(`エラー: ${error}`);
    });
}

// メッセージを送信
function sendMessage() {
    const input = document.getElementById('message-input');
    const message = input.value.trim();

    if (!message || !socket) return;

    socket.emit('send-message', message);
    input.value = '';
    
    // タイピング状態をリセット
    if (isTyping) {
        isTyping = false;
        socket.emit('typing', false);
    }
}

// Enterキーでメッセージ送信
function handleKeyPress(event) {
    if (event.key === 'Enter') {
        sendMessage();
    } else {
        handleTyping();
    }
}

// タイピング中の処理
function handleTyping() {
    if (!socket) return;

    if (!isTyping) {
        isTyping = true;
        socket.emit('typing', true);
    }

    clearTimeout(typingTimer);
    typingTimer = setTimeout(() => {
        isTyping = false;
        socket.emit('typing', false);
    }, 1000);
}

// メッセージを表示
function displayMessage(message) {
    const messagesDiv = document.getElementById('messages');
    const messageEl = document.createElement('div');
    messageEl.className = 'message';
    
    if (message.username === currentUser) {
        messageEl.classList.add('own');
    }

    const time = new Date(message.timestamp).toLocaleTimeString('ja-JP', {
        hour: '2-digit',
        minute: '2-digit'
    });

    messageEl.innerHTML = `
        <div class="message-header">
            <strong>${message.username}</strong>
            <span>${time}</span>
        </div>
        <div>${escapeHtml(message.text)}</div>
    `;

    messagesDiv.appendChild(messageEl);
    messagesDiv.scrollTop = messagesDiv.scrollHeight;
}

// システムメッセージを表示
function displaySystemMessage(message) {
    const messagesDiv = document.getElementById('messages');
    const messageEl = document.createElement('div');
    messageEl.className = 'message system';
    messageEl.textContent = message;
    messagesDiv.appendChild(messageEl);
    messagesDiv.scrollTop = messagesDiv.scrollHeight;
}

// プライベートメッセージを表示
function displayPrivateMessage(data) {
    const messagesDiv = document.getElementById('messages');
    const messageEl = document.createElement('div');
    messageEl.className = 'message private';
    messageEl.style.background = '#ffeaa7';
    
    const time = new Date(data.timestamp).toLocaleTimeString('ja-JP', {
        hour: '2-digit',
        minute: '2-digit'
    });

    messageEl.innerHTML = `
        <div class="message-header">
            <strong>🔒 ${data.from} (プライベート)</strong>
            <span>${time}</span>
        </div>
        <div>${escapeHtml(data.message)}</div>
    `;

    messagesDiv.appendChild(messageEl);
    messagesDiv.scrollTop = messagesDiv.scrollHeight;
}

// ユーザーリストを更新
function updateUsersList(users) {
    const usersListDiv = document.getElementById('users-list');
    usersListDiv.innerHTML = '';

    users.forEach(user => {
        const userEl = document.createElement('div');
        userEl.className = 'user-item online';
        userEl.textContent = user.username;
        userEl.onclick = () => sendPrivateMessage(user.id, user.username);
        
        if (user.username === currentUser) {
            userEl.style.fontWeight = 'bold';
        }
        
        usersListDiv.appendChild(userEl);
    });
}

// プライベートメッセージを送信
function sendPrivateMessage(userId, username) {
    if (username === currentUser) return;
    
    const message = prompt(`${username}さんへのプライベートメッセージ:`);
    if (message && socket) {
        socket.emit('private-message', {
            targetUserId: userId,
            message: message
        });
    }
}

// タイピングインジケーターを更新
function updateTypingIndicator(data) {
    const indicator = document.getElementById('typing-indicator');
    
    if (data.isTyping) {
        indicator.textContent = `${data.username}さんが入力中...`;
    } else {
        indicator.textContent = '';
    }
}

// 接続状態を更新
function updateConnectionStatus(status) {
    document.getElementById('connection-status').textContent = status;
}

// チャットから退室
function leaveChat() {
    if (socket) {
        socket.disconnect();
    }
    
    document.getElementById('login-form').style.display = 'flex';
    document.getElementById('chat-container').style.display = 'none';
    document.getElementById('messages').innerHTML = '';
    document.getElementById('users-list').innerHTML = '';
    
    currentUser = null;
    currentRoom = null;
    socket = null;
}

// HTMLエスケープ関数
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}