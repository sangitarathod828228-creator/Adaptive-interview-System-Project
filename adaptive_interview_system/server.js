
// SETUP, DATABASE & AUTHENTICATION

const express = require("express");
const dotenv = require("dotenv");
const Groq = require("groq-sdk");
const { GoogleGenAI } = require("@google/genai");
const { MongoClient } = require("mongodb");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

dotenv.config({ path: require("path").join(__dirname, ".env") });

const app = express();

app.use(express.json({ limit: "2mb" }));
app.use(express.static(__dirname));

const PORT = process.env.PORT || 3000;

const MODEL = process.env.GROQ_MODEL || "openai/gpt-oss-120b";
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";

// API CONFIGURATION
if (!process.env.GROQ_API_KEY) {
    console.error("Warning: GROQ_API_KEY is missing.");
}

if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI is missing from .env");
}

require("dotenv").config();

if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET is missing from .env");
}

const groq = process.env.GROQ_API_KEY
    ? new Groq({ apiKey: process.env.GROQ_API_KEY })
    : null;

const gemini = process.env.GEMINI_API_KEY
    ? new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })
    : null;

// MONGODB CONNECTION

const mongoClient = new MongoClient(process.env.MONGODB_URI);

let db;

async function connectMongoDB() {
    try {
        await mongoClient.connect();

        db = mongoClient.db("PrepPilot");

        console.log("MongoDB connected successfully!");
    } catch (error) {
        console.error("MongoDB connection failed:", error.message);
        throw error;
    }
}

// STUDENT REGISTRATION API
app.post("/api/register", async (req, res) => {
    try {
        const { name, email, password } = req.body;

        if (!name || !email || !password) {
            return res.status(400).json({
                success: false,
                message: "Please fill in all fields."
            });
        }

        if (password.length < 8) {
            return res.status(400).json({
                success: false,
                message: "Password must contain at least 8 characters."
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        const users = db.collection("users");

        const existingUser = await users.findOne({
            email: normalizedEmail
        });

        if (existingUser) {
            return res.status(409).json({
                success: false,
                message: "An account with this email already exists."
            });
        }

        const hashedPassword = await bcrypt.hash(password, 12);

        const newUser = {
            name: name.trim(),
            email: normalizedEmail,
            password: hashedPassword,
            createdAt: new Date()
        };

        const result = await users.insertOne(newUser);

        const token = jwt.sign(
            { userId: result.insertedId.toString() },
            process.env.JWT_SECRET,
            { expiresIn: "7d" }
        );

        res.status(201).json({
            success: true,
            message: "Registration successful!",
            token,
            user: {
                id: result.insertedId,
                name: newUser.name,
                email: newUser.email
            }
        });

    } catch (error) {
        console.error("Registration error:", error.message);

        res.status(500).json({
            success: false,
            message: "Unable to register. Please try again."
        });
    }
});

// STUDENT LOGIN API
app.post("/api/login", async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                success: false,
                message: "Please enter your email and password."
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        const users = db.collection("users");

        const user = await users.findOne({
            email: normalizedEmail
        });

        if (!user) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password."
            });
        }

        const passwordMatch = await bcrypt.compare(
            password,
            user.password
        );

        if (!passwordMatch) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password."
            });
        }

        const token = jwt.sign(
            { userId: user._id.toString() },
            process.env.JWT_SECRET,
            { expiresIn: "7d" }
        );

        res.json({
            success: true,
            message: "Login successful!",
            token,
            user: {
                id: user._id,
                name: user.name,
                email: user.email
            }
        });

    } catch (error) {
        console.error("Login error:", error.message);

        res.status(500).json({
            success: false,
            message: "Unable to log in. Please try again."
        });
    }
});

// ASSESSMENT STRUCTURE & OLOSTEP RESEARCH
// ASSESSMENT STRUCTURE: 100 MARKS

const questionTypes = [
    "mcq", "mcq", "mcq", "mcq",
    "written", "written",
    "technical", "technical",
    "speaking", "speaking",
    "trap", "trap"
];

const questionMarks = [
    5, 5, 5, 5,
    12, 13,
    12, 13,
    10, 10,
    5, 5
];

