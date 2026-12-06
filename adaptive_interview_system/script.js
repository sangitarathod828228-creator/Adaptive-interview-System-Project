'use strict';

const $ = (id) => document.getElementById(id);

const pages = ['home', 'study', 'research', 'assessment', 'dashboard'];

const stageNames = [
    'MCQ round',
    'Written answers',
    'Technical reasoning',
    'Speaking mock interview',
    'Trap questions'
];

const stageMarks = [20, 25, 25, 20, 10];

let notes = localStorage.getItem('preppilot_notes') || '';
let currentStage = 0;
let currentQuestion = 0;
let locked = false;
let results = [];
let sessionQuestions = [];
let recognition = null;
let cameraStream = null;
let finalTranscript = '';
let isListening = false;
let selectedMentor = 'ace';


const mentorProfiles = {
    ace: {
        name: 'Ace',
        personality: 'serious',
        pitch: 0.78,
        rate: 0.88,
        voiceHints: ['male', 'david', 'daniel', 'james'],
        welcome: 'Welcome. Let us begin your technical interview. Stay focused and explain your answers clearly.'
    },

    milo: {
        name: 'Milo',
        personality: 'friendly',
        pitch: 1.12,
        rate: 0.98,
        voiceHints: ['male', 'mark', 'guy', 'thomas'],
        welcome: 'Hey! Welcome to your practice interview. Relax, do your best, and remember that learning is what matters!'
    },

    nova: {
        name: 'Nova',
        personality: 'supportive',
        pitch: 1.18,
        rate: 0.92,
        voiceHints: ['female', 'zira', 'samantha', 'karen'],
        welcome: 'Hello! I am Nova. I am here to help you practise. Take your time and express your thoughts confidently.'
    }
};
function selectMentor(mentor) {
    if (!mentorProfiles[mentor]) return;

    selectedMentor = mentor;

    document.querySelectorAll('.mentor-card').forEach(card => {
        card.classList.toggle(
            'selected',
            card.dataset.mentor === mentor
        );
    });

    console.log('Selected mentor:', mentorProfiles[mentor].name);
}

const defaultQuestions = [
    {
        type: 'mcq',
        topic: 'Core concepts',
        q: 'Which option best describes the main purpose of a database management system (DBMS)?',
        options: [
            'To design the physical parts of a computer',
            'To organise, store, retrieve, and manage data',
            'To translate every program into machine code',
            'To increase internet speed'
        ],
        answer: 1,
        why: 'A DBMS helps users define, store, retrieve, update, and manage data efficiently.',
        marks: 5
    },
    {
        type: 'mcq',
        topic: 'Core concepts',
        q: 'Which data structure follows the Last In, First Out (LIFO) principle?',
        options: ['Queue', 'Tree', 'Stack', 'Graph'],
        answer: 2,
        why: 'A stack removes the most recently added item first.',
        marks: 5
    },
    {
        type: 'mcq',
        topic: 'Programming',
        q: 'What is the main purpose of a loop in programming?',
        options: [
            'Repeat a block of instructions',
            'Store only one character',
            'Stop a program permanently',
            'Create a database table'
        ],
        answer: 0,
        why: 'Loops repeat instructions while a condition is true or for a set of items.',
        marks: 5
    },
    {
        type: 'mcq',
        topic: 'Problem solving',
        q: 'What should you generally do first when debugging a program?',
        options: [
            'Rewrite the entire application',
            'Identify and reproduce the problem',
            'Delete the test cases',
            'Change every variable name'
        ],
        answer: 1,
        why: 'Reproducing and understanding the error helps isolate its cause.',
        marks: 5
    },
    {
        type: 'written',
        topic: 'Concept explanation',
        q: 'Explain one technical concept you have studied. Describe what it is, why it is used, and give a simple example.',
        placeholder: 'Write your answer here. Include a definition, purpose, and example...',
        marks: 13,
        keywords: ['because', 'example', 'used', 'system']
    },
    {
        type: 'written',
        topic: 'Compare and explain',
        q: 'Choose two related technical terms and explain the difference between them. Include an example where useful.',
        placeholder: 'Explain both terms and compare their purpose...',
        marks: 12,
        keywords: ['difference', 'whereas', 'while', 'example']
    },
    {
        type: 'technical',
        topic: 'Logical reasoning',
        q: 'A program must find the largest value in a list of numbers. Describe the logic step by step and explain why it works.',
        placeholder: 'Write the steps or pseudocode, then explain your reasoning...',
        marks: 13,
        keywords: ['compare', 'largest', 'loop', 'value']
    },
    {
        type: 'technical',
        topic: 'Problem solving',
        q: 'A website becomes slow when many records are displayed. Give two possible causes and explain how you would investigate or improve it.',
        placeholder: 'Describe possible causes and your approach to testing them...',
        marks: 12,
        keywords: ['query', 'index', 'load', 'measure', 'pagination']
    },
    {
        type: 'speaking',
        topic: 'Self introduction',
        q: 'Tell me about yourself and the technical skills you are currently developing.',
        placeholder: 'Your recognized speech will appear here. You can also type your answer.',
        marks: 10,
        keywords: ['skills', 'learning', 'computer', 'project']
    },
    {
        type: 'speaking',
        topic: 'Project discussion',
        q: 'Describe a project you have worked on. What problem does it solve, and what was your contribution?',
        placeholder: 'Explain the project, your role, and one challenge...',
        marks: 10,
        keywords: ['project', 'problem', 'role', 'challenge']
    },
    {
        type: 'trap',
        topic: 'Careful reasoning',
        q: 'An interviewer says: "Your program passed every test you tried. Does that prove it has no bugs?" Explain your answer.',
        placeholder: 'State your conclusion and explain your reasoning...',
        marks: 5,
        keywords: ['no', 'not', 'test', 'possible', 'edge']
    },
    {
        type: 'trap',
        topic: 'Assumptions check',
        q: 'A solution works correctly for one small input. Can you conclude it will always work for large inputs? Why or why not?',
        placeholder: 'Explain what else should be checked...',
        marks: 5,
        keywords: ['not', 'complexity', 'test', 'input', 'edge']
    }
];

function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    }[char]));
}

