const express = require("express");
const authRoutes = require("./routes/auth");
const dns = require("dns");
const mongoose = require("mongoose");
const cors = require("cors");
const multer = require("multer");
const fs = require("fs");
const path = require("path");
const pdfParse = require("pdf-parse");
const { GoogleGenAI } = require("@google/genai");


require("dotenv").config();

const app = express();
app.use(express.json());
app.use(cors());

app.use("/api/auth", authRoutes);
const PORT = process.env.PORT || 5000;
dns.setServers(["8.8.8.8", "1.1.1.1"]);

app.use(cors());
app.use(express.json({ limit: "10mb" }));

// Gemini setup
if (!process.env.GEMINI_API_KEY) {
  console.warn("WARNING: GEMINI_API_KEY is missing from server/.env");
}

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

const GEMINI_MODEL = "gemini-flash-lite-latest";

// Resume upload configuration
const uploadDir = path.join(__dirname, "uploads");

if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const upload = multer({
  dest: uploadDir,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const isPdf =
      file.mimetype === "application/pdf" ||
      path.extname(file.originalname).toLowerCase() === ".pdf";

    if (isPdf) {
      cb(null, true);
    } else {
      cb(new Error("Please upload a PDF file only"));
    }
  },
});

// Persistent question history
const historyFile = path.join(__dirname, "question-history.json");

function readQuestionHistory() {
  try {
    if (!fs.existsSync(historyFile)) return {};
    return JSON.parse(fs.readFileSync(historyFile, "utf8"));
  } catch (error) {
    console.error("Could not read question history:", error.message);
    return {};
  }
}

function saveQuestionHistory(history) {
  fs.writeFileSync(
    historyFile,
    JSON.stringify(history, null, 2),
    "utf8"
  );
}

function normalizeQuestion(question) {
  return String(question || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function parseGeminiJson(text) {
  const cleaned = String(text || "")
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");

  return JSON.parse(cleaned);
}

// Home route
app.get("/", (req, res) => {
  res.send("PrepForge Backend is running!");
});

// Upload resume and extract PDF text
app.post("/upload-resume", upload.single("resume"), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({
      message: "Please upload a PDF resume",
    });
  }

  let parser;

  try {
    const pdfBuffer = fs.readFileSync(req.file.path);

    parser = new pdfParse.PDFParse({
      data: pdfBuffer,
    });

    const result = await parser.getText();
    const resumeText = result.text || "";

    console.log(
      "Extracted resume characters:",
      resumeText.length
    );

    if (!resumeText.trim()) {
      return res.status(400).json({
        message:
          "No text found. This may be a scanned PDF; try a text-based PDF.",
      });
    }

    return res.json({
      message: "Resume uploaded and text extracted successfully!",
      filename: req.file.originalname,
      resumeText,
    });
  } catch (error) {
    console.error("PDF extraction error:", error);

    return res.status(500).json({
      message: "Unable to extract text from PDF",
    });
  } finally {
    if (parser) {
      try {
        await parser.destroy();
      } catch (error) {
        console.error("PDF cleanup error:", error.message);
      }
    }

    if (req.file && fs.existsSync(req.file.path)) {
      try {
        fs.unlinkSync(req.file.path);
      } catch (error) {
        console.error("File cleanup error:", error.message);
      }
    }
  }
});