// OLOSTEP WEB RESEARCH

async function searchOlostep(query) {
    if (!process.env.OLOSTEP_API_KEY) {
        console.log("Olostep API key not configured.");
        return [];
    }

    const response = await fetch(
        "https://api.olostep.com/v1/searches",
        {
            method: "POST",

            headers: {
                "Authorization": `Bearer ${process.env.OLOSTEP_API_KEY}`,
                "Content-Type": "application/json"
            },

            body: JSON.stringify({
                query,
                limit: 3,
                scrape_options: {
                    formats: ["markdown"]
                }
            }),

            signal: AbortSignal.timeout(60000)
        }
    );

    if (!response.ok) {
        const errorText = await response.text();

        throw new Error(
            `Olostep error (${response.status}): ${errorText}`
        );
    }

    const data = await response.json();

    return (data.result?.links || []).map(link => ({
        title: link.title || "Untitled source",
        url: link.url || "",
        description: link.description || "",
        content: link.markdown_content || ""
    }));
}

// SEPARATE RESEARCH API
app.post("/api/research", async (req, res) => {
    try {
        const { query } = req.body;

        if (!query || typeof query !== "string") {
            return res.status(400).json({
                success: false,
                error: "Please provide a research query."
            });
        }

        const results = await searchOlostep(query);

        res.json({
            success: true,
            results
        });

    } catch (error) {
        console.error("Research error:", error.message);

        res.status(500).json({
            success: false,
            error: "Unable to complete web research."
        });
    }
});

// GROQ + GEMINI QUESTION GENERATION
// QUESTION VALIDATION

function validateGeneratedQuestions(questions) {
    if (!Array.isArray(questions) || questions.length !== 12) {
        throw new Error("Exactly 12 questions are required.");
    }

    questions.forEach((q, index) => {
        if (!q || q.type !== questionTypes[index]) {
            throw new Error(
                `Incorrect question type at position ${index + 1}.`
            );
        }

        if (
            typeof q.q !== "string" ||
            !q.q.trim() ||
            typeof q.topic !== "string" ||
            typeof q.why !== "string"
        ) {
            throw new Error(
                `Invalid question content at position ${index + 1}.`
            );
        }

        if (
            !Array.isArray(q.options) ||
            !Array.isArray(q.keywords)
        ) {
            throw new Error(
                `Invalid question format at position ${index + 1}.`
            );
        }

        if (q.type === "mcq") {
            if (
                q.options.length !== 4 ||
                q.options.some(option =>
                    typeof option !== "string" || !option.trim()
                ) ||
                !Number.isInteger(q.answer) ||
                q.answer < 0 ||
                q.answer > 3
            ) {
                throw new Error(
                    `Invalid MCQ at position ${index + 1}.`
                );
            }
        } else {
            q.options = [];
            q.answer = null;
        }

        q.marks = questionMarks[index];
        q.keywords = q.keywords.filter(
            keyword => typeof keyword === "string"
        );
    });

    return questions;
}

// BUILD QUESTION GENERATION PROMPT