function validateQuestions(questions) {
    const validTypes = ['mcq', 'written', 'technical', 'speaking', 'trap'];

    questions.forEach((q, index) => {
        if (!q || !validTypes.includes(q.type) ||
            typeof q.q !== 'string' || !q.q.trim()) {
            throw new Error(`Question ${index + 1} has invalid question data.`);
        }

        q.marks = Number(q.marks);

        if (!Number.isFinite(q.marks) || q.marks <= 0) {
            throw new Error(`Question ${index + 1} has invalid marks.`);
        }

        q.topic = q.topic || 'Study notes';

        if (q.type === 'mcq') {
            if (!Array.isArray(q.options) ||
                q.options.length < 2 ||
                !Number.isInteger(Number(q.answer)) ||
                Number(q.answer) < 0 ||
                Number(q.answer) >= q.options.length) {
                throw new Error(`MCQ ${index + 1} has invalid options.`);
            }

            q.answer = Number(q.answer);
            q.why = q.why || 'Review your notes for the explanation.';
        } else {
    q.placeholder = q.placeholder || 'Write your answer here...';
    q.keywords = Array.isArray(q.keywords) ? q.keywords : [];

    q.expectedAnswer =
        typeof q.expectedAnswer === 'string'
            ? q.expectedAnswer
            : '';
}
    });

    const expectedTypes = [
        'mcq', 'mcq', 'mcq', 'mcq',
        'written', 'written',
        'technical', 'technical',
        'speaking', 'speaking',
        'trap', 'trap'
    ];

    if (questions.some((q, i) => q.type !== expectedTypes[i])) {
        throw new Error(
            'Questions must be ordered as 4 MCQs, 2 written, 2 technical, 2 speaking, and 2 trap questions.'
        );
    }
}

async function getQuestions() {
    if (!notes.trim()) {
        alert('Please upload or enter your study notes first.');
        return null;
    }

    const generateBtn = $('generateQuestionsBtn');

    if (generateBtn) {
        generateBtn.disabled = true;
        generateBtn.innerHTML = '⏳ Generating Questions...';
    }

    try {
        const response = await fetch('/api/generate-questions', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                notes: notes,
                difficulty: 'very hard',
                count: 12,
                includeResearch: true
            })
        });

        let data;

        try {
            data = await response.json();
        } catch {
            throw new Error('The server returned an unreadable response. Check the server terminal.');
        }

        if (!response.ok) {
            throw new Error(data.error || 'Question generation failed.');
        }

        if (!Array.isArray(data.questions) || data.questions.length !== 12) {
            throw new Error('The server must return exactly 12 questions.');
        }

        validateQuestions(data.questions);

        return data.questions;

    } finally {
        if (generateBtn) {
            generateBtn.disabled = false;
            generateBtn.innerHTML = '✨ Generate Questions';
        }
    }
}

function showPage(name) {
    pages.forEach(page => {
        const element = $(page + '-page');
        if (element) {
            element.classList.toggle('active', page === name);
        }
    });

    document.querySelectorAll('.nav-item').forEach(button => {
        button.classList.toggle('active', button.dataset.page === name);
    });

    const titles = {
    home: 'Good to see you again 👋',
    study: 'Notes & Materials',
    research: 'Web Research',
    assessment: 'Your guided assessment',
    dashboard: 'Your progress dashboard'
};

    if ($('page-heading')) {
        $('page-heading').textContent = titles[name] || 'PrepPilot AI';
    }

    if (name === 'dashboard') {
        renderDashboard();
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
}

document.querySelectorAll('.nav-item').forEach(button => {
    button.addEventListener('click', () => showPage(button.dataset.page));
});

document.querySelectorAll('[data-go]').forEach(button => {
    button.addEventListener('click', () => showPage(button.dataset.go));
});

// OLOSTEP WEB RESEARCH

const researchBtn = $('researchBtn');
const researchTopic = $('researchTopic');
const researchMessage = $('researchMessage');
const researchResults = $('researchResults');
const researchContent = $('researchContent');

if (researchBtn) {
    researchBtn.addEventListener('click', async () => {

        const query = researchTopic.value.trim();

        if (!query) {
            researchMessage.textContent =
                'Please enter a topic to research.';
            return;
        }

        researchBtn.disabled = true;
        researchBtn.textContent = '⏳ Researching...';

        researchMessage.textContent =
            'Olostep is searching for relevant information...';

        researchResults.classList.add('hidden');
        researchContent.replaceChildren();

        try {
            const response = await fetch('/api/research', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ query })
            });

            const data = await response.json();

            if (!response.ok || !data.success) {
                throw new Error(
                    data.error || 'Research request failed.'
                );
            }

            if (!Array.isArray(data.results) || data.results.length === 0) {
                researchMessage.textContent =
                    'No research results were found. Try another topic.';
                return;
            }

            data.results.forEach(item => {
    const card = document.createElement('div');
    card.className = 'research-result-card';

    const heading = document.createElement('h4');
    heading.textContent = item.title || 'Untitled source';

    const fullText = item.content || item.description || 'No information available.';

    const preview = document.createElement('p');
    preview.textContent = fullText.length > 250
        ? fullText.substring(0, 250) + '...'
        : fullText;

    card.append(heading, preview);

    // Expandable full content
    if (item.content && item.content.length > 250) {
        const details = document.createElement('details');

        const summary = document.createElement('summary');
        summary.textContent = 'Read more';

        const fullContent = document.createElement('p');
        fullContent.textContent = item.content;

        details.append(summary, fullContent);
        card.appendChild(details);
    }

    // Source link
    if (item.url) {
        try {
            const sourceURL = new URL(item.url);

            if (['https:', 'http:'].includes(sourceURL.protocol)) {
                const sourceName = document.createElement('small');
                sourceName.textContent = sourceURL.hostname;

                const link = document.createElement('a');
                link.href = sourceURL.href;
                link.textContent = 'Visit original source →';
                link.target = '_blank';
                link.rel = 'noopener noreferrer';

                card.append(sourceName, document.createElement('br'), link);
            }
        } catch {
            // Ignore invalid URLs.
        }
    }

    researchContent.appendChild(card);
});

            researchResults.classList.remove('hidden');

            researchMessage.textContent =
                `Research completed! Found ${data.results.length} sources.`;

        } catch (error) {
            console.error('Olostep research error:', error);

            researchMessage.textContent =
                error.message || 'Unable to complete research. Please try again.';

        } finally {
            researchBtn.disabled = false;
            researchBtn.textContent = '🔍 Research Topic';
        }
    });
}

if ($('startFromHero')) {
    $('startFromHero').onclick = startAssessment;
}

if ($('startFromDashboard')) {
    $('startFromDashboard').onclick = startAssessment;
}

if ($('continueAssessment')) {
    $('continueAssessment').onclick = startAssessment;
}

if ($('exitAssessment')) {
    $('exitAssessment').onclick = () => {
        stopRecognition();
        showPage('home');
    };
}