// Recommend job roles from resume text
app.post("/recommend-roles", (req, res) => {
  const { resumeText } = req.body;

  if (typeof resumeText !== "string" || !resumeText.trim()) {
    return res.status(400).json({
      message: "Valid resume text is required",
    });
  }

  const text = resumeText.toLowerCase();
  const roles = [];

  if (
    ["html", "css", "javascript", "react", "frontend"]
      .some((skill) => text.includes(skill))
  ) {
    roles.push("Frontend Developer");
  }

  if (
    ["node.js", "express", "backend", "api development"]
      .some((skill) => text.includes(skill))
  ) {
    roles.push("Backend Developer");
  }

  if (
    ["react", "node.js", "express"].some((skill) => text.includes(skill)) &&
    ["html", "javascript", "api", "backend"].some((skill) =>
      text.includes(skill)
    )
  ) {
    roles.push("Full Stack Developer");
  }

  if (
    ["python", "pandas", "numpy", "machine learning"]
      .some((skill) => text.includes(skill))
  ) {
    roles.push("Python Developer");
  }

  if (
    ["sql", "tableau", "power bi", "data analysis", "pandas"]
      .some((skill) => text.includes(skill))
  ) {
    roles.push("Data Analyst");
  }

  if (
    ["machine learning", "predictive model", "scikit-learn", "tensorflow"]
      .some((skill) => text.includes(skill))
  ) {
    roles.push("Machine Learning Engineer");
  }

  if (roles.length === 0) {
    roles.push("Entry-Level Software Developer");
  }

  return res.json({
    message: "Job roles recommended successfully!",
    recommendedRoles: [...new Set(roles)],
  });
});

// Generate practice questions
app.post("/generate-practice", async (req, res) => {
  try {
    const {
      resumeText,
      role,
      module,
      difficulty,
      previousQuestions = [],
    } = req.body;

    if (
      typeof resumeText !== "string" ||
      !resumeText.trim() ||
      typeof role !== "string" ||
      !role.trim()
    ) {
      return res.status(400).json({
        message: "Resume text and job role are required.",
      });
    }

    const type = String(module || "").toLowerCase();
    const allowedModules = [
      "technical",
      "aptitude",
      "verbal",
      "voice",
    ];

    if (!allowedModules.includes(type)) {
      return res.status(400).json({
        message: "Invalid practice module.",
      });
    }

    const level = String(difficulty || "").toLowerCase();

    if (!["easy", "medium", "hard"].includes(level)) {
      return res.status(400).json({
        message: "Difficulty must be Easy, Medium, or Hard.",
      });
    }

    if (!Array.isArray(previousQuestions)) {
      return res.status(400).json({
        message: "previousQuestions must be an array.",
      });
    }

    const selectedRole = role.trim();
    const historyKey = `${selectedRole}|${type}|${level}`;

    const history = readQuestionHistory();
    const savedQuestions = history[historyKey] || [];

    const exclusions = [
      ...savedQuestions,
      ...previousQuestions.filter(
        (item) => typeof item === "string"
      ),
    ];

    const uniqueExclusions = [
      ...new Set(
        exclusions.map(normalizeQuestion).filter(Boolean)
      ),
    ];

    const moduleInstructions = {
      technical:
        "Create technical interview MCQs relevant to this job role. Cover programming, DSA, computer science fundamentals, frameworks, tools, APIs, databases, and practical scenarios. Use resume skills where relevant.",

      aptitude:
        "Create placement-style aptitude MCQs covering quantitative aptitude, logical reasoning, analytical reasoning, and data interpretation.",

      verbal:
        "Create verbal ability MCQs covering grammar, vocabulary, sentence correction, fill-in-the-blanks, reading comprehension, and verbal reasoning.",

      voice:
        "Create open-ended spoken interview prompts tailored to the candidate's resume and selected job role. Do not create MCQs.",
    };

    const isVoice = type === "voice";

    const outputShape = isVoice
      ? `{
          "questions": [
            { "question": "Open-ended interview question" }
          ]
        }`
      : `{
          "questions": [
            {
              "question": "Question text",
              "options": ["Option A", "Option B", "Option C", "Option D"],
              "answer": "Exact text of correct option",
              "explanation": "Short explanation"
            }
          ]
        }`;

    const prompt = `
You are an expert placement interviewer for PrepForge.

CANDIDATE JOB ROLE: ${selectedRole}
PRACTICE MODULE: ${type}
DIFFICULTY: ${level}
NUMBER OF QUESTIONS: exactly 30

RESUME:
${resumeText.slice(0, 14000)}

TASK:
${moduleInstructions[type]}

DIFFICULTY RULES:
- Easy: fundamental concepts and straightforward questions.
- Medium: applied concepts and moderate complexity.
- Hard: advanced concepts and realistic interview scenarios.

ANTI-REPETITION:
Do not repeat or closely paraphrase any question in this list.

EXCLUDED QUESTIONS:
${JSON.stringify(uniqueExclusions.slice(-300))}

OUTPUT RULES:
- Return exactly 30 distinct questions.
- Tailor questions to the selected role and resume.
- Return valid JSON only.
- ${
      isVoice
        ? "Return only open-ended questions without options or answers."
        : "Include exactly 4 options, one correct answer matching an option, and an explanation."
    }

Required JSON shape:
${outputShape}
`;

    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
      },
    });

    const generated = parseGeminiJson(response.text);

    if (
      !generated ||
      !Array.isArray(generated.questions) ||
      generated.questions.length !== 30
    ) {
      throw new Error(
        "AI did not return exactly 30 questions. Please try again."
      );
    }

    const questions = generated.questions.map((item, index) => {
      if (
        !item ||
        typeof item.question !== "string" ||
        !item.question.trim()
      ) {
        throw new Error(`Question ${index + 1} is invalid.`);
      }

      if (isVoice) {
        return {
          question: item.question.trim(),
        };
      }

      if (
        !Array.isArray(item.options) ||
        item.options.length !== 4 ||
        typeof item.answer !== "string" ||
        !item.options.includes(item.answer) ||
        typeof item.explanation !== "string"
      ) {
        throw new Error(
          `AI returned an invalid MCQ at question ${index + 1}.`
        );
      }

      return {
        question: item.question.trim(),
        options: item.options.map(String),
        answer: item.answer,
        explanation: item.explanation,
      };
    });

    const updated = [
      ...savedQuestions,
      ...questions.map((item) => item.question),
    ];

    history[historyKey] = [
      ...new Set(updated.map((item) => item.trim())),
    ].slice(-300);

    saveQuestionHistory(history);

    return res.status(200).json({
      message: "Practice questions generated successfully!",
      module: type,
      role: selectedRole,
      difficulty: level,
      questions,
    });
  } catch (error) {
    console.error("Question generation error:", error);

    return res.status(500).json({
      message:
        error.message ||
        "Something went wrong while generating questions.",
    });
  }
});

