// Global variables
let mediaRecorder;
let audioChunks = [];
let isRecording = false;
let currentSessionId = null;
let currentUserId = null;
let selectedDocuments = [];
let documents = [];
let isLoadingResponse = false;

// DOM elements
const elements = {
    usernameInput: document.getElementById('username-input'),
    loadChatsBtn: document.getElementById('load-chats-btn'),
    chatsList: document.getElementById('chats-list'),
    documentsGrid: document.getElementById('documents-grid'),
    refreshDocsBtn: document.getElementById('refresh-docs-btn'),
    startChatBtn: document.getElementById('start-chat-btn'),
    clearSelectionBtn: document.getElementById('clear-selection-btn'),
    uploadForm: document.getElementById('upload-form'),
    fileInput: document.getElementById('file-input'),
    uploadMessage: document.getElementById('upload-message'),
    chatMessages: document.getElementById('chat-messages'),
    messageInput: document.getElementById('message-input'),
    sendBtn: document.getElementById('send-btn'),
    voiceRecordBtn: document.getElementById('voice-record-btn'),
    recordingStatus: document.getElementById('recording-status'),
    newChatBtn: document.getElementById('new-chat-btn'),
    sessionModal: document.getElementById('session-modal'),
    closeModal: document.getElementById('close-modal'),
    selectedDocsList: document.getElementById('selected-docs-list'),
    confirmSessionBtn: document.getElementById('confirm-session-btn'),
    cancelSessionBtn: document.getElementById('cancel-session-btn'),
    userAvatarContainer: document.getElementById('user-avatar-container'),
    userAvatar: document.getElementById('user-avatar'),
    userInitial: document.getElementById('user-initial'),
    userDisplayName: document.getElementById('user-display-name'),
    logoutBtn: document.getElementById('logout-btn')
};

// Initialize the application
document.addEventListener('DOMContentLoaded', () => {
    initializeEventListeners();
    loadDocuments();
    setupAutoResize();
});

// Event Listeners
function initializeEventListeners() {
    // Load previous chats
    elements.loadChatsBtn.addEventListener('click', loadUserChats);
    elements.usernameInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') loadUserChats();
    });

    // Document management
    elements.refreshDocsBtn.addEventListener('click', loadDocuments);
    elements.startChatBtn.addEventListener('click', showSessionModal);
    elements.clearSelectionBtn.addEventListener('click', clearDocumentSelection);

    // Upload functionality
    elements.uploadForm.addEventListener('submit', handleDocumentUpload);
    elements.fileInput.addEventListener('change', handleFileSelection);

    // Chat functionality
    elements.messageInput.addEventListener('input', handleMessageInput);
    elements.sendBtn.addEventListener('click', sendMessage);
    elements.messageInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            sendMessage();
        }
    });

    // Voice recording
    elements.voiceRecordBtn.addEventListener('click', toggleVoiceRecording);

    // New chat
    elements.newChatBtn.addEventListener('click', startNewChat);

    // Logout functionality
    elements.logoutBtn.addEventListener('click', logout);

    // Modal
    elements.closeModal.addEventListener('click', closeSessionModal);
    elements.confirmSessionBtn.addEventListener('click', createNewSession);
    elements.cancelSessionBtn.addEventListener('click', closeSessionModal);
    elements.sessionModal.addEventListener('click', (e) => {
        if (e.target === elements.sessionModal) closeSessionModal();
    });
}

// Load user's previous chats
async function loadUserChats() {
    const username = elements.usernameInput.value.trim();
    if (!username) {
        showNotification('Please enter a username', 'error');
        return;
    }

    currentUserId = username;
    elements.loadChatsBtn.disabled = true;
    elements.loadChatsBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Loading...';

    try {
        const response = await fetch(`/sessions/${username}`);
        const result = await response.json();

        if (response.ok) {
            displayChatHistory(result.sessions);
            showUserAvatar(username);
        } else {
            showNotification(result.error || 'Failed to load chats', 'error');
        }
    } catch (error) {
        showNotification('Error loading chat history', 'error');
    } finally {
        elements.loadChatsBtn.disabled = false;
        elements.loadChatsBtn.innerHTML = '<i class="fas fa-search"></i> Load Chats';
    }
}