if ($('languageMode')) {
    $('languageMode').addEventListener('change', () => {
        if ($('languageMode').value === 'hinglish') {
            alert('Hinglish mode uses the Indian English speech-recognition locale. Full automatic translation is not included in this prototype.');
        }
    });
}

if ($('notesInput')) {
    $('notesInput').value = notes;
}

if ($('saveNotes')) {
    $('saveNotes').onclick = () => {
        notes = $('notesInput').value.trim();
        localStorage.setItem('preppilot_notes', notes);

        $('notesMessage').textContent = notes
            ? 'Notes saved in this browser. The question generator will use these notes.'
            : 'No notes entered yet.';
    };
}

if ($('clearNotes')) {
    $('clearNotes').onclick = () => {
        $('notesInput').value = '';
        notes = '';
        localStorage.removeItem('preppilot_notes');
        $('notesMessage').textContent = 'Notes cleared.';
    };
}

if ($('pdfInput')) {
    $('pdfInput').addEventListener('change', async event => {
        const file = event.target.files && event.target.files[0];

        if (!file) return;

        if (!file.name.toLowerCase().endsWith('.pdf')) {
            $('fileStatus').textContent = 'Please choose a PDF file.';
            return;
        }

        $('fileStatus').textContent = 'Reading PDF…';

        try {
            if (!window.pdfjsLib) {
                throw new Error('PDF reader library did not load. Check your internet connection.');
            }

            pdfjsLib.GlobalWorkerOptions.workerSrc =
                'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

            const buffer = await file.arrayBuffer();
            const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;

            let extracted = '';

            for (let pageNo = 1; pageNo <= pdf.numPages; pageNo++) {
                const page = await pdf.getPage(pageNo);
                const content = await page.getTextContent();

                extracted += content.items.map(item => item.str).join(' ') + '\n';
            }

            if (!extracted.trim()) {
                throw new Error('No selectable text found. Scanned PDFs need OCR, which is not included.');
            }

            $('notesInput').value = [
                $('notesInput').value.trim(),
                extracted.trim()
            ].filter(Boolean).join('\n\n');

            $('fileStatus').textContent =
                `Extracted text from ${pdf.numPages} page(s). Click Save notes.`;

        } catch (error) {
            $('fileStatus').textContent = error.message || 'Could not read this PDF.';
        }
    });
}
async function startAssessment() {
    const button = $('continueAssessment');
    const originalText = 'Continue to assessment';

    try {
        if (!button) {
            throw new Error('Assessment button was not found in index.html.');
        }

        button.disabled = true;
        button.innerHTML = '⏳ Preparing your assessment...';

        // Show loading message
        const notesMessage = $('notesMessage');

        if (notesMessage) {
            notesMessage.textContent =
                '✨ Analyzing your notes and generating 12 questions. Please wait...';
            notesMessage.classList.add('loading-message');
        }

        sessionQuestions = await getQuestions();

        if (!sessionQuestions) return;

        currentStage = 0;
        currentQuestion = 0;
        locked = false;
        results = [];

        if (notesMessage) {
            notesMessage.textContent = '✅ Your assessment is ready!';
        }

        showPage('assessment');
        renderQuestion();

    } catch (error) {
        alert('Could not start assessment: ' + error.message);
        console.error('Assessment error:', error);

    } finally {
        if (button) {
            button.disabled = false;
            button.innerHTML = originalText;
        }
    }
}

function stageRange(stage) {
    const starts = [0, 4, 6, 8, 10];
    const ends = [4, 6, 8, 10, 12];

    return {
        start: starts[stage],
        end: ends[stage]
    };
}

function stageQuestions(stage) {
    const range = stageRange(stage);

    return sessionQuestions.slice(range.start, range.end);
}

function renderQuestion() {
    stopRecognition();

    const questions = stageQuestions(currentStage);
    const q = questions[currentQuestion];

    if (!q) return;
    // Show selected mentor only during speaking questions
const mentorDisplay = $('speakingMentor');

if (mentorDisplay) {
    mentorDisplay.classList.toggle('hidden', q.type !== 'speaking');

    if (q.type === 'speaking') {
        const mentorAvatars = {
            ace: '🧑‍💼',
            milo: '😊',
            nova: '👩‍💻'
        };

        $('speakingMentorName').textContent =
            (mentorProfiles[selectedMentor]|| mentorProfiles.ace).name;

        $('speakingMentorAvatar').textContent =
            mentorAvatars[selectedMentor]|| mentorAvatars.ace;
    }
}

    $('assessmentTitle').textContent =
        `Stage ${currentStage + 1}: ${stageNames[currentStage]}`;

    $('assessmentSubtitle').textContent = [
        'Check your understanding, one question at a time.',
        'Explain concepts clearly and in your own words.',
        'Show your problem-solving steps and logic.',
        'Practise speaking as you would in a real interview.',
        'Check assumptions and explain your reasoning.'
    ][currentStage];

    $('stageLabel').textContent = `STAGE ${currentStage + 1} OF 5`;

    $('questionCounter').textContent =
        `QUESTION ${currentQuestion + 1} OF ${questions.length}`;

    $('overallProgress').style.width =
        `${(results.length / 12) * 100}%`;

    $('stageProgress').style.width =
        `${((currentQuestion + 1) / questions.length) * 100}%`;

    let html = `
        <div class="question-content">
            <div class="muted" style="margin-bottom:9px">
                ${escapeHTML(q.topic)} · ${q.marks} marks
            </div>

            <h3>${escapeHTML(q.q)}</h3>
    `;

    if (q.type === 'mcq') {
        html += `
            <div class="options-list">
                ${q.options.map((option, index) => `
                    <label class="answer-option" data-option="${index}">
                        <span class="option-letter">
                            ${String.fromCharCode(65 + index)}
                        </span>

                        <span>${escapeHTML(option)}</span>

                        <input
                            type="radio"
                            name="mcq"
                            value="${index}"
                        >
                    </label>
                `).join('')}
            </div>
        `;
    } else if (q.type === 'speaking') {
        html += `
            <div class="voice-interview">
                <p id="voiceStatus" role="status" aria-live="polite">
                    Ready. Click Start Interview to hear the question.
                </p>

                <button
                    type="button"
                    class="btn btn-outline"
                    id="speakQuestion">
                    🔊 Repeat Question
                </button>

                <button
                    type="button"
                    class="btn btn-outline"
                    id="micButton">
                    🎤 Start Interview
                </button>

                <label for="spokenAnswer">Your spoken answer</label>

                <textarea
                    id="spokenAnswer"
                    class="answer-text"
                    placeholder="Your recognized speech will appear here. You can also type your answer."
                    rows="5"></textarea>

                <p class="muted">
                    Start the interview, answer aloud, stop listening,
                    review your transcript, and submit your answer.
                </p>
            </div>
        `;
    } else {
        html += `
            <textarea
                class="answer-text"
                id="writtenAnswer"
                placeholder="${escapeHTML(
                    q.placeholder || 'Write your answer here...'
                )}"
                rows="6"></textarea>
        `;
    }

    html += '</div>';

    $('questionContent').innerHTML = html;

    $('feedback').textContent = '';
    $('feedback').className = 'feedback';

    $('submitAnswer').classList.toggle('hidden', locked);
    $('nextQuestion').classList.toggle('hidden', !locked);

    $('backQuestion').disabled =
        currentStage === 0 && currentQuestion === 0;

    document.querySelectorAll('.answer-option').forEach(option => {
        option.addEventListener('click', () => {
            if (locked) return;

            document.querySelectorAll('.answer-option').forEach(item => {
                item.classList.remove('selected');
            });

            option.classList.add('selected');

            const radio = option.querySelector('input');

            if (radio) radio.checked = true;
        });
    });

    if (q.type === 'speaking') {
        $('speakQuestion').onclick = () => interviewerSpeak(q.q);

        $('micButton').onclick = voiceInput;
    }

    renderStageList();
}