// Start conversational AI voice interview
app.post("/voice-interview/start", async (req, res) => {
  try {
    const { resumeText, role, difficulty } = req.body;

    if (
      typeof resumeText !== "string" ||
      !resumeText.trim() ||
      typeof role !== "string" ||
      !role.trim()
    ) {
      return res.status(400).json({
        message: "Resume text and job role are required.",
      });
    }

   
const prompt = `
You are an expert professional interviewer for PrepForge.

Candidate role: ${role}
Difficulty: ${difficulty || "medium"}

Candidate resume:
${resumeText.slice(0, 12000)}

TASK:
1. Greet the candidate professionally.
2. Introduce yourself as their AI interviewer.
3. Ask exactly ONE relevant opening interview question.
4. Tailor the question to the candidate's resume and selected job role.
5. Keep the greeting natural and concise.

Return valid JSON only:
{
  "greeting": "Hello! Welcome to your interview. I will be asking you some questions.",
  "question": "Tell me about yourself and your experience."
}
`;

    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
      },
    });

    const data = parseGeminiJson(response.text);

    if (!data.greeting || !data.question) {
      throw new Error(
        "AI could not create the opening question."
      );
    }

    return res.json({
      greeting: data.greeting,
      question: data.question,
    });
  } catch (error) {
    console.error("Voice interview start error:", error);

    return res.status(500).json({
      message:
        error.message ||
        "Could not start the voice interview.",
    });
  }
});