// Show user avatar in header
function showUserAvatar(username) {
    const initial = username.charAt(0).toUpperCase();
    elements.userInitial.textContent = initial;
    elements.userDisplayName.textContent = username;
    elements.userAvatarContainer.style.display = 'block';
}

// Logout functionality
function logout() {
    currentUserId = null;
    currentSessionId = null;
    selectedDocuments = [];
    
    // Hide user avatar
    elements.userAvatarContainer.style.display = 'none';
    
    // Clear chat messages
    elements.chatMessages.innerHTML = `
        <div class="welcome-message">
            <div class="logo-large">
                <img src="/static/igt.png" alt="IGT Solutions" class="logo-image-large">
            </div>
            <h4>Welcome to IGT Solutions AI Chatbot!</h4>
            <p>Enter your username in the left sidebar to load previous chats or select documents from the right panel to start chatting.</p>
        </div>
    `;
    
    // Clear chat history
    elements.chatsList.innerHTML = `
        <div class="no-chats-message">
            <i class="fas fa-inbox"></i>
            <p>Enter username to load previous chats</p>
        </div>
    `;
    
    // Clear document selection
    clearDocumentSelection();
    
    // Clear username input
    elements.usernameInput.value = '';
    
    showNotification('Logged out successfully', 'success');
}

// Display chat history in sidebar
function displayChatHistory(sessions) {
    elements.chatsList.innerHTML = '';

    if (sessions.length === 0) {
        elements.chatsList.innerHTML = `
            <div class="no-chats-message">
                <i class="fas fa-inbox"></i>
                <p>No previous chats found</p>
            </div>
        `;
        return;
    }

    sessions.forEach(session => {
        const chatItem = document.createElement('div');
        chatItem.className = 'chat-item';
        chatItem.innerHTML = `
            <div class="chat-title">${session.title}</div>
            <div class="chat-meta">
                ${session.documents.length} document(s) • ${formatDate(session.updated_at)}
            </div>
        `;
        
        chatItem.addEventListener('click', () => loadChatSession(session._id));
        elements.chatsList.appendChild(chatItem);
    });
}

// Load a specific chat session
async function loadChatSession(sessionId) {
    try {
        const response = await fetch(`/session/${sessionId}`);
        const result = await response.json();

        if (response.ok) {
            currentSessionId = sessionId;
            displayChatMessages(result.messages);
            showNotification(`Loaded chat: ${result.title}`, 'success');
        } else {
            showNotification(result.error || 'Failed to load chat', 'error');
        }
    } catch (error) {
        showNotification('Error loading chat session', 'error');
    }
}

// Load available documents
async function loadDocuments() {
    elements.documentsGrid.innerHTML = `
        <div class="loading-message">
            <i class="fas fa-spinner fa-spin"></i>
            <p>Loading documents...</p>
        </div>
    `;

    try {
        const response = await fetch('/documents');
        const result = await response.json();

        if (response.ok) {
            documents = result.documents;
            displayDocuments(documents);
        } else {
            showNotification('Failed to load documents', 'error');
        }
    } catch (error) {
        showNotification('Error loading documents', 'error');
    }
}

// Display documents in list
function displayDocuments(docs) {
    elements.documentsGrid.innerHTML = '';

    if (docs.length === 0) {
        elements.documentsGrid.innerHTML = `
            <div class="loading-message">
                <i class="fas fa-file-alt"></i>
                <p>No documents available</p>
            </div>
        `;
        return;
    }

    docs.forEach(doc => {
        const docCard = document.createElement('div');
        docCard.className = 'document-card';
        docCard.innerHTML = `
            <div class="document-name">${doc.name}</div>
            <div class="document-meta">
                Document #${doc.number} • Uploaded ${formatDate(doc.uploaded_at)}
            </div>
        `;

        docCard.addEventListener('click', () => toggleDocumentSelection(doc));
        elements.documentsGrid.appendChild(docCard);
    });
}

