// ============ CONFIGURATION ============
// Update these values with your own API configuration
const CONFIG = {
    // Your Supabase project URL (if using the edge function)
    SUPABASE_URL: 'https://iktevylzreoegulmrfob.supabase.co',
    
    // Your Supabase anon key (if using the edge function)
    SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlrdGV2eWx6cmVvZWd1bG1yZm9iIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjE4MjgyMjgsImV4cCI6MjA3NzQwNDIyOH0.fWD-5HfjAeRtfuPkjIZ3GJ07oi40S4a23OusvI6SiNQ',
    
    // Alternatively, use your own AI API endpoint
    AI_ENDPOINT: 'https://generativelanguage.googleapis.com',
    AI_API_KEY: 'AIzaSyCqEOm-9ceR2RBGVnidPgSbwZQYmH9oct4'
};

// ============ STATE ============
let player = null;
let videoId = null;
let timestamps = [];
let aiResponses = [];

// ============ DOM ELEMENTS ============
const videoUrlInput = document.getElementById('video-url');
const loadVideoBtn = document.getElementById('load-video-btn');
const playerContainer = document.getElementById('player-container');
const captureBtn = document.getElementById('capture-btn');
const exportPdfBtn = document.getElementById('export-pdf-btn');
const pdfTitleInput = document.getElementById('pdf-title');
const timestampsContainer = document.getElementById('timestamps-container');
const chatMessages = document.getElementById('chat-messages');
const chatInput = document.getElementById('chat-input');
const sendBtn = document.getElementById('send-btn');
const aiHistoryCard = document.getElementById('ai-history-card');
const aiHistoryContainer = document.getElementById('ai-history-container');

// ============ YOUTUBE PLAYER ============
// Load YouTube IFrame API
const tag = document.createElement('script');
tag.src = 'https://www.youtube.com/iframe_api';
const firstScriptTag = document.getElementsByTagName('script')[0];
firstScriptTag.parentNode.insertBefore(tag, firstScriptTag);

// This function is called by YouTube API when ready
window.onYouTubeIframeAPIReady = function() {
    console.log('YouTube API ready');
};

loadVideoBtn.addEventListener('click', loadVideo);
videoUrlInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') loadVideo();
});

function loadVideo() {
    const url = videoUrlInput.value.trim();
    const match = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([^&\s]+)/);
    
    if (!match) {
        alert('Please enter a valid YouTube URL');
        return;
    }
    
    videoId = match[1];
    playerContainer.style.display = 'block';
    
    if (player) {
        player.loadVideoById(videoId);
    } else {
        player = new YT.Player('player', {
            height: '100%',
            width: '100%',
            videoId: videoId,
            playerVars: {
                'playsinline': 1
            }
        });
    }
    
    captureBtn.disabled = false;
    updateExportButton();
}

// ============ TIMESTAMP CAPTURE ============
captureBtn.addEventListener('click', captureTimestamp);

function captureTimestamp() {
    if (!videoId || !player || !player.getCurrentTime) {
        showToast('Video not loaded', 'error');
        return;
    }
    
    const currentTime = Math.floor(player.getCurrentTime());
    const minutes = Math.floor(currentTime / 60);
    const seconds = currentTime % 60;
    const timestamp = `${minutes}:${seconds.toString().padStart(2, '0')}`;
    
    const newTimestamp = {
        id: Date.now().toString(),
        timestamp,
        note: '',
        videoTime: currentTime
    };
    
    timestamps.push(newTimestamp);
    renderTimestamps();
    updateExportButton();
    showToast('Timestamp captured!', 'success');
}

function renderTimestamps() {
    if (timestamps.length === 0) {
        timestampsContainer.innerHTML = '<p class="empty-state">No timestamps captured yet. Click "Capture" to save a moment.</p>';
        return;
    }
    
    timestampsContainer.innerHTML = timestamps.map((ts, index) => `
        <div class="timestamp-item">
            <div class="timestamp-header">
                <a class="timestamp-link" onclick="seekToTimestamp('${ts.videoTime}')">${index + 1}. Timestamp: ${ts.timestamp}</a>
                <button class="btn-delete" onclick="deleteTimestamp('${ts.id}')">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M3 6h18"></path>
                        <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"></path>
                        <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"></path>
                    </svg>
                </button>
            </div>
            <textarea class="timestamp-note" placeholder="Add notes for this timestamp..." onchange="updateNote('${ts.id}', this.value)">${ts.note}</textarea>
        </div>
    `).join('');
}