function buildQuestionPrompt(notes, difficulty, researchContext) {
    return `
You are PrepPilot AI, an adaptive technical interview
and viva preparation assistant.

Generate EXACTLY 12 unique questions based primarily
on the student's study notes.

DIFFICULTY: ${difficulty}

SUPPLEMENTARY RESEARCH:
${researchContext || "No supplementary research available."}

QUESTION ORDER — USE THESE EXACT JSON TYPE VALUES:

1. type: "mcq"
2. type: "mcq"
3. type: "mcq"
4. type: "mcq"
5. type: "written"
6. type: "written"
7. type: "technical"
8. type: "technical"
9. type: "speaking"
10. type: "speaking"
11. type: "trap"
12. type: "trap"

IMPORTANT: The type values are case-sensitive.
Do not use alternative names such as "trap_question",
"technical_reasoning", or "speaking_interview".

MARKS:

Questions 1-4: 5 marks each.
Question 5: 12 marks.
Question 6: 13 marks.
Question 7: 12 marks.
Question 8: 13 marks.
Questions 9-10: 10 marks each.
Questions 11-12: 5 marks each.

TOTAL: 100 MARKS.

IMPORTANT:

- Return exactly 12 questions.
- Follow the exact order above.
- MCQs must have exactly four options.
- MCQ answer must be an integer from 0 to 3.
- Non-MCQ options must be [].
- Non-MCQ answer must be null.
- Every question must have a meaningful topic.
- Every question must have an explanation or expected answer points in "why".
- Every question must have a keywords array.
- Every question must have an "expectedAnswer" field.
- For non-MCQ questions, expectedAnswer must contain
  the key concepts and important points of a good answer.
- Expected answers must be accurate and based primarily
  on the student's notes.
- Evaluate understanding, not exact wording.
- Do not repeat questions.
- Trap questions must test misconceptions and tricky concepts.
- Speaking questions must resemble real technical interviews.
- Technical questions must test application and reasoning.
- Do not invent information unsupported by the notes.

RETURN ONLY VALID JSON:

{
  "questions": [
    {
      "type": "mcq",
      "topic": "Topic name",
      "q": "Question text",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "answer": 0,
      "why": "Explanation",
      "expectedAnswer": "The correct concept or answer with important points.",
      "marks": 5,
      "placeholder": "",
      "keywords": ["keyword1", "keyword2"]
    }
  ]
}

The example shows the structure only.
Your actual response must contain all 12 questions.

STUDENT NOTES:
${notes.slice(0, 12000)}
`;
}

// GROQ GENERATION

async function generateWithGroq(prompt) {
    if (!groq) {
        throw new Error("Groq API key is not configured.");
    }

    const MAX_ATTEMPTS = 3;
    let lastError;

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
        try {
            console.log(`Groq generation attempt ${attempt}/${MAX_ATTEMPTS}`);

            const response = await groq.chat.completions.create({
                model: MODEL,

                messages: [
                    {
                        role: "system",
                        content:
                            "You are PrepPilot AI. Return valid JSON only. Generate exactly 12 questions in the requested order."
                    },
                    {
                        role: "user",
                        content: prompt
                    }
                ],

                response_format: {
                    type: "json_object"
                },

                temperature: 0.2,
                max_tokens: 5000
            });

            const choice = response.choices?.[0];
            const content = choice?.message?.content;

            console.log("Groq finish reason:", choice?.finish_reason);

            if (!content) {
                throw new Error("Groq returned an empty response.");
            }

            const result = JSON.parse(content);

            const questions = validateGeneratedQuestions(
                result.questions
            );

            console.log("Groq generated all 12 valid questions.");

            return questions;

        } catch (error) {
            lastError = error;

            console.error(
                `Groq attempt ${attempt} failed:`,
                error.message
            );
        }
    }

    throw new Error(
        `Groq failed after ${MAX_ATTEMPTS} attempts: ${lastError?.message}`
    );
}

// GEMINI BACKUP GENERATION

async function generateWithGemini(prompt) {
    if (!gemini) {
        throw new Error("Gemini API key is not configured.");
    }

    const MAX_ATTEMPTS = 2;
    let lastError;

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
        try {
            console.log(`Gemini generation attempt ${attempt}/${MAX_ATTEMPTS}`);

            const response = await gemini.models.generateContent({
                model: GEMINI_MODEL,

                contents: prompt,

                config: {
                    responseMimeType: "application/json",
                    temperature: 0.2
                }
            });

            const content = response.text;

            if (!content) {
                throw new Error("Gemini returned an empty response.");
            }

            const result = JSON.parse(content);

            const questions = validateGeneratedQuestions(
                result.questions
            );

            console.log("Gemini generated all 12 valid questions.");

            return questions;

        } catch (error) {
            lastError = error;

            console.error(
                `Gemini attempt ${attempt} failed:`,
                error.message
            );
        }
    }

    throw new Error(
        `Gemini failed after ${MAX_ATTEMPTS} attempts: ${lastError?.message}`
    );
}

// NEW AI HELPERS - NOTES AND PRACTICE