// Toggle document selection
function toggleDocumentSelection(doc) {
    const docCard = event.target.closest('.document-card');
    const isSelected = docCard.classList.contains('selected');

    if (isSelected) {
        docCard.classList.remove('selected');
        selectedDocuments = selectedDocuments.filter(d => d.id !== doc.id);
    } else {
        docCard.classList.add('selected');
        selectedDocuments.push(doc);
    }

    updateActionButtons();
}

// Update action buttons based on selection
function updateActionButtons() {
    const hasSelection = selectedDocuments.length > 0;
    elements.startChatBtn.disabled = !hasSelection;
    elements.clearSelectionBtn.disabled = !hasSelection;
}

// Clear document selection
function clearDocumentSelection() {
    selectedDocuments = [];
    document.querySelectorAll('.document-card.selected').forEach(card => {
        card.classList.remove('selected');
    });
    updateActionButtons();
}

// Show session creation modal
function showSessionModal() {
    if (selectedDocuments.length === 0) {
        showNotification('Please select at least one document', 'error');
        return;
    }

    elements.selectedDocsList.innerHTML = '';
    selectedDocuments.forEach(doc => {
        const docItem = document.createElement('div');
        docItem.className = 'selected-doc-item';
        docItem.textContent = doc.name;
        elements.selectedDocsList.appendChild(docItem);
    });

    elements.sessionModal.style.display = 'block';
}

// Close session modal
function closeSessionModal() {
    elements.sessionModal.style.display = 'none';
}

// Create new chat session
async function createNewSession() {
    if (!currentUserId) {
        showNotification('Please enter a username first', 'error');
        return;
    }

    const documentIds = selectedDocuments.map(doc => doc.id);
    
    try {
        const response = await fetch('/session/new', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                user_id: currentUserId,
                document_ids: documentIds
            })
        });

        const result = await response.json();

        if (response.ok) {
            currentSessionId = result.session_id;
            closeSessionModal();
            showNotification('New chat session created!', 'success');
            loadUserChats(); // Refresh chat list
        } else {
            showNotification(result.error || 'Failed to create session', 'error');
        }
    } catch (error) {
        showNotification('Error creating session', 'error');
    }
}

// Handle document upload
async function handleDocumentUpload(e) {
    e.preventDefault();
    
    const formData = new FormData(e.target);
    const file = formData.get('file');
    
    if (!file) {
        showNotification('Please select a file', 'error');
        return;
    }

    const uploadBtn = elements.uploadForm.querySelector('button[type="submit"]');
    uploadBtn.disabled = true;
    uploadBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Uploading...';

    try {
        const response = await fetch('/upload', {
            method: 'POST',
            body: formData
        });

        const result = await response.json();

        if (response.ok) {
            showNotification('Document uploaded successfully!', 'success');
            elements.uploadForm.reset();
            loadDocuments(); // Refresh document list
        } else {
            showNotification(result.error || 'Upload failed', 'error');
        }
    } catch (error) {
        showNotification('Error uploading document', 'error');
    } finally {
        uploadBtn.disabled = false;
        uploadBtn.innerHTML = '<i class="fas fa-upload"></i> Upload';
    }
}

// Handle file selection
function handleFileSelection(e) {
    const file = e.target.files[0];
    if (file) {
        const label = elements.uploadForm.querySelector('.file-label span');
        label.textContent = file.name;
    }
}

// Handle message input
function handleMessageInput() {
    const message = elements.messageInput.value.trim();
    elements.sendBtn.disabled = !message || !currentSessionId || isLoadingResponse;
}

