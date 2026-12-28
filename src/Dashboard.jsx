import { useEffect, useRef, useState } from "react";
import "./App.css";

const API = "https://prepforge-backend-syzd.onrender.com";
const HISTORY_KEY = "prepforgeHistory";

const modules = [
  ["💻", "Technical Interview", "technical"],
  ["🧠", "Aptitude Practice", "aptitude"],
  ["📚", "Verbal Ability", "verbal"],
  ["🎙️", "Voice Interview", "voice"],
];

function App() {
  const [activeTab, setActiveTab] = useState("Dashboard");

  const [resume, setResume] = useState(null);
  const [resumeText, setResumeText] = useState("");
  const [message, setMessage] = useState("");
  const [recommendedRoles, setRecommendedRoles] = useState([]);
  const [selectedRole, setSelectedRole] = useState("");
  const [loading, setLoading] = useState(false);

  const [currentModule, setCurrentModule] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [questions, setQuestions] = useState([]);
  const [questionsLoading, setQuestionsLoading] = useState(false);
  const [questionMessage, setQuestionMessage] = useState("");
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [answers, setAnswers] = useState({});
  const [voiceAnswers, setVoiceAnswers] = useState({});
  const [testStarted, setTestStarted] = useState(false);
  const [testSubmitted, setTestSubmitted] = useState(false);
  const [result, setResult] = useState(null);

  const [timeLeft, setTimeLeft] = useState(60 * 60);
  const [listening, setListening] = useState(false);
  const [voiceInterviewActive, setVoiceInterviewActive] = useState(false);
  const [voiceInterviewLoading, setVoiceInterviewLoading] = useState(false);
  const [voiceInterviewMessages, setVoiceInterviewMessages] = useState([]);
  const [voiceDraft, setVoiceDraft] = useState("");
  const [voiceFeedback, setVoiceFeedback] = useState([]);
  const [voiceScores, setVoiceScores] = useState([]);
  const [voiceTurnCount, setVoiceTurnCount] = useState(0);
  const recognitionRef = useRef(null);


  const [interviewHistory, setInterviewHistory] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
    } catch {
      return [];
    }
  });

  const handleResumeUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (
      file.type !== "application/pdf" &&
      !file.name.toLowerCase().endsWith(".pdf")
    ) {
      setMessage("Please upload a PDF file.");
      e.target.value = "";
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setMessage("Resume must be smaller than 5 MB.");
      e.target.value = "";
      return;
    }

    setResume(file);
    setMessage("Uploading resume...");
    setRecommendedRoles([]);
    setResumeText("");
    setSelectedRole("");
    setDifficulty("");
    setQuestions([]);
    setTestStarted(false);
    setTestSubmitted(false);
    setResult(null);
    setLoading(true);

    const formData = new FormData();
    formData.append("resume", file);

    try {
      const uploadResponse = await fetch(`${API}/upload-resume`, {
        method: "POST",
        body: formData,
      });
      const uploadData = await uploadResponse.json();

      if (!uploadResponse.ok) {
        throw new Error(uploadData.message || "Resume upload failed.");
      }
      if (!uploadData.resumeText?.trim()) {
        throw new Error("No readable text found in the resume.");
      }

      setMessage("Finding suitable job roles...");
      const roleResponse = await fetch(`${API}/recommend-roles`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resumeText: uploadData.resumeText }),
      });
      const roleData = await roleResponse.json();

      if (!roleResponse.ok) {
        throw new Error(roleData.message || "Could not recommend roles.");
      }

      setResumeText(uploadData.resumeText);
      setRecommendedRoles(
        Array.isArray(roleData.recommendedRoles)
          ? roleData.recommendedRoles
          : []
      );
      setMessage("Resume analyzed successfully!");
    } catch (error) {
      setMessage(
        `${error.message || "Something went wrong"} Please check your backend server.`
      );
    } finally {
      setLoading(false);
    }
  };

  // Select a module first. The test starts only after difficulty is selected.
  const openPracticeSetup = (moduleName, role = selectedRole) => {
    if (!resumeText) {
      setQuestionMessage("Please upload your resume first.");
      setActiveTab("Resume & Roles");
      return;
    }
    if (!role) {
      setQuestionMessage("Please select a job role first.");
      setActiveTab("Resume & Roles");
      return;
    }

    const moduleInfo = modules.find((item) => item[1] === moduleName);
    if (!moduleInfo) return;

    setSelectedRole(role);
    setCurrentModule(moduleInfo[2]);
    setDifficulty("");
    setQuestions([]);
    setAnswers({});
    setVoiceAnswers({});
    setCurrentQuestion(0);
    setTimeLeft(60 * 60);
    setTestStarted(false);
    setTestSubmitted(false);
    setResult(null);
    setVoiceInterviewActive(false);
    setVoiceInterviewMessages([]);
    setVoiceFeedback([]);
    setVoiceDraft("");
    setQuestionMessage("");
    setActiveTab(moduleName);
  };

  const speakInterviewer = (text) => {
    if (!("speechSynthesis" in window) || !text) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "en-IN";
    utterance.rate = 0.95;
    window.speechSynthesis.speak(utterance);
  };

  const startConversationalVoiceInterview = async () => {
    setVoiceInterviewLoading(true);
    setVoiceInterviewActive(false);
    setVoiceInterviewMessages([]);
    setVoiceFeedback([]);
    setVoiceScores([]);
    setVoiceDraft("");
    setVoiceTurnCount(0);
    setQuestionMessage("Starting your AI interviewer...");
    try {
      const response = await fetch(`${API}/voice-interview/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resumeText, role: selectedRole, difficulty }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Could not start the interview.");
      const opening = `${data.greeting} ${data.question}`;
      setVoiceInterviewMessages([{ role: "assistant", content: opening }]);
      setVoiceInterviewActive(true);
      setQuestionMessage("");
      speakInterviewer(opening);
    } catch (error) {
      setQuestionMessage(error.message || "Could not start the voice interview.");
    } finally {
      setVoiceInterviewLoading(false);
    }
  };

  const submitVoiceInterviewAnswer = async () => {
    const answer = voiceDraft.trim();
    if (!answer || voiceInterviewLoading) return;
    const updatedConversation = [...voiceInterviewMessages, { role: "user", content: answer }];
    setVoiceInterviewMessages(updatedConversation);
    setVoiceDraft("");
    setVoiceInterviewLoading(true);
    try {
      const response = await fetch(`${API}/voice-interview/respond`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resumeText,
          role: selectedRole,
          difficulty,
          conversation: voiceInterviewMessages,
          userAnswer: answer,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Could not process your answer.");
      const interviewerText = `${data.interviewerResponse} ${data.nextQuestion}`;
      setVoiceFeedback((previous) => [...previous, data.feedback]);
      setVoiceScores((previous) => [
  ...previous,
  {
    technicalAccuracy: data.technicalAccuracy,
    relevance: data.relevance,
    clarity: data.clarity,
    communication: data.communication,
    overallScore: data.overallScore,
  },
]);
      setVoiceInterviewMessages((previous) => [...previous, { role: "assistant", content: interviewerText }]);
      setVoiceTurnCount((previous) => previous + 1);
      speakInterviewer(interviewerText);
    } catch (error) {
      // Keep the answer in the conversation so the candidate can retry or continue.
      setVoiceInterviewMessages((previous) => previous.slice(0, -1));
      setVoiceDraft(answer);
      setQuestionMessage(error.message || "Could not process your answer.");
    } finally {
      setVoiceInterviewLoading(false);
    }
  };

  const startConversationalListening = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setQuestionMessage("Speech recognition is not supported here. Please use Chrome or type your answer.");
      return;
    }
    if (recognitionRef.current) recognitionRef.current.stop();
    const recognition = new SpeechRecognition();
    recognition.lang = "en-IN";
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.onstart = () => setListening(true);
    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || "";
      setVoiceDraft((previous) => previous ? `${previous} ${transcript}` : transcript);
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition;
    try { recognition.start(); } catch { setListening(false); }
  };

  const endConversationalVoiceInterview = () => {
    if (recognitionRef.current) recognitionRef.current.stop();
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    const answered = voiceInterviewMessages.filter((item) => item.role === "user").length;
    const percentage = voiceScores.length
  ? Math.round(
      voiceScores.reduce((sum, item) => sum + item.overallScore, 0) /
        voiceScores.length
    )
  : 0;
    const voiceResult = {
  voice: true,
  conversational: true,
  total: answered,
  answered,
  unanswered: 0,
  percentage,
  feedback: voiceFeedback,
  voiceScores,
};
    setResult(voiceResult);
    setTestSubmitted(true);
    setVoiceInterviewActive(false);
    saveInterviewHistory({
      id: Date.now(),
      date: new Date().toLocaleString(),
      role: selectedRole,
      module: "Voice Interview",
      difficulty,
     score: `${percentage}%`,
percentage: percentage,
      answered,
      unanswered: 0,
      voice: true,
    });
  };

  const handleStartPractice = async () => {
    if (!resumeText) {
      setQuestionMessage("Please upload your resume first.");
      setActiveTab("Resume & Roles");
      return;
    }
    if (!selectedRole) {
      setQuestionMessage("Please select a job role first.");
      setActiveTab("Resume & Roles");
      return;
    }
    if (!currentModule) {
      setQuestionMessage("Please select a practice module.");
      return;
    }
    if (!difficulty) {
      setQuestionMessage("Please select Easy, Medium, or Hard first.");
      return;
    }

    if (currentModule === "voice") {
      await startConversationalVoiceInterview();
      return;
    }

    setQuestions([]);
    setAnswers({});
    setVoiceAnswers({});
    setCurrentQuestion(0);
    setTimeLeft(60 * 60);
    setTestStarted(false);
    setTestSubmitted(false);
    setResult(null);
    setQuestionMessage("Generating your questions...");
    setQuestionsLoading(true);

    try {
      const response = await fetch(`${API}/generate-practice`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resumeText,
          role: selectedRole,
          module: currentModule,
          difficulty,
        }),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to generate questions.");
      }
      if (!Array.isArray(data.questions) || data.questions.length !== 30) {
        throw new Error(
          `Expected 30 questions, but received ${
            Array.isArray(data.questions) ? data.questions.length : 0
          }.`
        );
      }
      if (
        currentModule !== "voice" &&
        data.questions.some(
          (item) =>
            !item.question ||
            !Array.isArray(item.options) ||
            item.options.length < 2 ||
            !item.answer
        )
      ) {
        throw new Error("Some generated MCQs are incomplete. Please try again.");
      }
      if (
        currentModule === "voice" &&
        data.questions.some((item) => !item.question)
      ) {
        throw new Error("Some generated voice prompts are incomplete.");
      }

      setQuestions(data.questions);
      setQuestionMessage("");
      setTestStarted(true);
    } catch (error) {
      setQuestionMessage(error.message || "Could not generate questions.");
    } finally {
      setQuestionsLoading(false);
    }
  };

  const saveInterviewHistory = (session) => {
    setInterviewHistory((previous) => {
      const updated = [session, ...previous];
      try {
        localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
      } catch {
        // Keep the in-memory history even if browser storage is unavailable.
      }
      return updated;
    });
  };

  const handleSubmitTest = () => {
    if (!testStarted || testSubmitted) return;

    setTestStarted(false);
    setTestSubmitted(true);

    const moduleName =
      modules.find((item) => item[2] === currentModule)?.[1] || currentModule;

    if (currentModule === "voice") {
      const answered = Object.values(voiceAnswers).filter(
        (answer) => typeof answer === "string" && answer.trim()
      ).length;
      const voiceResult = {
        total: questions.length,
        answered,
        unanswered: questions.length - answered,
        voice: true,
      };
      setResult(voiceResult);

      saveInterviewHistory({
        id: Date.now(),
        date: new Date().toLocaleString(),
        role: selectedRole,
        module: moduleName,
        difficulty,
        score: `${answered}/${questions.length} answered`,
        percentage: questions.length
          ? Math.round((answered / questions.length) * 100)
          : 0,
        answered,
        unanswered: questions.length - answered,
        voice: true,
      });
      return;
    }

    let correct = 0;
    let wrong = 0;
    let unanswered = 0;

    questions.forEach((item, index) => {
      const selected = answers[index];
      if (!selected) unanswered++;
      else if (selected === item.answer) correct++;
      else wrong++;
    });

    const percentage = questions.length
      ? Math.round((correct / questions.length) * 100)
      : 0;

    const testResult = {
      total: questions.length,
      correct,
      wrong,
      unanswered,
      percentage,
      score: `${correct}/${questions.length}`,
      voice: false,
    };
    setResult(testResult);

    saveInterviewHistory({
      id: Date.now(),
      date: new Date().toLocaleString(),
      role: selectedRole,
      module: moduleName,
      difficulty,
      score: testResult.score,
      percentage,
      correct,
      wrong,
      unanswered,
      voice: false,
    });
  };

  useEffect(() => {
    if (!testStarted || testSubmitted) return;
    if (timeLeft <= 0) {
      handleSubmitTest();
      return;
    }

    const timerId = setTimeout(() => {
      setTimeLeft((previous) => Math.max(0, previous - 1));
    }, 1000);

    return () => clearTimeout(timerId);
  }, [testStarted, testSubmitted, timeLeft]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleAnswer = (option) => {
    setAnswers((previous) => ({
      ...previous,
      [currentQuestion]: option,
    }));
  };

  const handleVoiceAnswer = (value) => {
    setVoiceAnswers((previous) => ({
      ...previous,
      [currentQuestion]: value,
    }));
  };

  const startListening = () => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      alert(
        "Speech recognition is not supported in this browser. Please use Chrome or type your answer."
      );
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = "en-IN";
    recognition.continuous = false;
    recognition.interimResults = false;

    recognition.onstart = () => setListening(true);
    recognition.onresult = (event) => {
      const spokenText = event.results?.[0]?.[0]?.transcript || "";
      if (!spokenText) return;
      setVoiceAnswers((previous) => ({
        ...previous,
        [currentQuestion]: previous[currentQuestion]
          ? `${previous[currentQuestion]} ${spokenText}`
          : spokenText,
      }));
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);

    try {
      recognition.start();
    } catch {
      setListening(false);
    }
  };

  const formatTime = (seconds) => {
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    return [hrs, mins, secs]
      .map((value) => String(value).padStart(2, "0"))
      .join(":");
  };

  const restartPractice = () => {
    const moduleName = modules.find((item) => item[2] === currentModule)?.[1];
    if (moduleName) openPracticeSetup(moduleName, selectedRole);
  };

  const question = questions[currentQuestion];
  const answeredCount =
    currentModule === "voice"
      ? Object.values(voiceAnswers).filter(
          (answer) => typeof answer === "string" && answer.trim()
        ).length
      : Object.keys(answers).length;
  const isPracticePage = modules.some((item) => item[1] === activeTab);

  return (
    <div className={testStarted ? "app test-mode" : "app"}>
      {!testStarted && (
        
<aside className="sidebar">
  <h2 className="sidebar-logo">
    <span>⚡</span> PrepForge
  </h2>

  <p className="sidebar-label">WORKSPACE</p>

  {[
    ["🏠", "Dashboard"],
    ["📄", "Resume & Roles"],
    ["💻", "Technical Interview"],
    ["🧠", "Aptitude Practice"],
    ["📚", "Verbal Ability"],
    ["🎙️", "Voice Interview"],
    ["📋", "Interview History"],
    ["📊", "Performance"],
  ].map(([icon, item]) => (
    <button
      key={item}
      className={activeTab === item ? "active" : ""}
      onClick={() => {
        setQuestionMessage("");
        setActiveTab(item);
      }}
    >
      <span className="nav-icon">{icon}</span>
      <span>{item}</span>
    </button>
  ))}
</aside>

      )}

      <main className="main">
        {!testStarted && (
         
<div className="dashboard-hero">
  <div className="hero-content">
    <span className="hero-tag">✦ YOUR AI INTERVIEW COMPANION</span>

    <h1>Welcome back to PrepForge!</h1>

    <p>
      Build confidence, sharpen your skills, and get interview-ready
      with your personal AI-powered preparation platform.
    </p>

    <button
      className="hero-button"
      onClick={() => setActiveTab("Resume & Roles")}
    >
      Start Preparing <span>→</span>
    </button>
  </div>

  <div className="hero-visual">
    <div className="hero-orbit">
      <span>✦</span>
      <div className="hero-ai-icon">🤖</div>
    </div>
    <div className="hero-floating-card">
      <span>⚡</span>
      AI-Powered Learning
    </div>
  </div>
</div>

        )}

        {activeTab === "Dashboard" && !testStarted && (
          <>
            <section className="stats">
              <div className="card">
                <h3>Total Interviews</h3>
                <h2>{interviewHistory.length}</h2>
              </div>
              <div className="card">
                <h3>Average Score</h3>
                <h2>
                  {interviewHistory.length
                    ? `${Math.round(
                        interviewHistory.reduce(
                          (sum, item) => sum + (item.percentage || 0),
                          0
                        ) / interviewHistory.length
                      )}%`
                    : "0%"}
                </h2>
              </div>
              <div className="card">
                <h3>Practice Streak</h3>
                <h2>—</h2>
              </div>
            </section>

            <section className="resume">
              <h2>Welcome to your interview workspace!</h2>
              <p>Upload your resume and choose a job role to begin.</p>
              <button onClick={() => setActiveTab("Resume & Roles")}>
                Upload Resume
              </button>
            </section>

            <section className="resume">
              <h2>Practice Modules</h2>
              <div className="modules">
                {modules.map((item) => (
                  <div className="card" key={item[2]}>
                    <h3>
                      {item[0]} {item[1]}
                    </h3>
                    <p>{item[2]}</p>
                    <button onClick={() => openPracticeSetup(item[1])}>
                      Start Practice
                    </button>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}

        {activeTab === "Resume & Roles" && !testStarted && (
          <>
          <div className="page-banner resume-banner">
  <div>
    <span className="page-eyebrow">SMART RESUME ANALYSIS</span>
    <h1>Build Your Career Path</h1>
    <p>Upload your resume and discover job opportunities that match your skills.</p>
  </div>
  <div className="banner-icon">📄</div>
</div>
            <section className="resume">
              <h2>Resume Intelligence</h2>
              <p>
                Upload your PDF resume to get suitable job recommendations.
              </p>
              <input
                type="file"
                accept=".pdf,application/pdf"
                onChange={handleResumeUpload}
                disabled={loading}
              />
              {resume && <p>Selected Resume: {resume.name}</p>}
              {message && <p>{message}</p>}
              {loading && <p>Analyzing your resume...</p>}
            </section>

            {recommendedRoles.length > 0 && (
              <section className="resume">
                <h2>Recommended Job Roles 🎯</h2>
                <div className="modules">
                  {recommendedRoles.map((role) => (
                    <div className="card" key={role}>
                      <h3>💼 {role}</h3>
                      <p>This role matches some skills in your resume.</p>
                     <button
  onClick={() => {
    setSelectedRole(role);
    setQuestionMessage("");
    setActiveTab("Choose Interview Type");
  }}
>
  Choose Interview Type
</button>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
        {activeTab === "Choose Interview Type" && (
  <section className="resume">
    <h2>Choose Your Interview Type 🎯</h2>

    <h3>Selected Role: {selectedRole}</h3>

    <p>
      Select the type of interview you want to practice.
    </p>

    <div className="modules">
      {modules.map((item) => (
        <div className="card" key={item[2]}>
          <h2>{item[0]}</h2>
          <h3>{item[1]}</h3>

          <p>
            {item[2] === "technical"
              ? "Practice coding, DSA and technical concepts."
              : item[2] === "aptitude"
              ? "Practice quantitative and logical reasoning."
              : item[2] === "verbal"
              ? "Practice grammar, vocabulary and comprehension."
              : "Practice answering interview questions using your voice."}
          </p>

          <button
            onClick={() => openPracticeSetup(item[1], selectedRole)}
          >
            Select This Type
          </button>
        </div>
      ))}
    </div>

    <button onClick={() => setActiveTab("Resume & Roles")}>
      Back to Job Roles
    </button>
  </section>
  
)}  


        {isPracticePage && (
          <section className="resume">
            {!testStarted && !voiceInterviewActive && (
  <div className="page-banner practice-banner">
    <div>
      <span className="page-eyebrow">AI POWERED PRACTICE</span>
      <h1>
        {activeTab === "Technical Interview"
          ? "Master Technical Interviews"
          : activeTab === "Aptitude Practice"
          ? "Sharpen Your Aptitude Skills"
          : activeTab === "Verbal Ability"
          ? "Improve Your Communication"
          : "Meet Your AI Interviewer"}
      </h1>
      <p>
        Practice smarter, improve your skills and prepare for your next opportunity.
      </p>
    </div>
    <div className="banner-icon">
      {currentModule === "technical" ? "💻" :
       currentModule === "aptitude" ? "🧠" :
       currentModule === "verbal" ? "📚" : "🎙️"}
    </div>
  </div>
)}
            {!testStarted && !voiceInterviewActive && (
              <>
                <h2>{activeTab}</h2>
                {selectedRole && <p>Selected role: {selectedRole}</p>}

                {!testSubmitted && (
                  <div className="difficulty-section">
                    <h3>Select Difficulty</h3>
                    <select
                      value={difficulty}
                      onChange={(e) => {
                        setDifficulty(e.target.value);
                        setQuestionMessage("");
                      }}
                      disabled={questionsLoading}
                    >
                      <option value="">Choose difficulty</option>
                      <option value="easy">Easy</option>
                      <option value="medium">Medium</option>
                      <option value="hard">Hard</option>
                    </select>
                    <p>
                      {currentModule === "voice"
                        ? "Have a live conversation with an AI interviewer. It will ask one question at a time and respond to your answers."
                        : "You will receive 30 questions based on your selected difficulty."}
                    </p>
                    <button
                      onClick={handleStartPractice}
                      disabled={questionsLoading || voiceInterviewLoading || !difficulty}
                    >
                      {voiceInterviewLoading
                        ? "Starting Interview..."
                        : questionsLoading
                        ? "Generating Questions..."
                        : currentModule === "voice" ? "Start Voice Interview" : `Start ${activeTab}`}
                    </button>
                  </div>
                )}

                {questionMessage && <p>{questionMessage}</p>}
                {questionsLoading && (
                  <p>Generating your questions. Please wait...</p>
                )}
              </>
            )}

            {currentModule === "voice" && voiceInterviewActive && !testSubmitted && (
              <div className="voice-interview-screen">
                <div className="card">
                  <h2>🎙️ Live AI Interview</h2>
                  <p><strong>Role:</strong> {selectedRole} · <strong>Difficulty:</strong> {difficulty}</p>
                  <p>The AI interviewer will speak to you. Answer naturally using your microphone or type below.</p>
                  <div className="voice-chat" style={{ display: "flex", flexDirection: "column", gap: "12px", margin: "20px 0" }}>
                    {voiceInterviewMessages.map((item, index) => (
                      <div key={index} className="card" style={{ alignSelf: item.role === "user" ? "flex-end" : "flex-start", maxWidth: "85%" }}>
                        <strong>{item.role === "user" ? "You" : "🤖 AI Interviewer"}</strong>
                        <p>{item.content}</p>
                      </div>
                    ))}
                  </div>
                  {voiceFeedback.length > 0 && (
                    <div className="card">
                      <h3>Feedback on your answers</h3>
                      {voiceFeedback.map((item, index) => <p key={index}>• {item}</p>)}
                    </div>
                  )}
                  <textarea
                    rows="4"
                    value={voiceDraft}
                    onChange={(e) => setVoiceDraft(e.target.value)}
                    placeholder="Speak your answer or type it here..."
                    disabled={voiceInterviewLoading}
                  />
                  <div className="question-actions">
                    <button onClick={startConversationalListening} disabled={listening || voiceInterviewLoading}>
                      {listening ? "Listening..." : "🎙️ Speak Answer"}
                    </button>
                    <button onClick={submitVoiceInterviewAnswer} disabled={!voiceDraft.trim() || voiceInterviewLoading}>
                      {voiceInterviewLoading ? "AI is thinking..." : "Send Answer"}
                    </button>
                    <button className="submit-test-button" onClick={endConversationalVoiceInterview} disabled={voiceInterviewLoading}>
                      End Interview
                    </button>
                  </div>
                  {voiceInterviewLoading && <p>🤖 Your interviewer is preparing a response...</p>}
                  {questionMessage && <p>{questionMessage}</p>}
                  <p><small>Answers completed: {voiceTurnCount}</small></p>
                </div>
              </div>
            )}

            {testStarted && question && (
              <div className="exam-screen">
                <div className="test-header">
                  <div>
                    <h2>{activeTab}</h2>
                    <p>
                      {selectedRole} · {difficulty.toUpperCase()}
                    </p>
                  </div>
                  <div className="exam-timer">
                    <span>Time remaining</span>
                    <strong>⏱️ {formatTime(timeLeft)}</strong>
                  </div>
                </div>

                <div className="exam-progress">
                  <span>
                    Question {currentQuestion + 1} of {questions.length}
                  </span>
                  <span>
                    Answered: {answeredCount}/{questions.length}
                  </span>
                </div>

                <div className="question-layout">
                  <div className="question-navigation">
                    <h3>Question Navigator</h3>
                    <div className="question-grid">
                      {questions.map((item, index) => {
                        const isAnswered =
                          currentModule === "voice"
                            ? Boolean(voiceAnswers[index]?.trim())
                            : Boolean(answers[index]);
                        return (
                          <button
                            key={index}
                            className={[
                              currentQuestion === index ? "current" : "",
                              isAnswered ? "answered" : "",
                            ]
                              .filter(Boolean)
                              .join(" ")}
                            onClick={() => setCurrentQuestion(index)}
                          >
                            {index + 1}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="question-content">
                    <h3>
                      Q{currentQuestion + 1}. {question.question}
                    </h3>

                    {Array.isArray(question.options) && (
                      <div className="options">
                        {question.options.map((option, index) => (
                          <label
                            key={index}
                            className={
                              answers[currentQuestion] === option
                                ? "option selected-option"
                                : "option"
                            }
                          >
                            <input
                              type="radio"
                              name={`question-${currentQuestion}`}
                              value={option}
                              checked={answers[currentQuestion] === option}
                              onChange={() => handleAnswer(option)}
                            />
                            {option}
                          </label>
                        ))}
                      </div>
                    )}

                    {!Array.isArray(question.options) && (
                      <div className="voice-answer">
                        <textarea
                          rows="6"
                          placeholder="Type your answer or use the microphone..."
                          value={voiceAnswers[currentQuestion] || ""}
                          onChange={(e) =>
                            handleVoiceAnswer(e.target.value)
                          }
                        />
                        <button
                          onClick={startListening}
                          disabled={listening}
                        >
                          {listening ? "Listening..." : "🎙️ Speak Answer"}
                        </button>
                      </div>
                    )}

                    <div className="question-actions">
                      <button
                        disabled={currentQuestion === 0}
                        onClick={() =>
                          setCurrentQuestion((previous) => previous - 1)
                        }
                      >
                        Previous
                      </button>
                      <button
                        disabled={currentQuestion === questions.length - 1}
                        onClick={() =>
                          setCurrentQuestion((previous) => previous + 1)
                        }
                      >
                        Next
                      </button>
                      <button
                        onClick={() => {
                          if (currentModule === "voice") {
                            setVoiceAnswers((previous) => {
                              const updated = { ...previous };
                              delete updated[currentQuestion];
                              return updated;
                            });
                          } else {
                            setAnswers((previous) => {
                              const updated = { ...previous };
                              delete updated[currentQuestion];
                              return updated;
                            });
                          }
                          if (currentQuestion < questions.length - 1) {
                            setCurrentQuestion((previous) => previous + 1);
                          }
                        }}
                      >
                        Skip
                      </button>
                      <button
                        className="submit-test-button"
                        onClick={handleSubmitTest}
                      >
                        Submit Test
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {testSubmitted && result && (
              <div className="result-section">
                <h2>Test Results 🎉</h2>
                {result.voice ? (
                  <>
                    <h3>{result.conversational ? "AI Voice Interview Completed" : "Voice Practice Completed"}</h3>
                    <p>Answers completed: {result.answered}</p>
                    {result.conversational && (
  <>
    <h2>Overall Score: {result.percentage}%</h2>

    <h3>Category-wise Scores</h3>

    {result.voiceScores?.length > 0 && (
      <>
        <p>
          Technical Accuracy:{" "}
          {Math.round(result.voiceScores.reduce((sum, item) => sum + item.technicalAccuracy, 0) / result.voiceScores.length)}/10
        </p>

        <p>
          Relevance:{" "}
          {Math.round(result.voiceScores.reduce((sum, item) => sum + item.relevance, 0) / result.voiceScores.length)}/10
        </p>

        <p>
          Clarity:{" "}
          {Math.round(result.voiceScores.reduce((sum, item) => sum + item.clarity, 0) / result.voiceScores.length)}/10
        </p>

        <p>
          Communication:{" "}
          {Math.round(result.voiceScores.reduce((sum, item) => sum + item.communication, 0) / result.voiceScores.length)}/10
        </p>
      </>
    )}
  </>
)}
                    {result.conversational ? (
                      <>
                        <h3>Interviewer Feedback</h3>
                        {result.feedback?.length ? result.feedback.map((item, index) => <p key={index}>• {item}</p>) : <p>No feedback was generated.</p>}
                      </>
                    ) : (
                      <>
                        <p>Total prompts: {result.total}</p>
                        <p>Unanswered: {result.unanswered}</p>
                        <p>Voice answers are not automatically graded.</p>
                      </>
                    )}
                  </>
                ) : (
                  <>
                    <h3>Your Score: {result.score}</h3>
                    <h3>Percentage: {result.percentage}%</h3>
                    <p>Correct: {result.correct}</p>
                    <p>Wrong: {result.wrong}</p>
                    <p>Unanswered: {result.unanswered}</p>
                    <h3>Answer Review</h3>
                    {questions.map((item, index) => {
                      const selected = answers[index];
                      const isCorrect = selected === item.answer;
                      return (
                        <div className="card" key={index}>
                          <h4>
                            Q{index + 1}. {item.question}
                          </h4>
                          <p>Your answer: {selected || "Not answered"}</p>
                          <p>Correct answer: {item.answer}</p>
                          <p>
                            Result: {isCorrect ? "✅ Correct" : "❌ Incorrect"}
                          </p>
                          <p>
                            Explanation:{" "}
                            {item.explanation || "No explanation provided."}
                          </p>
                        </div>
                      );
                    })}
                  </>
                )}
                <button onClick={restartPractice}>Practice Again</button>
                <button onClick={() => setActiveTab("Dashboard")}>
                  Back to Dashboard
                </button>
              </div>
            )}
          </section>
        )}

       
        {activeTab === "Interview History" && !testStarted && (
          <section className="history-page">
            <div className="page-banner history-banner">
              <div>
                <span className="page-eyebrow">YOUR JOURNEY</span>
                <h1>Interview History</h1>
                <p>Every practice session brings you one step closer to success.</p>
              </div>
              <div className="banner-icon">📚</div>
            </div>

            <div className="history-summary">
              <div className="summary-card">
                <span className="summary-icon purple">📋</span>
                <div>
                  <p>Total Sessions</p>
                  <h2>{interviewHistory.length}</h2>
                </div>
              </div>
              <div className="summary-card">
                <span className="summary-icon orange">🎯</span>
                <div>
                  <p>Average Score</p>
                  <h2>
                    {interviewHistory.length
                      ? Math.round(
                          interviewHistory.reduce(
                            (sum, item) => sum + (Number(item.percentage) || 0),
                            0
                          ) / interviewHistory.length
                        )
                      : 0}%
                  </h2>
                </div>
              </div>
              <div className="summary-card">
                <span className="summary-icon green">🏆</span>
                <div>
                  <p>Best Score</p>
                  <h2>
                    {interviewHistory.length
                      ? Math.max(...interviewHistory.map(
                          item => Number(item.percentage) || 0
                        ))
                      : 0}%
                  </h2>
                </div>
              </div>
            </div>

            <div className="history-section">
              <div className="section-heading">
                <div>
                  <h2>Recent Practice Sessions</h2>
                  <p>Review your previous interview attempts and results.</p>
                </div>
                {interviewHistory.length > 0 && (
                  <button
                    className="clear-history-btn"
                    onClick={() => {
                      if (!window.confirm("Are you sure you want to clear all interview history?")) return;
                      setInterviewHistory([]);
                      localStorage.removeItem(HISTORY_KEY);
                    }}
                  >
                    🗑 Clear History
                  </button>
                )}
              </div>

              {interviewHistory.length === 0 ? (
                <div className="history-empty">
                  <div>📂</div>
                  <h3>No interviews yet</h3>
                  <p>Complete your first practice session to see your progress here.</p>
                  <button onClick={() => setActiveTab("Dashboard")}>
                    Explore Dashboard →
                  </button>
                </div>
              ) : (
                <div className="history-grid">
                  {interviewHistory.map((session) => {
                    const percentage = Math.max(
                      0,
                      Math.min(100, Number(session.percentage) || 0)
                    );

                    return (
                      <div className="history-card" key={session.id}>
                        <div className="history-card-top">
                          <span className="session-icon">
                            {session.voice ? "🎙️" :
                              session.module === "Technical Interview" ? "💻" :
                              session.module === "Aptitude Practice" ? "🧠" : "📚"}
                          </span>
                          <span className="session-badge">
                            {session.voice ? "Voice" : "Completed"}
                          </span>
                        </div>

                        <h3>{session.module}</h3>
                        <p className="session-role">{session.role || "Role not recorded"}</p>

                        <div className="session-details">
                          <span>⚡ {session.difficulty || "Not recorded"}</span>
                          <span>📅 {session.date}</span>
                        </div>

                        <div className="session-score-row">
                          <span>Performance score</span>
                          <strong>{percentage}%</strong>
                        </div>

                        <div className="score-track">
                          <div
                            className="score-fill"
                            style={{ width: `${percentage}%` }}
                          />
                        </div>

                        <div className="session-footer">
                          <span>
                            {session.voice
                              ? `${session.answered || 0} answers completed`
                              : `Correct: ${session.correct || 0} · Wrong: ${session.wrong || 0}`}
                          </span>
                          <span className="score-label">
                            {percentage >= 70 ? "Great work" :
                              percentage >= 40 ? "Keep improving" : "Keep practising"}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        )}

        {activeTab === "Performance" && !testStarted && (
          <section className="performance-page">
            <div className="page-banner performance-banner">
              <div>
                <span className="page-eyebrow">YOUR GROWTH JOURNEY</span>
                <h1>Performance Overview</h1>
                <p>Track your scores, understand your progress and keep improving.</p>
              </div>
              <div className="banner-icon">📈</div>
            </div>

            {(() => {
              const scores = [...interviewHistory].reverse().map(
                item => Math.max(0, Math.min(100, Number(item.percentage) || 0))
              );

              const average = scores.length
                ? Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length)
                : 0;

              const best = scores.length ? Math.max(...scores) : 0;
              const improvement = scores.length > 1
                ? scores[scores.length - 1] - scores[0]
                : 0;

              return (
                <>
                  <div className="performance-stats">
                    <div className="performance-stat purple-stat">
                      <span>📋</span>
                      <p>Tests Completed</p>
                      <h2>{interviewHistory.length}</h2>
                      <small>Total practice sessions</small>
                    </div>

                    <div className="performance-stat blue-stat">
                      <span>🎯</span>
                      <p>Average Score</p>
                      <h2>{average}%</h2>
                      <small>Across all sessions</small>
                    </div>

                    <div className="performance-stat orange-stat">
                      <span>🏆</span>
                      <p>Highest Score</p>
                      <h2>{best}%</h2>
                      <small>Your personal best</small>
                    </div>

                    <div className="performance-stat green-stat">
                      <span>📈</span>
                      <p>Score Improvement</p>
                      <h2>
                        {improvement > 0 ? "+" : ""}{improvement}%
                      </h2>
                      <small>
                        {scores.length > 1
                          ? "First to latest session"
                          : "Complete another session to compare"}
                      </small>
                    </div>
                  </div>

                  <div className="analytics-card">
                    <div className="section-heading">
                      <div>
                        <h2>Score Progress</h2>
                        <p>Your scores across completed practice sessions.</p>
                      </div>
                      <span className="chart-tag">INTERVIEW ANALYTICS</span>
                    </div>

                    {scores.length === 0 ? (
                      <div className="history-empty">
                        <div>📊</div>
                        <h3>Your analytics will appear here</h3>
                        <p>Complete a practice session to start tracking your scores.</p>
                        <button onClick={() => setActiveTab("Dashboard")}>
                          Start Practising →
                        </button>
                      </div>
                    ) : (
                      <div className="score-chart">
                        <div className="chart-y-labels">
                          <span>100%</span>
                          <span>75%</span>
                          <span>50%</span>
                          <span>25%</span>
                          <span>0%</span>
                        </div>
                        <div className="chart-area">
                          <div className="chart-grid-lines">
                            {[100, 75, 50, 25, 0].map(value => (
                              <div key={value} />
                            ))}
                          </div>
                          <div className="chart-bars">
                            {scores.map((score, index) => (
                              <div className="chart-bar-column" key={index}>
                                <strong>{score}%</strong>
                                <div className="chart-bar-space">
                                  <div
                                    className="chart-bar"
                                    style={{ height: `${Math.max(score, 2)}%` }}
                                    title={`Session ${index + 1}: ${score}%`}
                                  />
                                </div>
                                <span>Test {index + 1}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="analytics-card recent-performance">
                    <div className="section-heading">
                      <div>
                        <h2>Recent Performance</h2>
                        <p>A quick look at your latest attempts.</p>
                      </div>
                      <button onClick={() => setActiveTab("Interview History")}>
                        View History →
                      </button>
                    </div>

                    {interviewHistory.length === 0 ? (
                      <p>No sessions recorded yet.</p>
                    ) : (
                      [...interviewHistory].slice(0, 5).map(session => (
                        <div className="performance-row" key={session.id}>
                          <div>
                            <strong>{session.module}</strong>
                            <p>{session.role} · {session.difficulty}</p>
                          </div>
                          <div className="performance-row-score">
                            <strong>{Number(session.percentage) || 0}%</strong>
                            <div className="score-track">
                              <div
                                className="score-fill"
                                style={{
                                  width: `${Math.max(0, Math.min(100, Number(session.percentage) || 0))}%`
                                }}
                              />
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </>
              );
            })()}
          </section>
        )}


        {!testStarted && <footer>Currently selected: {activeTab}</footer>}
      </main>
    </div>
  );
}

export default App;