async function generateNewFeatureWithGroq(prompt) {
    if (!groq) {
        throw new Error("Groq is unavailable.");
    }

    const response = await groq.chat.completions.create({
        model: MODEL,
        messages: [
            {
                role: "system",
                content: "You are PrepPilot AI. Return valid JSON only. Follow the exact JSON structure requested."
            },
            {
                role: "user",
                content: prompt
            }
        ],
        response_format: {
            type: "json_object"
        },
        temperature: 0.3,
        max_tokens: 6000
    });

    const content = response.choices?.[0]?.message?.content;

    if (!content) {
        throw new Error("Groq returned an empty response.");
    }

    return JSON.parse(content);
}


async function generateNewFeatureWithGemini(prompt) {
    if (!gemini) {
        throw new Error("Gemini is unavailable.");
    }

    const response = await gemini.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
            responseMimeType: "application/json",
            temperature: 0.3,
            maxOutputTokens: 6000
        }
    });

    if (!response.text) {
        throw new Error("Gemini returned an empty response.");
    }

    return JSON.parse(response.text);
}

// GENERATE NOTES API
app.post("/api/generate-notes", async (req, res) => {
    try {
        const { topic, material = "" } = req.body;

        if (
            typeof topic !== "string" ||
            typeof material !== "string" ||
            (!topic.trim() && !material.trim())
        ) {
            return res.status(400).json({
                success: false,
                error: "Please enter a topic or study material."
            });
        }

        if (topic.length > 300 || material.length > 20000) {
            return res.status(400).json({
                success: false,
                error: "Input is too long."
            });
        }

        const prompt = `
You are PrepPilot AI, an educational notes generator.

Create organised, student-friendly technical notes.

TOPIC:
${topic.trim() || "Based on supplied material"}

STUDY MATERIAL:
${material.trim() || "No additional material provided."}

INSTRUCTIONS:
1. Use clear headings and subheadings.
2. Explain concepts in simple language.
3. Include definitions and important points.
4. Include examples where useful.
5. Use bullet points and numbered lists.
6. Include a short summary.
7. Prioritise supplied study material.
8. Return valid JSON only.

FORMAT:
{
  "notes": "Complete notes in Markdown format"
}
`;

        let result;
        let aiProvider;

        try {
            result = await generateNewFeatureWithGroq(prompt);
            aiProvider = "Groq";
        } catch (groqError) {
            console.error("Groq notes generation failed:", groqError.message);

            result = await generateNewFeatureWithGemini(prompt);
            aiProvider = "Gemini";
        }

        if (
            !result ||
            typeof result.notes !== "string" ||
            !result.notes.trim()
        ) {
            throw new Error("Invalid notes response.");
        }

        return res.json({
            success: true,
            notes: result.notes,
            aiProvider
        });

    } catch (error) {
        console.error("Generate notes error:", error.message);

        return res.status(500).json({
            success: false,
            error: "Unable to generate notes. Please try again."
        });
    }
});

// PRACTICE QUESTIONS API
app.post("/api/generate-practice-questions", async (req, res) => {
    try {
        const {
            notes,
            difficulty = "medium",
            count = 10
        } = req.body;

        const questionCount = Number(count);

        if (
            typeof notes !== "string" ||
            notes.trim().length < 20
        ) {
            return res.status(400).json({
                success: false,
                error: "Please provide sufficient study notes."
            });
        }

        if (
            notes.length > 20000 ||
            !["easy", "medium", "hard"].includes(difficulty) ||
            ![5, 10, 15].includes(questionCount)
        ) {
            return res.status(400).json({
                success: false,
                error: "Invalid difficulty or question count."
            });
        }

        const prompt = `
You are PrepPilot AI, a technical practice question generator.

Generate exactly ${questionCount} questions.

DIFFICULTY: ${difficulty}

STUDENT NOTES:
${notes}

RULES:
1. Generate questions based on the supplied notes.
2. Cover different concepts.
3. Avoid duplicate questions.
4. Match the selected difficulty.
5. Include conceptual and application-based questions.
6. Provide a correct answer and explanation.

Return valid JSON only:

{
  "questions": [
    {
      "question": "Question text",
      "answer": "Correct answer",
      "explanation": "Explanation"
    }
  ]
}

Generate exactly ${questionCount} questions.
`;

        let result;
        let aiProvider;

        try {
            result = await generateNewFeatureWithGroq(prompt);
            aiProvider = "Groq";
        } catch (groqError) {
            console.error(
                "Groq practice generation failed:",
                groqError.message
            );

            result = await generateNewFeatureWithGemini(prompt);
            aiProvider = "Gemini";
        }

        const questions = result?.questions;

        if (
            !Array.isArray(questions) ||
            questions.length !== questionCount ||
            questions.some(q =>
                !q ||
                typeof q.question !== "string" ||
                typeof q.answer !== "string" ||
                typeof q.explanation !== "string"
            )
        ) {
            throw new Error("Invalid practice question response.");
        }

        return res.json({
            success: true,
            questions,
            aiProvider
        });

    } catch (error) {
        console.error("Practice generation error:", error.message);

        return res.status(500).json({
            success: false,
            error: "Unable to generate practice questions. Please try again."
        });
    }
});