// Show loading animation
function showLoadingAnimation() {
    const loadingDiv = document.createElement('div');
    loadingDiv.className = 'loading-message';
    loadingDiv.id = 'loading-animation';
    
    loadingDiv.innerHTML = `
        <div class="loading-avatar">
            <i class="fas fa-robot"></i>
        </div>
        <div class="loading-bubble">
            <div class="loading-dots">
                <div class="loading-dot"></div>
                <div class="loading-dot"></div>
                <div class="loading-dot"></div>
            </div>
        </div>
    `;
    
    elements.chatMessages.appendChild(loadingDiv);
    elements.chatMessages.scrollTop = elements.chatMessages.scrollHeight;
}

// Hide loading animation
function hideLoadingAnimation() {
    const loadingDiv = document.getElementById('loading-animation');
    if (loadingDiv) {
        loadingDiv.remove();
    }
}

// Send message
async function sendMessage() {
    const message = elements.messageInput.value.trim();
    
    if (!message || !currentSessionId || isLoadingResponse) {
        return;
    }

    // Add user message to chat
    addMessageToChat('user', message);
    elements.messageInput.value = '';
    handleMessageInput();

    // Show loading animation
    isLoadingResponse = true;
    showLoadingAnimation();
    elements.sendBtn.disabled = true;
    elements.voiceRecordBtn.disabled = true;

    // Prepare form data
    const formData = new FormData();
    formData.append('session_id', currentSessionId);
    formData.append('message', message);
    formData.append('global_context', 'false');

    // Add selected document numbers if any
    if (selectedDocuments.length > 0) {
        const documentNumbers = selectedDocuments.map(doc => doc.number);
        formData.append('document_numbers', JSON.stringify(documentNumbers));
    }

    // Send message to server
    try {
        const response = await fetch('/chat', {
            method: 'POST',
            body: formData
        });

        const result = await response.json();

        // Hide loading animation
        hideLoadingAnimation();
        isLoadingResponse = false;
        elements.sendBtn.disabled = false;
        elements.voiceRecordBtn.disabled = false;
        handleMessageInput();

        if (response.ok) {
            addMessageToChat('assistant', result.response, result.audio_response);
            
            // Update session title based on first message if this is the first message
            if (message.length > 0 && message.length <= 50) {
                updateSessionTitle(message);
            }
        } else {
            addMessageToChat('assistant', `Error: ${result.error}`, null, true);
        }
    } catch (error) {
        hideLoadingAnimation();
        isLoadingResponse = false;
        elements.sendBtn.disabled = false;
        elements.voiceRecordBtn.disabled = false;
        handleMessageInput();
        addMessageToChat('assistant', 'Error: Failed to send message', null, true);
    }
}

// Update session title based on first message
async function updateSessionTitle(firstMessage) {
    if (!currentSessionId) return;
    
    try {
        const response = await fetch(`/session/${currentSessionId}/title`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                title: `Chat: ${firstMessage.substring(0, 30)}${firstMessage.length > 30 ? '...' : ''}`
            })
        });
        
        if (response.ok) {
            // Refresh chat list to show updated title
            loadUserChats();
        }
    } catch (error) {
        console.error('Failed to update session title:', error);
    }
}