function deleteTimestamp(id) {
    timestamps = timestamps.filter(t => t.id !== id);
    renderTimestamps();
    updateExportButton();
    showToast('Timestamp deleted', 'success');
}

function updateNote(id, note) {
    const timestamp = timestamps.find(t => t.id === id);
    if (timestamp) {
        timestamp.note = note;
    }
}

function seekToTimestamp(videoTime) {
    if (!videoId) return;
    const url = `https://www.youtube.com/watch?v=${videoId}&t=${videoTime}s`;
    window.open(url, '_blank');
}

// ============ AI CHAT ============
chatInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter' && !sendBtn.disabled) {
        sendMessage();
    }
});

chatInput.addEventListener('input', () => {
    sendBtn.disabled = !chatInput.value.trim();
});

sendBtn.addEventListener('click', sendMessage);

async function sendMessage() {
    const message = chatInput.value.trim();
    if (!message) return;
    
    addChatMessage('user', message);
    chatInput.value = '';
    sendBtn.disabled = true;
    
    addChatMessage('assistant', 'Thinking...', true);
    
    try {
        // Using Supabase Edge Function
        const response = await fetch(`${CONFIG.SUPABASE_URL}/functions/v1/chat`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${CONFIG.SUPABASE_ANON_KEY}`
            },
            body: JSON.stringify({
                message: message,
                videoId: videoId
            })
        });
        
        // Remove "Thinking..." message
        const messages = chatMessages.querySelectorAll('.message');
        messages[messages.length - 1].remove();
        
        if (!response.ok) {
            throw new Error('Failed to get AI response');
        }
        
        const data = await response.json();
        const aiResponse = data.response || "I couldn't generate a response. Please try again.";
        
        addChatMessage('assistant', aiResponse);
        
        // Add to AI responses history
        const timestamp = new Date().toLocaleTimeString();
        aiResponses.push({
            id: Date.now().toString(),
            question: message,
            answer: aiResponse,
            timestamp
        });
        
        renderAIHistory();
        updateExportButton();
        
    } catch (error) {
        console.error('Error:', error);
        
        // Remove "Thinking..." message
        const messages = chatMessages.querySelectorAll('.message');
        messages[messages.length - 1].remove();
        
        addChatMessage('assistant', 'Sorry, I encountered an error. Please try again.');
        showToast('Failed to get AI response', 'error');
    }
}

function addChatMessage(role, content, isLoading = false) {
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${role}`;
    
    const iconSvg = role === 'assistant' 
        ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 8V4H8"></path><rect width="16" height="12" x="4" y="8" rx="2"></rect><path d="M2 14h2"></path><path d="M20 14h2"></path><path d="M15 13v2"></path><path d="M9 13v2"></path></svg>'
        : '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>';
    
    messageDiv.innerHTML = `
        <div class="message-icon">${iconSvg}</div>
        <div class="message-content">${content}</div>
    `;
    
    chatMessages.appendChild(messageDiv);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

function renderAIHistory() {
    if (aiResponses.length === 0) {
        aiHistoryCard.style.display = 'none';
        return;
    }
    
    aiHistoryCard.style.display = 'block';
    
    aiHistoryContainer.innerHTML = aiResponses.map(response => `
        <div class="ai-response-item">
            <p class="ai-question">Q: ${response.question}</p>
            <p class="ai-answer">A: ${response.answer}</p>
            <span class="ai-timestamp">${response.timestamp}</span>
        </div>
    `).join('');
}

// ============ PDF EXPORT ============
exportPdfBtn.addEventListener('click', generatePDF);

function updateExportButton() {
    exportPdfBtn.disabled = timestamps.length === 0 && aiResponses.length === 0;
}

function generatePDF() {
    if (timestamps.length === 0 && aiResponses.length === 0) {
        showToast('No timestamps or AI responses to export', 'error');
        return;
    }
    
    showToast('Generating PDF...', 'loading');
    
    setTimeout(() => {
        try {
            const { jsPDF } = window.jspdf;
            const pdf = new jsPDF();
            
            // Title
            pdf.setFontSize(20);
            const title = pdfTitleInput.value || 'Study Notes';
            const pageWidth = pdf.internal.pageSize.getWidth();
            const titleWidth = pdf.getTextWidth(title);
            const titleX = (pageWidth - titleWidth) / 2;
            pdf.text(title, titleX, 20);
            
            // Video URL
            pdf.setFontSize(12);
            pdf.text(`Video: https://youtube.com/watch?v=${videoId}`, 20, 35);
            
            let yPosition = 50;
            
            // Add timestamps
            if (timestamps.length > 0) {
                for (let index = 0; index < timestamps.length; index++) {
                    const ts = timestamps[index];
                    
                    if (yPosition > 260) {
                        pdf.addPage();
                        yPosition = 20;
                    }
                    
                    // Clickable timestamp
                    pdf.setFontSize(12);
                    pdf.setTextColor(0, 102, 204);
                    const timestampText = `${index + 1}. Timestamp: ${ts.timestamp}`;
                    pdf.textWithLink(timestampText, 20, yPosition, {
                        url: `https://www.youtube.com/watch?v=${videoId}&t=${ts.videoTime}s`
                    });
                    
                    // Note
                    pdf.setTextColor(0, 0, 0);
                    pdf.setFontSize(10);
                    const noteText = ts.note || 'No notes added';
                    const splitNote = pdf.splitTextToSize(`Note: ${noteText}`, 170);
                    pdf.text(splitNote, 20, yPosition + 7);
                    
                    yPosition += 10 + (splitNote.length * 5);
                }
            }
            
            // Add AI Q&A
            if (aiResponses.length > 0) {
                if (yPosition > 250) {
                    pdf.addPage();
                    yPosition = 20;
                }
                
                pdf.setFontSize(16);
                pdf.setTextColor(0, 102, 204);
                pdf.text('AI Study Assistant Q&A', 20, yPosition);
                yPosition += 8;
                
                pdf.setTextColor(0, 0, 0);
                
                for (let index = 0; index < aiResponses.length; index++) {
                    const qa = aiResponses[index];
                    
                    if (yPosition > 250) {
                        pdf.addPage();
                        yPosition = 20;
                    }
                    
                    // Question
                    pdf.setFontSize(11);
                    pdf.setTextColor(0, 102, 204);
                    const questionText = `Q${index + 1}: ${qa.question}`;
                    const splitQuestion = pdf.splitTextToSize(questionText, 170);
                    pdf.text(splitQuestion, 20, yPosition);
                    yPosition += splitQuestion.length * 5 + 2;
                    
                    // Answer
                    pdf.setFontSize(10);
                    pdf.setTextColor(0, 0, 0);
                    const answerText = `A: ${qa.answer}`;
                    const splitAnswer = pdf.splitTextToSize(answerText, 170);
                    pdf.text(splitAnswer, 20, yPosition);
                    yPosition += splitAnswer.length * 5 + 10;
                }
            }
            
            pdf.save(`youtube-notes-${Date.now()}.pdf`);
            showToast('PDF downloaded successfully!', 'success');
        } catch (error) {
            console.error('PDF generation error:', error);
            showToast('Failed to generate PDF', 'error');
        }
    }, 500);
}

// ============ TOAST NOTIFICATIONS ============
function showToast(message, type = 'info') {
    // Simple alert for now - you can replace with a custom toast UI
    if (type === 'error') {
        alert('Error: ' + message);
    } else if (type === 'loading') {
        console.log('Loading: ' + message);
    } else {
        console.log(message);
    }
}

// Make functions global for onclick handlers
window.deleteTimestamp = deleteTimestamp;
window.updateNote = updateNote;
window.seekToTimestamp = seekToTimestamp;