// QUESTION GENERATION API
app.post("/api/generate-questions", async (req, res) => {
    try {
        const {
            notes,
            difficulty = "hard",
            count = 12,
            includeResearch = false
        } = req.body;

        if (
            !notes ||
            typeof notes !== "string" ||
            notes.trim().length < 20
        ) {
            return res.status(400).json({
                success: false,
                error: "Please provide sufficient study notes."
            });
        }

        if (Number(count) !== 12) {
            return res.status(400).json({
                success: false,
                error: "This assessment requires exactly 12 questions."
            });
        }

        // Optional Olostep research
        let sources = [];
        let researchContext = "";

        if (includeResearch === true) {
            try {
                sources = await searchOlostep(
                    `Find reliable educational explanations related to: ${notes.slice(0, 500)}`
                );
                console.log("Olostep sources received:", sources.length);

                researchContext = sources.map(source =>
                    `Title: ${source.title}
URL: ${source.url}
Description: ${source.description}
Content: ${source.content.slice(0, 2000)}`
                ).join("\n\n");

            } catch (error) {
                console.error(
                    "Olostep research skipped:",
                    error.message
                );
            }
        }

        const prompt = buildQuestionPrompt(
            notes,
            difficulty,
            researchContext
        );

        let questions;
        let aiProvider;

        // Try Groq first
        try {
            questions = await generateWithGroq(prompt);
            aiProvider = "Groq";

        } catch (groqError) {
            console.error(
                "Groq unavailable. Switching to Gemini:",
                groqError.message
            );

            // Gemini backup
            try {
                questions = await generateWithGemini(prompt);
                aiProvider = "Gemini";

            } catch (geminiError) {
                console.error(
                    "Gemini also failed:",
                    geminiError.message
                );

                throw new Error(
                    "Both Groq and Gemini failed to generate valid questions."
                );
            }
        }

        res.json({
            success: true,
            questions,
            sources,
            aiProvider,
            totalMarks: 100
        });

    } catch (error) {
        console.error("Question generation error:", error.message);

        res.status(500).json({
            success: false,
            error: "Unable to generate questions. Please try again."
        });
    }
});

// AI ANSWER EVALUATION & SERVER STARTUP
// AI NOTES GENERATOR
app.post("/api/generate-notes", async (req, res) => {
    try {
        const { topic, material = "" } = req.body;

        if (
            typeof topic !== "string" ||
            !topic.trim() ||
            typeof material !== "string"
        ) {
            return res.status(400).json({
                success: false,
                error: "Please enter a topic or valid study material."
            });
        }

        if (topic.length > 300 || material.length > 20000) {
            return res.status(400).json({
                success: false,
                error: "The topic or study material is too long."
            });
        }

        if (!material.trim() && topic.trim().length < 3) {
            return res.status(400).json({
                success: false,
                error: "Please provide a meaningful topic."
            });
        }

        const prompt = `
You are PrepPilot AI, an educational notes generator.

Create clear, well-organised study notes for a Computer Engineering student.

TOPIC:
${topic.trim()}

STUDY MATERIAL:
${material.trim() || "No additional material provided."}

INSTRUCTIONS:
1. Use clear headings and subheadings.
2. Explain concepts in simple language.
3. Include important definitions and key points.
4. Include examples wherever useful.
5. Use numbered lists and bullet points.
6. Highlight important technical terms.
7. Include a short summary at the end.
8. Do not invent facts or references.
9. If source material is supplied, prioritise it.
10. Return the notes as readable Markdown.
`;

        let generatedNotes;
        let aiProvider;

        try {
            generatedNotes = await generateWithGroq(prompt);
            aiProvider = "Groq";
        } catch (groqError) {
            console.error("Groq notes generation failed:", groqError.message);

            generatedNotes = await generateWithGemini(prompt);
            aiProvider = "Gemini";
        }

        if (typeof generatedNotes !== "string" || !generatedNotes.trim()) {
            throw new Error("The AI returned empty notes.");
        }

        return res.json({
            success: true,
            notes: generatedNotes,
            aiProvider
        });

    } catch (error) {
        console.error("Notes generation error:", error.message);

        return res.status(500).json({
            success: false,
            error: "Unable to generate notes. Please try again."
        });
    }
});