function interviewerSpeak(message) {
    if (!('speechSynthesis' in window)) {
        alert('Voice output is not supported in this browser.');
        return;
    }

    window.speechSynthesis.cancel();

    const speech = new SpeechSynthesisUtterance(message);

    speech.lang = 'en-IN';
    speech.rate = 0.9;

    window.speechSynthesis.speak(speech);
}
function stopRecognition() {
    // Stop mentor speech
    if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
    }

    if (recognition) {
        const currentRecognition = recognition;

        // Clear active reference first
        recognition = null;
        isListening = false;

        currentRecognition.onresult = null;
        currentRecognition.onerror = null;
        currentRecognition.onend = null;
        currentRecognition.onstart = null;

        try {
            currentRecognition.abort();
        } catch (error) {
            console.log('Recognition already stopped.');
        }
    } else {
        isListening = false;
    }
}

function voiceInput() {
    const SpeechRecognition =
        window.SpeechRecognition ||
        window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
        alert(
            'Speech recognition is not supported. Please use Google Chrome.'
        );
        return;
    }

    const q = stageQuestions(currentStage)[currentQuestion];

    const button = $('micButton');
    const status = $('voiceStatus');
    const answerBox = $('spokenAnswer');

    if (!q || !button || !status || !answerBox || locked) return;

    // Stop listening if the microphone is already active
    if (isListening && recognition) {
        status.textContent = 'Stopping microphone...';

        try {
            recognition.stop();
        } catch (error) {
            console.error(error);
        }

        return;
    }

    stopRecognition();

    finalTranscript = '';
    answerBox.value = '';

    recognition = new SpeechRecognition();

    const language =
        $('languageMode')?.value === 'hinglish'
            ? 'en-IN'
            : 'en-US';

    recognition.lang = language;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    const currentRecognition = recognition;

    button.disabled = true;
    button.textContent = '⏳ Preparing Interview...';
    status.textContent = 'Your mentor is asking the question.';

    // Display recognized speech
    currentRecognition.onresult = event => {
    let completedWords = [];
    let temporaryWords = [];

    for (let i = 0; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript.trim();

        if (event.results[i].isFinal) {
            completedWords.push(transcript);
        } else {
            temporaryWords.push(transcript);
        }
    }

    finalTranscript = completedWords.join(' ');

    answerBox.value = [
        finalTranscript,
        temporaryWords.join(' ')
    ].filter(Boolean).join(' ').trim();
};

    currentRecognition.onstart = () => {
        isListening = true;
        button.disabled = false;
        button.textContent = '⏹ Stop Listening';

        status.textContent =
            'Listening... Speak clearly. Your words will appear below.';
    };

    currentRecognition.onerror = event => {
        console.error('Speech recognition error:', event.error);

        isListening = false;
        button.disabled = false;
        button.textContent = '🎤 Try Again';

        status.textContent =
            event.error === 'not-allowed'
                ? 'Microphone permission denied. Allow microphone access in Chrome.'
                : `Microphone error: ${event.error}. You can type your answer.`;
    };

    currentRecognition.onend = () => {
        isListening = false;

        if (recognition === currentRecognition) {
            recognition = null;
        }

        if (!locked) {
            button.disabled = false;
            button.textContent = '🎤 Start Interview';

            status.textContent =
                'Listening stopped. Review your answer and submit it.';
        }
    };

    // Configure mentor voice
    const profile =
        mentorProfiles[selectedMentor] || mentorProfiles.ace;

    const askSpeech = new SpeechSynthesisUtterance(q.q);
    const voices = window.speechSynthesis.getVoices();

    const matchingVoices = voices.filter(voice =>
        voice.lang.toLowerCase().startsWith(
            language === 'en-IN' ? 'en-in' : 'en'
        )
    );

    const preferredVoice = matchingVoices.find(voice =>
        profile.voiceHints.some(hint =>
            voice.name.toLowerCase().includes(hint)
        )
    );

    if (preferredVoice) {
        askSpeech.voice = preferredVoice;
    } else if (matchingVoices.length) {
        askSpeech.voice = matchingVoices[0];
    }

    askSpeech.lang = language;
    askSpeech.pitch = profile.pitch;
    askSpeech.rate = profile.rate;

    askSpeech.onend = () => {
        if (locked || recognition !== currentRecognition) return;

        try {
            currentRecognition.start();
        } catch (error) {
            console.error('Microphone start error:', error);

            button.disabled = false;
            button.textContent = '🎤 Try Again';
            status.textContent =
                'Could not start the microphone. Check browser permissions.';
        }
    };

    askSpeech.onerror = event => {
        console.error('Speech output error:', event);

        button.disabled = false;
        button.textContent = '🎤 Start Interview';
        status.textContent =
            'Voice playback failed. You can still type your answer.';
    };

    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(askSpeech);
}
function scoreTextAnswer(q, text) {
    const answer = String(text || '').trim();

    if (!answer) return 0;

    const words = answer.split(/\s+/).filter(Boolean).length;

    let score = Math.min(
        q.marks,
        Math.round(q.marks * Math.min(words / 45, 1) * 0.55)
    );

    const keywords = q.keywords || [];
    const lowerAnswer = answer.toLowerCase();

    const hits = keywords.filter(keyword =>
        lowerAnswer.includes(String(keyword).toLowerCase())
    ).length;

    if (keywords.length) {
        score = Math.min(
            q.marks,
            score + Math.round((hits / keywords.length) * q.marks * 0.45)
        );
    }

    if (words >= 12) {
        score = Math.max(1, score);
    }

    return score;
}

