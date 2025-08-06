from flask import Flask, request, jsonify, send_file, render_template
import os
import sys
from dotenv import load_dotenv
from ai21 import AI21Client
from ai21.models.chat import ChatMessage
from datetime import datetime
import PyPDF2
from docx import Document
from sentence_transformers import SentenceTransformer
from pymongo import MongoClient
import json
import uuid
from werkzeug.utils import secure_filename
from flask_cors import CORS
from langchain.text_splitter import RecursiveCharacterTextSplitter
from transformers import AutoProcessor, AutoModelForSpeechSeq2Seq
import torch
import soundfile as sf
import librosa
from gtts import gTTS
import numpy as np
from pydub import AudioSegment
from pydub.utils import which

AudioSegment.converter = which("ffmpeg") or r"C:\Users\Unnav Sharma\Downloads\ffmpeg-master-latest-win64-gpl-shared\ffmpeg-master-latest-win64-gpl-shared\bin\ffmpeg.exe"
AudioSegment.ffprobe = which("ffprobe") or r"C:\Users\Unnav Sharma\Downloads\ffmpeg-master-latest-win64-gpl-shared\ffmpeg-master-latest-win64-gpl-shared\bin\ffprobe.exe"



os.environ["HF_HUB_DISABLE_SYMLINKS_WARNING"] = "1"
load_dotenv()

app = Flask(__name__)
CORS(app)

UPLOAD_FOLDER = 'Uploads'
RESPONSE_FOLDER = 'Responses'
ALLOWED_EXTENSIONS = {'pdf', 'docx', 'wav', 'mp3'}
MAX_CONTENT_LENGTH = 16 * 1024 * 1024

app.config['UPLOAD_FOLDER'] = UPLOAD_FOLDER
app.config['RESPONSE_FOLDER'] = RESPONSE_FOLDER
app.config['MAX_CONTENT_LENGTH'] = MAX_CONTENT_LENGTH
os.makedirs(UPLOAD_FOLDER, exist_ok=True)
os.makedirs(RESPONSE_FOLDER, exist_ok=True)

ai21_api_key = os.getenv('AI21_API_KEY')
mongo_uri = os.getenv('MONGO_URI')

if not ai21_api_key or not mongo_uri:
    print("Missing API key or Mongo URI")
    sys.exit(1)

ai21_client = AI21Client(api_key=ai21_api_key)
embedding_model = SentenceTransformer('all-MiniLM-L6-v2')
mongo_client = MongoClient(mongo_uri, tls=True, tlsAllowInvalidCertificates=True)
mongo_client.admin.command('ping')
db = mongo_client['chatbot_db']
document_collection = db['document_collection']
conversations_collection = db['conversations']
document_metadata_collection = db['document_metadata']

# Initialize Hugging Face Whisper model for Speech-to-Text
asr_processor = AutoProcessor.from_pretrained("openai/whisper-tiny")
asr_model = AutoModelForSpeechSeq2Seq.from_pretrained("openai/whisper-tiny")

try:
    document_metadata_collection.create_index("document_name", unique=True)
except pymongo.errors.DuplicateKeyError as e:
    print(f"DuplicateKeyError: {e}. Please remove duplicate documents in document_metadata_collection.")
    sys.exit(1)
except pymongo.errors.OperationFailure as e:
    print(f"OperationFailure: {e}. Index creation failed.")
    sys.exit(1)