// PRACTICE QUESTION GENERATOR
app.post("/api/generate-practice-questions", async (req, res) => {
    try {
        const {
            notes,
            difficulty = "medium",
            count = 10
        } = req.body;

        const allowedDifficulties = ["easy", "medium", "hard"];
        const questionCount = Number(count);

        if (
            typeof notes !== "string" ||
            notes.trim().length < 20
        ) {
            return res.status(400).json({
                success: false,
                error: "Please provide sufficient study notes."
            });
        }

        if (
            notes.length > 20000 ||
            !allowedDifficulties.includes(difficulty) ||
            ![5, 10, 15].includes(questionCount)
        ) {
            return res.status(400).json({
                success: false,
                error: "Invalid difficulty, question count, or notes length."
            });
        }

        const prompt = `
You are PrepPilot AI, a technical practice question generator.

Generate exactly ${questionCount} practice questions.

DIFFICULTY:
${difficulty}

STUDENT NOTES:
${notes}

RULES:
1. Generate questions only from the supplied notes.
2. Match the requested difficulty.
3. Cover different concepts.
4. Avoid duplicate questions.
5. Use a mixture of conceptual and application-based questions.
6. Include a correct answer and a short explanation for each question.

Return valid JSON only in this format:

{
  "questions": [
    {
      "question": "Question text",
      "answer": "Correct answer",
      "explanation": "Short explanation"
    }
  ]
}

Return exactly ${questionCount} questions.
`;

        let result;
        let aiProvider;

        try {
            result = await generateWithGroq(prompt);
            aiProvider = "Groq";
        } catch (groqError) {
            console.error("Groq practice generation failed:", groqError.message);

            result = await generateWithGemini(prompt);
            aiProvider = "Gemini";
        }

        // Parse the generated JSON
        if (typeof result === "string") {
            result = JSON.parse(result);
        }

        const questions = result.questions;

        if (
            !Array.isArray(questions) ||
            questions.length !== questionCount ||
            questions.some(q =>
                !q ||
                typeof q.question !== "string" ||
                typeof q.answer !== "string" ||
                typeof q.explanation !== "string"
            )
        ) {
            throw new Error("AI returned an invalid practice question set.");
        }

        return res.json({
            success: true,
            questions,
            aiProvider
        });

    } catch (error) {
        console.error("Practice question error:", error.message);

        return res.status(500).json({
            success: false,
            error: "Unable to generate practice questions. Please try again."
        });
    }
});