// Process candidate answer and ask the next question
app.post("/voice-interview/respond", async (req, res) => {
  try {
    const {
      resumeText,
      role,
      difficulty,
      conversation = [],
      userAnswer,
    } = req.body;

    if (
      typeof resumeText !== "string" ||
      !resumeText.trim() ||
      typeof role !== "string" ||
      !role.trim()
    ) {
      return res.status(400).json({
        message: "Resume text and job role are required.",
      });
    }

    if (
      typeof userAnswer !== "string" ||
      !userAnswer.trim()
    ) {
      return res.status(400).json({
        message: "Please provide an answer before continuing.",
      });
    }

    if (!Array.isArray(conversation)) {
      return res.status(400).json({
        message: "Conversation must be an array.",
      });
    }

    const safeConversation = conversation
  .slice(-20)
  .map((item) => ({
    role: item.role === "user" ? "Candidate" : "Interviewer",
    content: String(item.content || "").slice(0, 2500),
  }));

   const prompt = `
You are an expert professional interviewer evaluating a candidate.

Candidate role: ${role}
Difficulty: ${difficulty || "medium"}

Candidate resume:
${resumeText.slice(0, 12000)}

Conversation so far:
${JSON.stringify(safeConversation)}

Candidate's latest answer:
${userAnswer.slice(0, 5000)}

TASK:
1. Evaluate only the latest answer.
2. Give constructive feedback.
3. Score technical accuracy from 0 to 10.
4. Score relevance from 0 to 10.
5. Score clarity from 0 to 10.
6. Score communication from 0 to 10.
7. Give a natural interviewer response.
8. Ask exactly ONE next interview question.

Return valid JSON only:
{
  "feedback": "Constructive feedback",
  "technicalAccuracy": 7,
  "relevance": 8,
  "clarity": 7,
  "communication": 8,
  "interviewerResponse": "Natural response",
  "nextQuestion": "Next interview question"
}
`;

    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
      },
    });

    const data = parseGeminiJson(response.text);

    if (
      !data.feedback ||
      !data.interviewerResponse ||
      !data.nextQuestion
    ) {
      throw new Error(
        "AI returned an incomplete interview response."
      );
    }

    const scores = {
  technicalAccuracy: Number(data.technicalAccuracy),
  relevance: Number(data.relevance),
  clarity: Number(data.clarity),
  communication: Number(data.communication),
};

for (const score of Object.values(scores)) {
  if (!Number.isFinite(score) || score < 0 || score > 10) {
    throw new Error("AI returned invalid evaluation scores.");
  }
}

const overallScore = Math.round(
  (Object.values(scores).reduce((sum, score) => sum + score, 0) / 40) * 100
);

return res.json({
  feedback: data.feedback,
  ...scores,
  overallScore,
  interviewerResponse: data.interviewerResponse,
  nextQuestion: data.nextQuestion,
});
  } catch (error) {
    console.error("Voice interview response error:", error);

    return res.status(500).json({
      message:
        error.message ||
        "Could not process your answer.",
    });
  }
});

// Handle Multer and server errors
app.use((error, req, res, next) => {
  if (
    error instanceof multer.MulterError ||
    error.message === "Please upload a PDF file only"
  ) {
    return res.status(400).json({
      message: error.message,
    });
  }

  console.error("Server error:", error);

  return res.status(500).json({
    message: "An unexpected server error occurred.",
  });
});

// Start backend server
// Connect MongoDB and start backend server
async function startServer() {
  try {
    if (!process.env.MONGO_URI) {
      throw new Error("MONGO_URI is missing from server/.env");
    }

    await mongoose.connect(process.env.MONGO_URI);

    console.log("MongoDB Atlas connected successfully!");

    app.listen(PORT, () => {
      console.log(
        `PrepForge Backend running at http://localhost:${PORT}`
      );
    });
  } catch (error) {
    console.error("MongoDB connection failed:", error.message);
    process.exit(1);
  }
}

startServer();