def allowed_file(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS

def extract_text_from_file(file_path):
    if file_path.endswith('.pdf'):
        with open(file_path, 'rb') as file:
            reader = PyPDF2.PdfReader(file)
            return "".join(page.extract_text() or "" for page in reader.pages)
    elif file_path.endswith('.docx'):
        doc = Document(file_path)
        return "\n".join(para.text for para in doc.paragraphs)
    return None

def split_text(text, chunk_size=2000, chunk_overlap=100):
    splitter = RecursiveCharacterTextSplitter(chunk_size=chunk_size, chunk_overlap=chunk_overlap, length_function=len)
    return splitter.split_text(text)

def store_document_in_mongodb(file_path, document_id, document_name):
    text = extract_text_from_file(file_path)
    if not text:
        return False
    
    last_doc = document_metadata_collection.find_one(sort=[("document_number", -1)])
    document_number = last_doc["document_number"] + 1 if last_doc and "document_number" in last_doc else 1
    
    chunks = split_text(text)
    embeddings = embedding_model.encode(chunks, convert_to_tensor=False).tolist()
    document_collection.delete_many({"document_id": document_id})
    for i, (chunk, embedding) in enumerate(zip(chunks, embeddings)):
        doc_id = f"{document_id}_chunk_{i}"
        document_collection.insert_one(
            {"_id": doc_id, "document_id": document_id, "chunk_id": i, "text": chunk, "embedding": embedding})
    
    document_metadata_collection.replace_one({"document_id": document_id}, {
        "document_id": document_id,
        "document_name": document_name,
        "file_path": file_path,
        "upload_timestamp": datetime.now().isoformat(),
        "chunk_count": len(chunks),
        "document_number": document_number
    }, upsert=True)
    return True

def speech_to_text(audio_file_path):
    try:
        from pydub import AudioSegment
        from pydub.utils import which

        # Explicitly set ffmpeg path
        AudioSegment.converter = which("ffmpeg") or r"C:\Users\Unnav Sharma\Downloads\ffmpeg-master-latest-win64-gpl-shared\ffmpeg-master-latest-win64-gpl-shared\bin\ffmpeg.exe"
        AudioSegment.ffprobe = which("ffprobe") or r"C:\Users\Unnav Sharma\Downloads\ffmpeg-master-latest-win64-gpl-shared\ffmpeg-master-latest-win64-gpl-shared\bin\ffprobe.exe"

        # Load and convert audio to mono, 16kHz
        print(f"[STT] Loading audio file: {audio_file_path}")
        audio_segment = AudioSegment.from_file(audio_file_path)
        print(f"[STT] Original format: {audio_segment.frame_rate}Hz, {audio_segment.channels} channel(s), duration: {len(audio_segment)/1000:.2f}s")

        audio_segment = audio_segment.set_channels(1).set_frame_rate(16000)

        # Export to WAV for Whisper
        wav_path = audio_file_path.rsplit('.', 1)[0] + "_converted.wav"
        audio_segment.export(wav_path, format="wav")
        print(f"[STT] Exported to WAV: {wav_path}")

        # Load WAV as numpy array
        audio_data, _ = librosa.load(wav_path, sr=16000)
        print(f"[STT] Loaded audio data shape: {audio_data.shape}")

        inputs = asr_processor(audio_data, sampling_rate=16000, return_tensors="pt")

        with torch.no_grad():
            outputs = asr_model.generate(**inputs)

        transcript = asr_processor.batch_decode(outputs, skip_special_tokens=True)[0]
        print(f"[STT] Transcription result: {transcript}")
        return transcript

    except Exception as e:
        print(f"[STT Error] {e}")
        return None

    

def text_to_speech(text, output_path):
    try:
        # Use gTTS for text-to-speech
        tts = gTTS(text=text, lang='en')
        tts.save(output_path)
        return True
    except Exception as e:
        print(f"TTS Error: {e}")
        return False

def query_mongodb(user_input, document_ids, top_k=10):
    query_embedding = embedding_model.encode([user_input], convert_to_tensor=False).tolist()[0]
    pipeline = [
        {"$vectorSearch": {
            "index": "vector_index",
            "path": "embedding",
            "queryVector": query_embedding,
            "numCandidates": 1000,
            "limit": top_k
        }},
        {"$match": {"document_id": {"$in": document_ids}}},
        {"$project": {"text": 1, "score": {"$meta": "vectorSearchScore"}, "document_id": 1}}
    ]
    results = list(document_collection.aggregate(pipeline))
    return " ".join([r["text"] for r in results if r.get("score", 0) > 0.2])

def initialize_session(session_id, user_id, document_ids):
    documents = list(document_metadata_collection.find({"document_id": {"$in": document_ids}}))
    doc_names = [doc["document_name"] for doc in documents]

    if len(doc_names) == 1:
        title = f"Chat about {doc_names[0]}"
    else:
        title = f"Chat about {len(doc_names)} documents"

    session_data = {
        "_id": session_id,
        "user_id": user_id,
        "document_ids": document_ids,
        "title": title,
        "created_at": datetime.now().isoformat(),
        "updated_at": datetime.now().isoformat(),
        "messages": [],
        "is_active": True
    }

    conversations_collection.insert_one(session_data)
    return session_data

def get_session_history(session_id):
    session = conversations_collection.find_one({"_id": session_id})
    if not session:
        return None, None

    history = []
    for msg in session["messages"]:
        history.append(ChatMessage(role=msg["role"], content=msg["content"]))

    return history, session

def save_message_to_session(session_id, role, content):
    conversations_collection.update_one(
        {"_id": session_id},
        {
            "$push": {"messages": {"role": role, "content": content, "timestamp": datetime.now().isoformat()}},
            "$set": {"updated_at": datetime.now().isoformat()}
        }
    )

@app.route('/', methods=['GET'])
def index():
    return render_template('index.html')

@app.route('/upload', methods=['POST'])
def upload_document():
    file = request.files.get('file')
    if not file or not allowed_file(file.filename):
        return jsonify({"error": "Invalid or missing file"}), 400

    filename = secure_filename(file.filename)
    document_name = filename.rsplit('.', 1)[0]

    existing_doc = document_metadata_collection.find_one({"document_name": document_name})
    if existing_doc:
        return jsonify(
            {"error": f"Document '{document_name}' already exists", "document_id": existing_doc["document_id"]}), 409

    document_id = str(uuid.uuid4())
    file_path = os.path.join(app.config['UPLOAD_FOLDER'], f"{document_id}_{filename}")
    file.save(file_path)

    if store_document_in_mongodb(file_path, document_id, document_name):
        return jsonify({
            "message": "Upload success",
            "document_id": document_id,
            "document_name": document_name,
            "document_number": document_metadata_collection.find_one({"document_id": document_id})["document_number"]
        }), 200
    return jsonify({"error": "Document processing failed"}), 500

@app.route('/session/new', methods=['POST'])
def generate_session_id():
    data = request.json
    user_id = data.get('user_id')
    document_ids = data.get('document_ids')

    if not user_id:
        return jsonify({"error": "Missing user_id"}), 400

    if not document_ids or not isinstance(document_ids, list):
        return jsonify({"error": "Missing or invalid document_ids"}), 400

    documents = list(document_metadata_collection.find({"document_id": {"$in": document_ids}}))
    if len(documents) != len(document_ids):
        return jsonify({"error": "One or more documents not found"}), 404

    session_id = str(uuid.uuid4())[:8]
    session_data = initialize_session(session_id, user_id, document_ids)

    return jsonify({
        "session_id": session_id,
        "message": "Session created successfully",
        "title": session_data["title"],
        "documents": [{"id": doc["document_id"], "name": doc["document_name"], "number": doc.get("document_number", None)} for doc in documents],
        "created_at": session_data["created_at"]
    }), 201

@app.route('/chat', methods=['POST'])
def chat():
    data = request.form if request.form else {}
    session_id = data.get('session_id')
    user_message = data.get('message')
    audio_file = request.files.get('audio') if request.files else None
    document_numbers = data.get('document_numbers', [])
    global_context = data.get('global_context', 'false').lower() == 'true'

    if not session_id:
        return jsonify({"error": "Missing session_id"}), 400

    if audio_file and allowed_file(audio_file.filename):
        audio_id = str(uuid.uuid4())
        audio_path = os.path.join(app.config['UPLOAD_FOLDER'], f"{audio_id}_{secure_filename(audio_file.filename)}")
        audio_file.save(audio_path)
        user_message = speech_to_text(audio_path)
        if not user_message:
            return jsonify({"error": "Failed to transcribe audio"}), 500
        transcription = user_message  # Store transcription for response
    elif not user_message:
        return jsonify({"error": "Missing message or audio input"}), 400
    else:
        transcription = None

    result = get_session_history(session_id)
    if not result[0] and not result[1]:
        return jsonify({"error": "Session not found. Please generate a new session ID first."}), 404

    history, session_data = result
    user_id = session_data["user_id"]

    if document_numbers:
        try:
            document_numbers = json.loads(document_numbers) if isinstance(document_numbers, str) else document_numbers
            if not isinstance(document_numbers, list):
                return jsonify({"error": "document_numbers must be a list"}), 400
        except json.JSONDecodeError:
            return jsonify({"error": "Invalid document_numbers format"}), 400

    if global_context:
        document_ids = [doc["document_id"] for doc in document_metadata_collection.find()]
    else:
        if not document_numbers:
            return jsonify({"error": "No document numbers provided and global_context is false"}), 400
        documents = list(document_metadata_collection.find({"document_number": {"$in": document_numbers}}))
        if len(documents) != len(document_numbers):
            return jsonify({"error": "One or more document numbers not found"}), 404
        document_ids = [doc["document_id"] for doc in documents]

    save_message_to_session(session_id, "user", user_message)

    context = query_mongodb(user_message, document_ids)
    if not context:
        response = "Sorry, I couldn't find relevant information in the selected documents to answer your question."
        save_message_to_session(session_id, "assistant", response)
        
        audio_response_id = str(uuid.uuid4())
        audio_response_path = os.path.join(app.config['RESPONSE_FOLDER'], f"{audio_response_id}_response.mp3")
        text_to_speech(response, audio_response_path)
        
        return jsonify({
            "response": response,
            "context_found": False,
            "session_id": session_id,
            "document_ids": document_ids,
            "audio_response": f"/audio/{audio_response_id}_response.mp3",
            "transcription": transcription
        }), 200

    context = context[:4000]
    system_prompt = f"You are a helpful assistant. Answer questions based on the provided document context.\n\nDocument context:\n{context}"

    ai_history = [ChatMessage(role="system", content=system_prompt)]
    recent_messages = history[-10:] if len(history) > 10 else history
    for msg in recent_messages:
        if msg.role != "system":
            ai_history.append(msg)
    ai_history.append(ChatMessage(role="user", content=user_message))

    try:
        response = ai21_client.chat.completions.create(
            model="jamba-large",
            messages=ai_history,
            max_tokens=500,
            temperature=0.7
        )
        reply = response.choices[0].message.content if response.choices else "Model returned no response"

        save_message_to_session(session_id, "assistant", reply)

        audio_response_id = str(uuid.uuid4())
        audio_response_path = os.path.join(app.config['RESPONSE_FOLDER'], f"{audio_response_id}_response.mp3")
        text_to_speech(reply, audio_response_path)

        return jsonify({
            "response": reply,
            "context_found": True,
            "session_id": session_id,
            "document_ids": document_ids,
            "audio_response": f"/audio/{audio_response_id}_response.mp3",
            "transcription": transcription
        }), 200

    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/audio/<filename>', methods=['GET'])
def serve_audio(filename):
    file_path = os.path.join(app.config['RESPONSE_FOLDER'], secure_filename(filename))
    if os.path.exists(file_path):
        return send_file(file_path, mimetype='audio/mpeg')
    return jsonify({"error": "Audio file not found"}), 404

@app.route('/documents', methods=['GET'])
def get_documents():
    documents = list(document_metadata_collection.find({}, {
        "document_id": 1,
        "document_name": 1,
        "document_number": 1,
        "upload_timestamp": 1
    }).sort("document_number", 1))
    
    return jsonify({
        "documents": [
            {
                "id": doc["document_id"],
                "name": doc["document_name"],
                "number": doc.get("document_number", None),
                "uploaded_at": doc["upload_timestamp"]
            } for doc in documents
        ]
    })

@app.route('/session/<session_id>', methods=['GET'])
def get_session(session_id):
    session = conversations_collection.find_one({"_id": session_id})
    if not session:
        return jsonify({"error": "Session not found"}), 404

    documents = list(document_metadata_collection.find({"document_id": {"$in": session["document_ids"]}}))

    return jsonify({
        "session_id": session_id,
        "title": session["title"],
        "user_id": session["user_id"],
        "created_at": session["created_at"],
        "updated_at": session["updated_at"],
        "documents": [{"id": doc["document_id"], "name": doc["document_name"], "number": doc.get("document_number", None)} for doc in documents],
        "messages": session["messages"],
        "is_active": session.get("is_active", True)
    })

@app.route('/sessions/<user_id>', methods=['GET'])
def get_user_sessions(user_id):
    sessions = list(conversations_collection.find(
        {"user_id": user_id, "is_active": True},
        {"messages": 0}
    ).sort("updated_at", -1))

    for session in sessions:
        documents = list(document_metadata_collection.find({"document_id": {"$in": session["document_ids"]}}))
        session["documents"] = [{"id": doc["document_id"], "name": doc["document_name"], "number": doc.get("document_number", None)} for doc in documents]
        session["message_count"] = conversations_collection.find_one({"_id": session["_id"]}, {"messages": {"$size": "$messages"}}).get("messages", 0)

    return jsonify({"sessions": sessions})

@app.route('/session/<session_id>/title', methods=['PUT'])
def update_session_title(session_id):
    data = request.json
    title = data.get('title')

    if not title:
        return jsonify({"error": "Missing title"}), 400

    result = conversations_collection.update_one(
        {"_id": session_id},
        {"$set": {"title": title, "updated_at": datetime.now().isoformat()}}
    )

    if result.matched_count == 0:
        return jsonify({"error": "Session not found"}), 404

    return jsonify({"message": "Title updated successfully"})

@app.route('/session/<session_id>', methods=['DELETE'])
def delete_session(session_id):
    result = conversations_collection.update_one(
        {"_id": session_id},
        {"$set": {"is_active": False, "updated_at": datetime.now().isoformat()}}
    )

    if result.matched_count == 0:
        return jsonify({"error": "Session not found"}), 404

    return jsonify({"message": "Session deleted successfully"})

if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5000)