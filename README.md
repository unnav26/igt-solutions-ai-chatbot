# IGT Solutions AI Document Chatbot

A sophisticated AI-powered chatbot that allows users to upload documents, ask questions, and receive intelligent responses based on document content. Features include voice input/output, document management, and conversation history.

## 🚀 Features

- **Document Upload & Processing**: Support for PDF and DOCX files
- **AI-Powered Chat**: Uses AI21's Jamba-Large model for intelligent responses
- **Voice Interface**: Speech-to-Text and Text-to-Speech capabilities
- **Document Context**: Chat responses based on uploaded document content
- **Session Management**: Save and load previous conversations
- **User Management**: Multi-user support with session history
- **Modern UI**: Three-column layout with responsive design
- **Real-time Transcription**: Voice messages display transcribed text

## 🛠️ Technology Stack

### Backend
- **Flask**: Python web framework
- **MongoDB**: Document and conversation storage
- **AI21**: Jamba-Large language model
- **SentenceTransformer**: Document embedding generation
- **Whisper**: Speech-to-Text processing
- **gTTS**: Text-to-Speech synthesis
- **PyPDF2/docx**: Document text extraction

### Frontend
- **HTML5**: Semantic markup
- **CSS3**: Modern styling with Flexbox/Grid
- **JavaScript (ES6+)**: Dynamic interactions
- **MediaRecorder API**: Voice recording
- **Web Audio API**: Audio playback

## 📋 Prerequisites

- Python 3.8+
- MongoDB
- FFmpeg (for audio processing)
- AI21 API key

## 🚀 Installation

1. **Clone the repository**
   ```bash
   git clone <your-repo-url>
   cd internprojwfrontend
   ```

2. **Install Python dependencies**
   ```bash
   pip install -r requirements.txt
   ```

3. **Set up MongoDB**
   - Install MongoDB on your system
   - Start MongoDB service
   - Create a database for the application

4. **Configure environment variables**
   ```bash
   # Create a .env file with your API keys
   AI21_API_KEY=your_ai21_api_key_here
   MONGODB_URI=your_mongodb_connection_string
   ```

5. **Install FFmpeg**
   - Windows: Download from https://ffmpeg.org/download.html
   - macOS: `brew install ffmpeg`
   - Linux: `sudo apt install ffmpeg`

## 🎯 Usage

1. **Start the application**
   ```bash
   python chat21july.py
   ```

2. **Access the application**
   - Open your browser and go to `http://localhost:5000`

3. **Upload documents**
   - Use the document upload section to add PDF or DOCX files
   - Documents are automatically processed and indexed

4. **Start chatting**
   - Enter your username to load previous sessions
   - Select documents from the right panel
   - Type messages or use voice input
   - Receive AI-powered responses based on document content

## 📁 Project Structure

```
internprojwfrontend/
├── chat21july.py          # Main Flask application
├── templates/
│   └── index.html         # Main HTML template
├── static/
│   ├── styles.css         # CSS styling
│   ├── script.js          # Frontend JavaScript
│   └── igt.png           # IGT Solutions logo
├── Uploads/               # Document upload storage
├── Responses/             # Audio response storage
├── requirements.txt       # Python dependencies
├── .gitignore            # Git ignore rules
└── README.md             # This file
```

## 🔧 Configuration

### MongoDB Setup
The application uses MongoDB to store:
- Document metadata and embeddings
- Conversation history
- User sessions

### AI21 Configuration
- Sign up for AI21 API access
- Add your API key to environment variables
- The application uses the Jamba-Large model

### Audio Processing
- FFmpeg is required for audio file processing
- Supported formats: WAV, MP3
- Voice recording uses Web Audio API

## 🎨 UI Features

### Three-Column Layout
- **Left Sidebar**: Chat history and user management
- **Center**: Main chat interface with voice input
- **Right Sidebar**: Document selection and management

### Voice Interface
- Click microphone icon to start recording
- Transcribed text appears in chat
- AI responses include audio playback

### Document Management
- Upload PDF and DOCX files
- Select documents for context-aware responses
- Document metadata displayed with checkboxes

## 🔒 Security Considerations

- API keys stored in environment variables
- File upload validation and sanitization
- Session-based user management
- Secure file handling

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📝 License

This project is licensed under the MIT License - see the LICENSE file for details.

## 🆘 Support

For support and questions:
- Create an issue in the GitHub repository
- Contact the development team

## 🎯 Roadmap

- [ ] Multi-language support
- [ ] Advanced document search
- [ ] Export conversation history
- [ ] Mobile app version
- [ ] Advanced analytics dashboard
- [ ] Integration with more document formats

---

**Developed for IGT Solutions** 🚀 