// Enable camera for the speaking mock interview
async function enableCamera() {
    try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            alert('Camera is not supported in this browser. Please use localhost or HTTPS.');
            return;
        }

        cameraStream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false
        });

        if ($('cameraVideo')) {
            $('cameraVideo').srcObject = cameraStream;
        }

        if ($('cameraArea')) {
            $('cameraArea').classList.remove('hidden');
        }

        if ($('cameraButton')) {
            $('cameraButton').textContent = 'Camera Enabled';
            $('cameraButton').disabled = true;
        }

    } catch (error) {
        console.error('Camera error:', error);
        alert(
            'Unable to access the camera. Please check your camera permission. ' +
            'Camera access generally requires localhost or HTTPS.'
        );
    }
}

// Stop the camera and release its resources
function stopCamera() {
    if (cameraStream) {
        cameraStream.getTracks().forEach(track => track.stop());
        cameraStream = null;
    }

    if ($('cameraVideo')) {
        $('cameraVideo').srcObject = null;
    }

    if ($('cameraArea')) {
        $('cameraArea').classList.add('hidden');
    }

    if ($('cameraButton')) {
        $('cameraButton').disabled = false;
        $('cameraButton').textContent = 'Enable Camera';
    }
}

if ($('cameraButton')) {
    $('cameraButton').onclick = enableCamera;
}

// SUBMIT ANSWER

if ($('submitAnswer')) {
    $('submitAnswer').onclick = async () => {
        if (locked) return;

        const questions = stageQuestions(currentStage);
        const q = questions[currentQuestion];

        if (!q) {
            alert('Question not found. Please restart the assessment.');
            return;
        }

        let answer = '';
        let score = 0;
        let explanation = '';
        let evaluation = null;

        // MCQ answer checking
        if (q.type === 'mcq') {
            const selected = document.querySelector(
                'input[name="mcq"]:checked'
            );

            if (!selected) {
                if ($('feedback')) {
                    $('feedback').className = 'feedback warn';
                    $('feedback').textContent =
                        'Please select an option before submitting.';
                }
                return;
            }

            answer = selected.value;

            const isCorrect = Number(answer) === Number(q.answer);

            score = isCorrect ? q.marks : 0;
explanation = (isCorrect ? 'Correct! ' : 'Incorrect. ') + q.why;

// Do not reveal the answer during the assessment.
if ($('feedback')) {
    $('feedback').className = 'feedback';
    $('feedback').textContent =
        'Answer submitted! You can review the explanation after completing the assessment.';
}

// Lock all options after submission.
document.querySelectorAll('input[name="mcq"]').forEach(input => {
    input.disabled = true;
});
        

        } else {
            // Written or speaking answer
            const answerElement =
                q.type === 'speaking'
                    ? $('spokenAnswer')
                    : $('writtenAnswer');

            answer = answerElement
                ? answerElement.value.trim()
                : '';

            if (!answer) {
                if ($('feedback')) {
                    $('feedback').className = 'feedback warn';
                    $('feedback').textContent =
                        'Please write or speak your answer before submitting.';
                }
                return;
            }

           // Get AI evaluation from the backend
if ($('feedback')) {
    $('feedback').className = 'feedback';
    $('feedback').textContent = '⏳ AI is evaluating your answer...';
}

try {
    const response = await fetch('/api/evaluate-answer', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            question: q.q,
            answer: answer,
            expectedAnswer: q.expectedAnswer || q.modelAnswer || '',
            keywords: Array.isArray(q.keywords) ? q.keywords : [],
            maxMarks: q.marks
        })
    });

    const data = await response.json();

    if (!response.ok || !data.success || !data.evaluation) {
        throw new Error(data.error || 'AI evaluation failed.');
    }

    evaluation = data.evaluation;
    score = evaluation.score;
    explanation = evaluation.feedback;

    if ($('feedback')) {
        $('feedback').className =
            score >= q.marks * 0.6 ? 'feedback good' : 'feedback warn';

        $('feedback').textContent =
            `AI Score: ${score}/${q.marks}. ${evaluation.feedback}`;
    }

    if (answerElement) {
        answerElement.disabled = true;
    }

} catch (error) {
    console.error('Answer evaluation error:', error);

    if ($('feedback')) {
        $('feedback').className = 'feedback warn';
        $('feedback').textContent =
            'AI evaluation failed. Please try submitting your answer again.';
    }

    return;
}

            
}
// Save the submitted answer
        results.push({
            stage: currentStage,
            question: q.q,
            topic: q.topic || 'General',
            marks: q.marks,
            score: score,
            answer: answer,
            explanation: explanation,
            evaluation: evaluation || null
        });

        locked = true;

        // Stop microphone recording after submission
        stopRecognition();

        if ($('submitAnswer')) {
            $('submitAnswer').classList.add('hidden');
        }

        if ($('nextQuestion')) {
            $('nextQuestion').classList.remove('hidden');
        }
    };
}


// ============================================
// NEXT QUESTION / NEXT STAGE
// ============================================

if ($('nextQuestion')) {
    $('nextQuestion').onclick = () => {
        if (!locked) return;

        locked = false;

        const questions = stageQuestions(currentStage);

        // Move to the next question in the current stage
        if (currentQuestion < questions.length - 1) {
            currentQuestion++;
            renderQuestion();
            return;
        }

        // Move to the next stage
        if (currentStage < stageNames.length - 1) {
            currentStage++;
            currentQuestion = 0;
            renderQuestion();
            return;
        }

        // Assessment completed
        console.log("Assessment results:", results.length, results);
        stopRecognition();
        stopCamera();

        showPage('dashboard');
        renderDashboard();
    };
}

// GO BACK TO PREVIOUS QUESTION

if ($('backQuestion')) {
    $('backQuestion').onclick = () => {
        // If the current answer was submitted, remove its result
        // before allowing the student to answer it again.
        if (locked) {
            const lastResult = results[results.length - 1];

            if (lastResult && lastResult.stage === currentStage) {
                results.pop();
            }

            locked = false;
        }

        stopRecognition();

        if (currentQuestion > 0) {
            currentQuestion--;
        } else if (currentStage > 0) {
            currentStage--;
            currentQuestion = stageQuestions(currentStage).length - 1;
        } else {
            return;
        }

        renderQuestion();
    };
}