// AI ANSWER EVALUATION API
app.post("/api/evaluate-answer", async (req, res) => {
    const {
        question,
        answer,
        expectedAnswer,
        keywords,
        maxMarks
    } = req.body;

    if (
        !question ||
        typeof answer !== "string" ||
        !answer.trim() ||
        !Number.isFinite(Number(maxMarks)) ||
        Number(maxMarks) <= 0
    ) {
        return res.status(400).json({
            success: false,
            error: "Valid question, answer and maximum marks are required."
        });
    }

    const marks = Number(maxMarks);

    const evaluationPrompt = `
You are PrepPilot AI, a fair technical interview and viva evaluator.

Evaluate the student's answer against the complete question.

RULES:
1. Identify every requirement in the question.
2. Award marks proportionally for correctness and completeness.
3. Accept technically correct alternative wording.
4. Give partial marks for partially correct answers.
5. Do not reward irrelevant length.
6. Use expected answers and keywords as guidance.
7. Do not invent requirements.
8. Explain strengths and missing concepts.
9. Provide a complete, student-friendly suggested answer.
10. Score must be between 0 and ${marks}.

Return valid JSON only:

{
  "score": 0,
  "maxMarks": ${marks},
  "feedback": "Detailed feedback",
  "strengths": ["Strength"],
  "improvements": ["Improvement"],
  "suggestedAnswer": "Complete model answer"
}

QUESTION:
${question}

STUDENT ANSWER:
${answer}

EXPECTED ANSWER:
${expectedAnswer || "Not provided"}

KEYWORDS:
${Array.isArray(keywords) ? keywords.join(", ") : "Not provided"}
`;

    let provider = "";

    try {
        let result;

        // Try Groq first
        if (groq) {
            try {
                const response = await groq.chat.completions.create({
                    model: MODEL,
                    messages: [
                        {
                            role: "user",
                            content: evaluationPrompt
                        }
                    ],
                    response_format: {
                        type: "json_object"
                    },
                    temperature: 0.2,
                    max_tokens: 2000
                });

                const content = response.choices?.[0]?.message?.content;

                if (!content) {
                    throw new Error("Groq returned an empty response.");
                }

                result = JSON.parse(content);
                provider = "Groq";

            } catch (groqError) {
                console.error(
                    "Groq evaluation failed. Trying Gemini:",
                    groqError.message
                );
            }
        }

        // Gemini fallback
        if (!result && gemini) {
            const response = await gemini.models.generateContent({
                model: "gemini-3.5-flash-lite",
                contents: evaluationPrompt,
                config: {
                    responseMimeType: "application/json",
                    temperature: 0.2,
                    maxOutputTokens: 2000
                }
            });

            const content = response.text;

            if (!content) {
                throw new Error("Gemini returned an empty response.");
            }

            result = JSON.parse(content);
            provider = "Gemini";
        }

        if (!result) {
            throw new Error("Both AI evaluation providers are unavailable.");
        }

        const score = Number(result.score);

        if (!Number.isFinite(score)) {
            throw new Error("Invalid evaluation score.");
        }

        const evaluation = {
            score: Math.max(0, Math.min(score, marks)),
            maxMarks: marks,
            feedback: String(result.feedback || "No feedback available."),
            strengths: Array.isArray(result.strengths)
                ? result.strengths
                : [],
            improvements: Array.isArray(result.improvements)
                ? result.improvements
                : [],
            suggestedAnswer: String(result.suggestedAnswer || "")
        };

        return res.json({
            success: true,
            aiProvider: provider,
            evaluation
        });

    } catch (error) {
        console.error("Evaluation error:", error.message);

        return res.status(500).json({
            success: false,
            error: "Unable to evaluate this answer. Please try again."
        });
    }
});

// SERVER HEALTH CHECK

app.get("/api/health", (req, res) => {
    res.json({
        status: "running",
        application: "PrepPilot AI",
        aiProviders: {
            groq: Boolean(groq),
            gemini: Boolean(gemini),
            olostep: Boolean(process.env.OLOSTEP_API_KEY)
        },
        database: Boolean(db)
    });
});

// SERVER STARTUP

async function startServer() {
    try {
        await connectMongoDB();

        app.listen(PORT, () => {
            console.log("--------------------------------");
            console.log("PrepPilot AI V2 backend running");
            console.log(`http://localhost:${PORT}`);
            console.log("Groq:", groq ? "Available" : "Not configured");
            console.log("Gemini:", gemini ? "Available" : "Not configured");
            console.log(
                "Olostep:",
                process.env.OLOSTEP_API_KEY ? "Available" : "Not configured"
            );
            console.log("--------------------------------");
        });

    } catch (error) {
        console.error("Server startup failed:", error.message);
        process.exit(1);
    }
}

startServer();