// Add message to chat display
function addMessageToChat(role, content, audioUrl = null, isError = false) {
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${role}-message`;
    
    // Create avatar
    const avatarDiv = document.createElement('div');
    avatarDiv.className = `message-avatar ${role === 'user' ? 'user-avatar-message' : 'bot-avatar-message'}`;
    
    if (role === 'user') {
        const userInitial = currentUserId ? currentUserId.charAt(0).toUpperCase() : 'U';
        avatarDiv.textContent = userInitial;
    } else {
        avatarDiv.innerHTML = '<i class="fas fa-robot"></i>';
    }
    
    // Create message content container
    const contentDiv = document.createElement('div');
    contentDiv.className = 'message-content';
    
    // Create message bubble
    const bubbleDiv = document.createElement('div');
    bubbleDiv.className = 'message-bubble';
    
    if (isError) {
        bubbleDiv.style.color = '#e74c3c';
    }

    // Format content properly for assistant messages
    if (role === 'assistant') {
        bubbleDiv.innerHTML = formatHTMLContent(content);
    } else {
        bubbleDiv.textContent = content;
    }
    
    // Create time stamp
    const timeDiv = document.createElement('div');
    timeDiv.className = 'message-time';
    timeDiv.textContent = formatTime(new Date());

    // Assemble message
    contentDiv.appendChild(bubbleDiv);
    contentDiv.appendChild(timeDiv);
    
    messageDiv.appendChild(avatarDiv);
    messageDiv.appendChild(contentDiv);

    if (audioUrl) {
        const audioElement = document.createElement('audio');
        audioElement.controls = true;
        audioElement.src = audioUrl;
        audioElement.style.marginTop = '10px';
        contentDiv.appendChild(audioElement);
    }

    elements.chatMessages.appendChild(messageDiv);
    elements.chatMessages.scrollTop = elements.chatMessages.scrollHeight;
}

// Format HTML content properly
function formatHTMLContent(content) {
    // Clean up markdown-style formatting
    let formattedContent = content
        // Remove excessive markdown headers
        .replace(/^#{1,6}\s+/gm, '')
        .replace(/\n#{1,6}\s+/g, '\n')
        // Clean up bold formatting
        .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
        .replace(/__(.*?)__/g, '<strong>$1</strong>')
        // Clean up italic formatting
        .replace(/\*(.*?)\*/g, '<em>$1</em>')
        .replace(/_(.*?)_/g, '<em>$1</em>')
        // Clean up code formatting
        .replace(/`(.*?)`/g, '<code>$1</code>')
        // Clean up list formatting
        .replace(/^\s*[-*+]\s+/gm, '• ')
        .replace(/^\s*\d+\.\s+/gm, (match) => {
            const num = match.replace(/\D/g, '');
            return `${num}. `;
        })
        // Clean up paragraph breaks
        .replace(/\n\n+/g, '\n\n')
        // Convert line breaks to proper HTML
        .replace(/\n/g, '<br>');

    // Wrap in paragraphs if needed
    if (!formattedContent.includes('<br>') && !formattedContent.includes('<strong>') && !formattedContent.includes('<em>')) {
        formattedContent = `<p>${formattedContent}</p>`;
    }

    return formattedContent;
}

// Display chat messages
function displayChatMessages(messages) {
    elements.chatMessages.innerHTML = '';
    
    if (messages.length === 0) {
        elements.chatMessages.innerHTML = `
            <div class="welcome-message">
                <div class="logo-large">
                    <img src="/static/igt.png" alt="IGT Solutions" class="logo-image-large">
                </div>
                <h4>Welcome to IGT Solutions AI Chatbot!</h4>
                <p>Start chatting about your documents.</p>
            </div>
        `;
        return;
    }

    messages.forEach(msg => {
        addMessageToChat(msg.role, msg.content);
    });
}

// Toggle voice recording
async function toggleVoiceRecording() {
    if (!currentSessionId || isLoadingResponse) {
        showNotification('Please start a chat session first', 'error');
        return;
    }

    if (!isRecording) {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            mediaRecorder = new MediaRecorder(stream);
            audioChunks = [];
            
            mediaRecorder.ondataavailable = (e) => {
                audioChunks.push(e.data);
            };
            
            mediaRecorder.onstop = () => {
                stream.getTracks().forEach(track => track.stop());
                sendVoiceMessage();
            };

            mediaRecorder.start();
            isRecording = true;
            elements.voiceRecordBtn.classList.add('recording');
            elements.recordingStatus.textContent = 'Recording... Click to stop';
        } catch (error) {
            showNotification('Error accessing microphone', 'error');
        }
    } else {
        mediaRecorder.stop();
        isRecording = false;
        elements.voiceRecordBtn.classList.remove('recording');
        elements.recordingStatus.textContent = 'Processing audio...';
    }
}

// Send voice message
async function sendVoiceMessage() {
    if (audioChunks.length === 0) {
        elements.recordingStatus.textContent = '';
        return;
    }

    const audioBlob = new Blob(audioChunks, { type: 'audio/wav' });
    const formData = new FormData();
    formData.append('session_id', currentSessionId);
    formData.append('audio', audioBlob, 'question.wav');
    formData.append('global_context', 'false');

    if (selectedDocuments.length > 0) {
        const documentNumbers = selectedDocuments.map(doc => doc.number);
        formData.append('document_numbers', JSON.stringify(documentNumbers));
    }

    // Show loading animation
    isLoadingResponse = true;
    showLoadingAnimation();
    elements.sendBtn.disabled = true;
    elements.voiceRecordBtn.disabled = true;

    try {
        const response = await fetch('/chat', {
            method: 'POST',
            body: formData
        });

        const result = await response.json();

        // Hide loading animation
        hideLoadingAnimation();
        isLoadingResponse = false;
        elements.sendBtn.disabled = false;
        elements.voiceRecordBtn.disabled = false;
        handleMessageInput();

        if (response.ok) {
            // Display the transcribed text instead of "[Voice Message]"
            const transcribedText = result.transcription || 'Voice message transcribed';
            addMessageToChat('user', transcribedText);
            addMessageToChat('assistant', result.response, result.audio_response);
        } else {
            addMessageToChat('assistant', `Error: ${result.error}`, null, true);
        }
    } catch (error) {
        hideLoadingAnimation();
        isLoadingResponse = false;
        elements.sendBtn.disabled = false;
        elements.voiceRecordBtn.disabled = false;
        handleMessageInput();
        addMessageToChat('assistant', 'Error: Failed to process voice message', null, true);
    } finally {
        elements.recordingStatus.textContent = '';
        audioChunks = [];
    }
}

// Start new chat
function startNewChat() {
    currentSessionId = null;
    selectedDocuments = [];
    clearDocumentSelection();
    
    elements.chatMessages.innerHTML = `
        <div class="welcome-message">
            <div class="logo-large">
                <img src="/static/igt.png" alt="IGT Solutions" class="logo-image-large">
            </div>
            <h4>Welcome to IGT Solutions AI Chatbot!</h4>
            <p>Select documents from the right panel and start chatting. I can help you understand and discuss the content of your documents.</p>
        </div>
    `;
    
    showNotification('Started new chat session', 'success');
}

// Setup auto-resize for textarea
function setupAutoResize() {
    elements.messageInput.addEventListener('input', function() {
        this.style.height = 'auto';
        this.style.height = Math.min(this.scrollHeight, 100) + 'px';
    });
}

// Utility functions
function formatDate(dateString) {
    const date = new Date(dateString);
    const now = new Date();
    const diffInHours = (now - date) / (1000 * 60 * 60);

    if (diffInHours < 24) {
        return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } else if (diffInHours < 168) { // 7 days
        return date.toLocaleDateString([], { weekday: 'short' });
    } else {
        return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
    }
}

function formatTime(date) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function showNotification(message, type = 'info') {
    // Create notification element
    const notification = document.createElement('div');
    notification.className = `notification ${type}`;
    notification.textContent = message;
    notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        padding: 12px 20px;
        border-radius: 6px;
        color: white;
        font-weight: 500;
        z-index: 10000;
        transform: translateX(100%);
        transition: transform 0.3s ease;
        max-width: 300px;
    `;

    // Set background color based on type
    switch (type) {
        case 'success':
            notification.style.background = '#27ae60';
            break;
        case 'error':
            notification.style.background = '#e74c3c';
            break;
        case 'warning':
            notification.style.background = '#f39c12';
            break;
        default:
            notification.style.background = '#3498db';
    }

    document.body.appendChild(notification);

    // Animate in
    setTimeout(() => {
        notification.style.transform = 'translateX(0)';
    }, 100);

    // Remove after 3 seconds
    setTimeout(() => {
        notification.style.transform = 'translateX(100%)';
        setTimeout(() => {
            document.body.removeChild(notification);
        }, 300);
    }, 3000);
}