// STAGE PROGRESS LIST
function renderStageList() {
    if (!$('stageList')) return;

    $('stageList').innerHTML = stageNames.map((name, index) => {
        let status = 'Up next';
        let symbol = String(index + 1).padStart(2, '0');

        if (index < currentStage) {
            status = 'Stage visited';
            symbol = '✓';
        } else if (index === currentStage) {
            status = 'In progress';
        }

        return `
            <div class="stage-item ${index === currentStage ? 'current' : ''}">
                <div class="stage-dot">${symbol}</div>

                <div>
                    <b>${escapeHTML(name)}</b>
                    <small>${status}</small>
                </div>

                <strong>${stageMarks[index]} pts</strong>
            </div>
        `;
    }).join('');
}

// DASHBOARD
function renderDashboard() {
    if (!$('dashboardEmpty') || !$('dashboardResults')) return;

    const completed = results.length === 12;

    $('dashboardEmpty').classList.toggle('hidden', completed);
    $('dashboardResults').classList.toggle('hidden', !completed);

    if (!completed) return;

    // Calculate total marks
    const totalScore = results.reduce(
        (sum, result) => sum + result.score,
        0
    );

    const maximumMarks = results.reduce(
        (sum, result) => sum + result.marks,
        0
    );

    const percentage = maximumMarks
        ? Math.round((totalScore / maximumMarks) * 100)
        : 0;

    if ($('finalScore')) {
        $('finalScore').textContent = totalScore;
    }

    if ($('percentScore')) {
        $('percentScore').textContent = `${percentage}%`;
    }

    if ($('answeredCount')) {
        $('answeredCount').textContent = results.length;
    }

    if ($('resultMessage')) {
        if (percentage >= 80) {
            $('resultMessage').textContent =
                'Excellent work! You demonstrated strong preparation. ' +
                'Keep practising to improve further.';
        } else if (percentage >= 60) {
            $('resultMessage').textContent =
                'Good effort! Review your weaker topics and practise again.';
        } else {
            $('resultMessage').textContent =
                'Keep learning! Review your notes and practise the assessment again.';
        }
    }

    // Calculate marks for each stage
    const stageTotals = stageNames.map((name, index) => {
        const stageAnswers = results.filter(
            result => result.stage === index
        );

        const score = stageAnswers.reduce(
            (sum, result) => sum + result.score,
            0
        );

        const maximum = stageAnswers.reduce(
            (sum, result) => sum + result.marks,
            0
        );

        const stagePercentage = maximum
            ? Math.round((score / maximum) * 100)
            : 0;

        return {
            name: name,
            score: score,
            maximum: maximum,
            percentage: stagePercentage
        };
    });

    // Display stage-wise results
    if ($('stageResults')) {
        $('stageResults').innerHTML = stageTotals.map(stage => `
            <div class="stage-result">
                <div class="stage-result-heading">
                    <span>${escapeHTML(stage.name)}</span>
                    <strong>${stage.score}/${stage.maximum}</strong>
                </div>

                <div class="progress-track">
                    <div
                        class="progress-fill"
                        style="width: ${stage.percentage}%"
                    ></div>
                </div>

                <small>${stage.percentage}%</small>
            </div>
        `).join('');
    }

    // Rank stages from strongest to weakest
    const rankedStages = [...stageTotals].sort(
        (a, b) => b.percentage - a.percentage
    );

    const strongestStages = rankedStages.filter(
        stage => stage.percentage >= 60
    );

    const weakestStages = [...rankedStages].reverse().filter(
        stage => stage.percentage < 60
    );

    // Display strengths
    if ($('strengths')) {
        $('strengths').innerHTML = strongestStages.length
            ? strongestStages.map(stage => `
                <li>
                    ${escapeHTML(stage.name)}
                    (${stage.percentage}%)
                </li>
            `).join('')
            : '<li>Keep practising to identify your strongest areas.</li>';
    }

    // Display areas for improvement
    if ($('weaknesses')) {
        $('weaknesses').innerHTML = weakestStages.length
            ? weakestStages.map(stage => `
                <li>
                    ${escapeHTML(stage.name)}
                    (${stage.percentage}%)
                </li>
            `).join('')
            : '<li>No major weak stage identified. Continue practising.</li>';
    }

    // Personalised practice recommendations
    if ($('recommendations')) {
        const recommendations = [];

        weakestStages.forEach(stage => {
            if (stage.name === 'MCQ round') {
                recommendations.push(
                    'Revise important definitions and practise multiple-choice questions.'
                );
            } else if (stage.name === 'Written answers') {
                recommendations.push(
                    'Practise structured answers with definitions, explanations and examples.'
                );
            } else if (stage.name === 'Technical reasoning') {
                recommendations.push(
                    'Solve technical problems step by step and explain your reasoning.'
                );
            } else if (stage.name === 'Speaking mock interview') {
                recommendations.push(
                    'Practise explaining technical concepts aloud in clear, complete sentences.'
                );
            } else if (stage.name === 'Trap questions') {
                recommendations.push(
                    'Read questions carefully and revise concepts that are easy to confuse.'
                );
            }
        });

        if (recommendations.length === 0) {
            recommendations.push(
                'Continue practising difficult questions and review your notes regularly.'
            );
        }

        $('recommendations').innerHTML = recommendations.map(item => `
            <li>${escapeHTML(item)}</li>
        `).join('');
    }
    // MCQ ANSWER REVIEW
if ($('mcqReviewList')) {
    const mcqResults = results.filter(result => result.stage === 0);

    $('mcqReviewList').innerHTML = mcqResults.length
        ? mcqResults.map((result, index) => {
            const question = sessionQuestions[index];

            if (!question) return '';

            const selectedIndex = Number(result.answer);
            const correctIndex = Number(question.answer);

            const selectedOption =
                question.options[selectedIndex] ?? 'Not answered';

            const correctOption =
                question.options[correctIndex] ?? 'Not available';

            const isCorrect = selectedIndex === correctIndex;

            const explanation =
                question.why ||
                result.explanation ||
                'No explanation available.';

            return `
                <div class="mcq-review-item ${isCorrect ? 'answer-correct' : 'answer-incorrect'}">

                    <div class="review-card-header">
                        <h4>Question ${index + 1}</h4>

                        <span class="review-status ${isCorrect ? 'correct' : 'incorrect'}">
                            ${isCorrect ? '✓ Correct' : '✕ Incorrect'}
                        </span>
                    </div>

                    <div class="review-question">
                        ${escapeHTML(String(question.q))}
                    </div>

                    <div class="review-answer-grid">

                        <div class="review-answer-box your-answer">
                            <span class="review-label">YOUR ANSWER</span>
                            <p>${escapeHTML(String(selectedOption))}</p>
                        </div>

                        <div class="review-answer-box correct-answer">
                            <span class="review-label">CORRECT ANSWER</span>
                            <p>${escapeHTML(String(correctOption))}</p>
                        </div>

                    </div>

                    <div class="review-explanation">
                        <strong>💡 Explanation</strong>
                        <p>${escapeHTML(String(explanation))}</p>
                    </div>

                </div>
            `;
        }).join('')
        : '<p class="muted">No MCQ review available yet.</p>';
}

// AI ANSWER REVIEW
let reviewContainer = $('aiAnswerReview');

if (!reviewContainer) {
    reviewContainer = document.createElement('div');
    reviewContainer.id = 'aiAnswerReview';
    $('dashboardResults').appendChild(reviewContainer);
}

const aiResults = results.filter(
    result => result.stage !== 0
);

reviewContainer.innerHTML = `
    <h2>AI Answer Review</h2>
    <p>Review your answers, understand your mistakes and learn from the suggested answers.</p>

    ${aiResults.map((result, index) => {
        const evaluation = result.evaluation || {};

        return `
            <div class="mcq-review-item">
                <h3>Question ${index + 5}</h3>

                <p><strong>Question:</strong>
                    ${escapeHTML(result.question)}
                </p>

                <p><strong>Your Answer:</strong>
                    ${escapeHTML(result.answer || 'No answer submitted')}
                </p>

                <p><strong>Score:</strong>
                    ${result.score}/${result.marks}
                </p>

                <p><strong>AI Feedback:</strong>
                    ${escapeHTML(evaluation.feedback || result.explanation || 'No feedback available.')}
                </p>

                <h4>What you did well</h4>
                <ul>
                    ${(evaluation.strengths || []).map(item =>
                        `<li>${escapeHTML(item)}</li>`
                    ).join('') || '<li>No strengths recorded.</li>'}
                </ul>

                <h4>Areas to improve</h4>
                <ul>
                    ${(evaluation.improvements || []).map(item =>
                        `<li>${escapeHTML(item)}</li>`
                    ).join('') || '<li>No improvements recorded.</li>'}
                </ul>

                <h4>Suggested Answer / Explanation</h4>
                <p>
                    ${escapeHTML(evaluation.suggestedAnswer || 'Suggested answer is not available.')}
                </p>
            </div>
        `;
    }).join('')}
`;
}

// RETAKE ASSESSMENT

if ($('retakeAssessment')) {
    $('retakeAssessment').onclick = () => {
        stopRecognition();
        stopCamera();

        currentStage = 0;
        currentQuestion = 0;
        locked = false;
        results = [];
        sessionQuestions = [];

        startAssessment();
    };
}

// INITIAL PAGE
showPage('home');

// PREPPILOT DEMO LOGIN SYSTEM
const loginPage = document.getElementById("login-page");
const appShell = document.querySelector(".app-shell");

const loginForm = document.getElementById("loginForm");
const loginEmail = document.getElementById("loginEmail");
const loginPassword = document.getElementById("loginPassword");

const loginError = document.getElementById("loginError");
const demoLogin = document.getElementById("demoLogin");
const togglePassword = document.getElementById("togglePassword");
const logoutButton = document.getElementById("logoutButton");

const userAvatar = document.getElementById("userAvatar");
const pageHeading = document.getElementById("page-heading");

function enterApp(studentName, studentEmail) {
  const safeName = studentName.trim() || "Demo Student";
  const safeEmail = studentEmail || "demo@preppilot.local";

  // Store display information, never the password.
  localStorage.setItem("preppilot_demo_user", safeName);
  localStorage.setItem("preppilot_demo_email", safeEmail);

  loginPage.classList.add("hidden");
  appShell.classList.remove("hidden");

  const initial = safeName.charAt(0).toUpperCase();

  userAvatar.textContent = initial;
  document.getElementById("profileAvatar").textContent = initial;
  document.getElementById("profileName").textContent = safeName;
  document.getElementById("profileEmail").textContent = safeEmail;

  pageHeading.textContent = `Welcome, ${safeName} 👋`;

  if (typeof showPage === "function") {
    showPage("home");
  }
}

// REAL STUDENT LOGIN

const registerForm = document.getElementById("registerForm");
const registerName = document.getElementById("registerName");
const registerEmail = document.getElementById("registerEmail");
const registerPassword = document.getElementById("registerPassword");
const registerError = document.getElementById("registerError");

loginForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    loginError.textContent = "";

    const email = loginEmail.value.trim();
    const password = loginPassword.value;

    try {
        const response = await fetch("/api/login", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ email, password })
        });

        const data = await response.json();

        if (!response.ok) {
            loginError.textContent = data.message || "Login failed.";
            return;
        }

        localStorage.setItem("preppilot_token", data.token);
        localStorage.setItem("preppilot_demo_user", data.user.name);
        localStorage.setItem("preppilot_demo_email", data.user.email);

        enterApp(data.user.name, data.user.email);

    } catch (error) {
        loginError.textContent = "Unable to connect to the server.";
        console.error("Login error:", error);
    }
});
function restoreLoginSession() {
    const token = localStorage.getItem("preppilot_token");
    const studentName = localStorage.getItem("preppilot_demo_user");
    const studentEmail = localStorage.getItem("preppilot_demo_email");

    if (token && studentName && studentEmail) {
        enterApp(studentName, studentEmail);
    }
}

// STUDENT REGISTRATION
registerForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    registerError.textContent = "";

    const name = registerName.value.trim();
    const email = registerEmail.value.trim();
    const password = registerPassword.value;

    try {
        const response = await fetch("/api/register", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ name, email, password })
        });

        const data = await response.json();

        if (!response.ok) {
            registerError.textContent = data.message || "Registration failed.";
            return;
        }

        localStorage.setItem("preppilot_token", data.token);
        localStorage.setItem("preppilot_demo_user", data.user.name);
        localStorage.setItem("preppilot_demo_email", data.user.email);

        registerForm.reset();

        enterApp(data.user.name, data.user.email);

    } catch (error) {
        registerError.textContent = "Unable to connect to the server.";
        console.error("Registration error:", error);
    }
});

// LOGIN / REGISTER FORM SWITCH

const switchAuth = document.getElementById("switchAuth");
const switchText = document.getElementById("switchText");

switchAuth.addEventListener("click", function () {

    const isLoginVisible = !loginForm.classList.contains("hidden");

    loginForm.classList.toggle("hidden");
    registerForm.classList.toggle("hidden");

    loginError.textContent = "";
    registerError.textContent = "";

    if (isLoginVisible) {
        switchText.textContent = "Already have an account?";
        switchAuth.textContent = "Login";
    } else {
        switchText.textContent = "Don't have an account?";
        switchAuth.textContent = "Create Account";
    }
});
// Continue without entering details
demoLogin.addEventListener("click", function() {
  enterApp("Demo Student", "demo@preppilot.local");
});

// Show / hide password
togglePassword.addEventListener("click", function () {
  const isPassword = loginPassword.type === "password";

  loginPassword.type = isPassword ? "text" : "password";
  togglePassword.textContent = isPassword ? "Hide" : "Show";
});

// Logout
logoutButton.addEventListener("click", function () {
    localStorage.removeItem("preppilot_token");
    localStorage.removeItem("preppilot_demo_user");
    localStorage.removeItem("preppilot_demo_email");

    appShell.classList.add("hidden");
    loginPage.classList.remove("hidden");

    loginForm.reset();
    registerForm.reset();

    loginError.textContent = "";
    registerError.textContent = "";

    loginPassword.type = "password";
    togglePassword.textContent = "Show";
});
// PROFILE DROPDOWN
const profileDropdown = document.getElementById("profileDropdown");
const profileLogout = document.getElementById("profileLogout");

userAvatar.addEventListener("click", function(event) {
  event.stopPropagation();

  const isOpen = !profileDropdown.classList.contains("hidden");

  profileDropdown.classList.toggle("hidden");
  userAvatar.setAttribute("aria-expanded", String(!isOpen));
});

document.addEventListener("click", function(event) {
  if (!event.target.closest(".profile-container")) {
    profileDropdown.classList.add("hidden");
    userAvatar.setAttribute("aria-expanded", "false");
  }
});

profileLogout.addEventListener("click", function() {
  logoutButton.click();
});
restoreLoginSession();

// AI NOTES GENERATOR
const aiNotesTopic = document.getElementById("notesTopic");
const aiGenerateNotesBtn = document.getElementById("generateNotesBtn");
const aiGeneratedNotesMessage = document.getElementById("generatedNotesMessage");
const aiGeneratedNotesResult = document.getElementById("generatedNotesResult");
const aiGeneratedNotesContent = document.getElementById("generatedNotesContent");
const aiUseGeneratedNotes = document.getElementById("useGeneratedNotes");
const aiNotesInput = document.getElementById("notesInput");

let generatedNotesText = "";

aiGenerateNotesBtn.addEventListener("click", async function () {
    const topic = aiNotesTopic.value.trim();
    const material = aiNotesInput.value.trim();

    if (!topic && !material) {
        aiGeneratedNotesMessage.textContent =
            "Please enter a topic or some study material first.";
        return;
    }

    aiGenerateNotesBtn.disabled = true;
    aiGeneratedNotesMessage.textContent = "Generating notes...";
    aiGeneratedNotesResult.classList.add("hidden");

    try {
        const response = await fetch("/api/generate-notes", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                topic: topic,
                material: material
            })
        });

        const data = await response.json();

        if (!response.ok || !data.success) {
    throw new Error(
        data.error || data.message || "Unable to generate questions."
    );
}

        generatedNotesText = data.notes;

        aiGeneratedNotesContent.textContent = generatedNotesText;
        aiGeneratedNotesResult.classList.remove("hidden");

        aiGeneratedNotesMessage.textContent =
            "Notes generated successfully using " + data.aiProvider + ".";

    } catch (error) {
        console.error("Generate notes error:", error);

        aiGeneratedNotesMessage.textContent =
            error.message || "Something went wrong. Please try again.";
    } finally {
        aiGenerateNotesBtn.disabled = false;
    }
});


// Use generated notes
aiUseGeneratedNotes.addEventListener("click", function () {
    if (!generatedNotesText) {
        return;
    }

    aiNotesInput.value = generatedNotesText;

    localStorage.setItem("preppilot_notes", generatedNotesText);

    aiGeneratedNotesMessage.textContent =
        "Generated notes added to Your Study Notes and saved.";

    aiNotesInput.dispatchEvent(new Event("input", {
        bubbles: true
    }));
});

// PRACTICE QUESTION GENERATOR
const practiceDifficultySelect = document.getElementById("practiceDifficulty");
const practiceQuestionCountSelect = document.getElementById("practiceQuestionCount");
const generatePracticeBtn = document.getElementById("generatePracticeBtn");
const practiceMessage = document.getElementById("practiceMessage");
const practiceQuestionsResult = document.getElementById("practiceQuestionsResult");

generatePracticeBtn.addEventListener("click", async function () {

    const notes = document.getElementById("notesInput").value.trim();
    const difficulty = practiceDifficultySelect.value;
    const count = Number(practiceQuestionCountSelect.value);

    if (!notes) {
        practiceMessage.textContent = "Please add or generate study notes first.";
        return;
    }

    generatePracticeBtn.disabled = true;
    practiceMessage.textContent = "Generating practice questions...";
    practiceQuestionsResult.classList.add("hidden");
    practiceQuestionsResult.replaceChildren();

    try {
        const response = await fetch("/api/generate-practice-questions", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                notes,
                difficulty,
                count
            })
        });

        const data = await response.json();

        if (!response.ok || !data.success) {
            throw new Error(data.message || "Unable to generate questions.");
        }

        data.questions.forEach((item, index) => {
            const questionCard = document.createElement("div");
            questionCard.className = "practice-question-card";

            const questionTitle = document.createElement("h4");
            questionTitle.textContent = `Question ${index + 1}: ${item.question}`;

            const answer = document.createElement("p");
            answer.textContent = "Answer: " + item.answer;

            const explanation = document.createElement("p");
            explanation.textContent = "Explanation: " + item.explanation;

            questionCard.append(questionTitle, answer, explanation);
            practiceQuestionsResult.appendChild(questionCard);
        });

        practiceQuestionsResult.classList.remove("hidden");

        practiceMessage.textContent =
            `${data.questions.length} ${difficulty} questions generated using ${data.aiProvider}.`;

    } catch (error) {
        console.error("Practice question error:", error);
        practiceMessage.textContent = error.message || "Something went wrong.";
    } finally {
        generatePracticeBtn.disabled = false;
    }
});