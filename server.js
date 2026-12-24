
const express = require("express");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const cookieParser = require("cookie-parser");
const fs = require("fs");
const path = require("path");
const multer = require("multer");
require("dotenv").config();

// ============================================
// SERVER CONFIGURATION
// ============================================

const app = express();
const PORT = 3000;
const SECRET = process.env.JWT_SECRET;

if (!SECRET) {
    console.error("Missing JWT_SECRET in .env file.");
    process.exit(1);
}

if (!process.env.GEMINI_API_KEY) {
    console.error("Missing GEMINI_API_KEY in .env file.");
    process.exit(1);
}

app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

app.use(cors({
    origin: "http://127.0.0.1:8084",
    credentials: true
}));

// ============================================
// DATA FILES
// ============================================

const studentsFile = path.join(__dirname, "data", "students.json");
const administratorsFile = path.join(
    __dirname,
    "data",
    "administrators.json"
);
const learnersFile = path.join(__dirname, "data", "learners.json");
const submissionsFile = path.join(
    __dirname,
    "data",
    "submissions.json"
);
const studentActivityFile = path.join(
    __dirname,
    "data",
    "student_activity.json"
);

if (!fs.existsSync(studentActivityFile)) {
    fs.writeFileSync(studentActivityFile, "[]");
}

if (!fs.existsSync(submissionsFile)) {
    fs.writeFileSync(submissionsFile, "[]");
}
function getSubmissions() {
    return JSON.parse(
        fs.readFileSync(submissionsFile, "utf8")
    );
}

function saveSubmissions(submissions) {
    fs.writeFileSync(
        submissionsFile,
        JSON.stringify(submissions, null, 2)
    );
}
// ============================================
// STUDENT ACTIVITY RECORDING
// ============================================

function getStudentActivity() {
    return JSON.parse(
        fs.readFileSync(studentActivityFile, "utf8")
    );
}

function recordStudentActivity(activity) {
    const activities = getStudentActivity();

    activities.push({
        id: `ACT-${Date.now()}-${Math.round(Math.random() * 100000)}`,
        ...activity,
        created_at: new Date().toISOString()
    });

    // Keep the latest 5,000 activity records.
    if (activities.length > 5000) {
        activities.splice(0, activities.length - 5000);
    }

    fs.writeFileSync(
        studentActivityFile,
        JSON.stringify(activities, null, 2)
    );
}
// ============================================
// STUDENT WORK UPLOAD CONFIGURATION
// ============================================

const uploadsDirectory = path.join(__dirname, "uploads");

if (!fs.existsSync(uploadsDirectory)) {
    fs.mkdirSync(uploadsDirectory, { recursive: true });
}

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadsDirectory);
    },

    filename: (req, file, cb) => {
        const safeName = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
        const extension = path.extname(file.originalname).toLowerCase();

        cb(null, `${safeName}${extension}`);
    }
});

const upload = multer({
    storage,

    limits: {
        fileSize: 10 * 1024 * 1024
    },

    fileFilter: (req, file, cb) => {
        const allowedTypes = [
            ".jpg",
            ".jpeg",
            ".png",
            ".pdf"
        ];

        const extension = path.extname(file.originalname).toLowerCase();

        if (!allowedTypes.includes(extension)) {
            return cb(new Error("Only JPG, PNG and PDF files are allowed."));
        }

        cb(null, true);
    }
});

if (!fs.existsSync(studentsFile)) {
    fs.writeFileSync(studentsFile, "[]");
}
if (!fs.existsSync(administratorsFile)) {
    fs.writeFileSync(administratorsFile, "[]");
}

function getAdministrators() {
    return JSON.parse(
        fs.readFileSync(administratorsFile, "utf8")
    );
}

function saveAdministrators(administrators) {
    fs.writeFileSync(
        administratorsFile,
        JSON.stringify(administrators, null, 2)
    );
}

function getStudents() {
    return JSON.parse(fs.readFileSync(studentsFile, "utf8"));
}

function saveStudents(students) {
    fs.writeFileSync(
        studentsFile,
        JSON.stringify(students, null, 2)
    );
}

function getLearners() {
    if (!fs.existsSync(learnersFile)) {
        return [];
    }

    return JSON.parse(fs.readFileSync(learnersFile, "utf8"));
}

// ============================================
// GEMINI AI CONFIGURATION
// ============================================

let geminiClient;

async function getGeminiClient() {
    if (!geminiClient) {
        const { GoogleGenAI } = await import("@google/genai");

        geminiClient = new GoogleGenAI({
            apiKey: process.env.GEMINI_API_KEY
        });
    }

    return geminiClient;
}

// ============================================
// STUDENT AUTHENTICATION
// ============================================

function authenticateStudent(req, res, next) {
    try {
        const token = req.cookies.student_token;

        if (!token) {
            return res.status(401).json({
                message: "Please log in."
            });
        }

        const decoded = jwt.verify(token, SECRET);

        if (decoded.role !== "student") {
            return res.status(403).json({
                message: "Student access required."
            });
        }

        const student = getStudents().find(
            item =>
                item.admission_number === decoded.admission_number
        );

        if (!student) {
            return res.status(401).json({
                message: "Student account not found."
            });
        }

        req.student = student;
        next();

    } catch (error) {
        console.error("Student authentication error:", error);

        return res.status(401).json({
            message: "Session expired. Please log in again."
        });
    }
}

// ============================================
// DEMONSTRATION STUDENT
// ============================================

async function prepareDemoStudent() {
    const students = getStudents();

    if (!students.some(
        student => student.admission_number === "MI001"
    )) {
        const passwordHash = await bcrypt.hash(
            "Student@123",
            12
        );

        students.push({
            admission_number: "MI001",
            name: "Amina Hassan",
            password_hash: passwordHash,
            role: "student"
        });

        saveStudents(students);
    }
}
// ============================================
// PREPARE FIRST ADMINISTRATOR
// ============================================

async function prepareAdministrator() {
    const administrators = getAdministrators();

    if (administrators.length === 0) {
        const initialPassword = process.env.ADMIN_INITIAL_PASSWORD;

        if (!initialPassword || initialPassword.length < 12) {
            throw new Error(
                "Set ADMIN_INITIAL_PASSWORD in .env (minimum 12 characters)."
            );
        }

        const passwordHash = await bcrypt.hash(
            initialPassword,
            12
        );

        administrators.push({
            id: "ADM001",
            username: "admin",
            name: "System Administrator",
            password_hash: passwordHash,
            role: "admin"
        });

        saveAdministrators(administrators);

        console.log("Initial administrator account created.");
    }
}

// ============================================
// ADMINISTRATOR AUTHENTICATION
// ============================================

function authenticateAdmin(req, res, next) {
    try {
        const token = req.cookies.admin_token;

        if (!token) {
            return res.status(401).json({
                message: "Administrator login required."
            });
        }

        const decoded = jwt.verify(token, SECRET);

        if (decoded.role !== "admin") {
            return res.status(403).json({
                message: "Administrator access required."
            });
        }

        const administrator = getAdministrators().find(
            item =>
                item.id === decoded.id &&
                item.username === decoded.username
        );

        if (!administrator) {
            return res.status(401).json({
                message: "Administrator account not found."
            });
        }

        req.admin = administrator;
        next();

    } catch (error) {
        return res.status(401).json({
            message: "Administrator session expired. Please log in again."
        });
    }
}

// ============================================
// ADMINISTRATOR LOGIN
// ============================================

app.post("/api/admin/login", async (req, res) => {
    try {
        const username = String(req.body.username || "").trim();
        const password = String(req.body.password || "");

        if (!username || !password) {
            return res.status(400).json({
                message: "Username and password are required."
            });
        }

        const administrator = getAdministrators().find(
            item =>
                item.username.toLowerCase() === username.toLowerCase()
        );

        if (
            !administrator ||
            !(await bcrypt.compare(
                password,
                administrator.password_hash
            ))
        ) {
            return res.status(401).json({
                message: "Invalid administrator username or password."
            });
        }

        const token = jwt.sign(
            {
                id: administrator.id,
                username: administrator.username,
                role: "admin"
            },
            SECRET,
            { expiresIn: "2h" }
        );

        res.cookie("admin_token", token, {
            httpOnly: true,
            sameSite: "lax",
            secure: false,
            maxAge: 2 * 60 * 60 * 1000
        });

        return res.json({
            message: "Administrator login successful.",
            administrator: {
                username: administrator.username,
                name: administrator.name
            }
        });

    } catch (error) {
        console.error("Administrator login error:", error);

        return res.status(500).json({
            message: "Administrator login failed."
        });
    }
});

// ============================================
// CURRENT ADMINISTRATOR
// ============================================

app.get(
    "/api/admin/me",
    authenticateAdmin,
    (req, res) => {
        return res.json({
            administrator: {
                username: req.admin.username,
                name: req.admin.name,
                role: req.admin.role
            }
        });
    }
);

// ============================================
// ADMINISTRATOR LOGOUT
// ============================================

app.post("/api/admin/logout", authenticateAdmin, (req, res) => {
    res.clearCookie("admin_token", {
        httpOnly: true,
        sameSite: "lax",
        secure: false
    });

    return res.json({
        message: "Administrator logged out successfully."
    });
});

// ============================================
// ADMIN DASHBOARD STATISTICS
// ============================================

app.get(
    "/api/admin/dashboard",
    authenticateAdmin,
    (req, res) => {
        try {
            const students = getStudents();
            const submissions = getSubmissions();
            const activities = getStudentActivity();
            const learners = getLearners();

            const aiQuestions = activities.filter(
                item => item.event_type === "ai_question"
            ).length;

            const workSubmissions = activities.filter(
                item => item.event_type === "work_submission"
            ).length;

            const recentSubmissions = submissions
                .slice(-5)
                .reverse()
                .map(item => ({
                    id: item.id,
                    student_name: item.student_name,
                    admission_number: item.admission_number,
                    title: item.title,
                    subject: item.subject,
                    submitted_at: item.submitted_at,
                    status: item.status,
                    estimated_score: item.estimated_score ?? null,
                    maximum_marks: item.maximum_marks ?? null,
                    score_type: item.score_type || "Not Available"
                }));

            const recentActivity = activities
                .slice(-8)
                .reverse()
                .map(item => ({
                    id: item.id,
                    student_name: item.student_name,
                    admission_number: item.admission_number,
                    event_type: item.event_type,
                    question: item.question || null,
                    title: item.title || null,
                    subject: item.subject || null,
                    created_at: item.created_at
                }));

            return res.json({
                statistics: {
                    total_students: students.length,
                    total_submissions: submissions.length,
                    total_ai_questions: aiQuestions,
                    total_work_submissions: workSubmissions,
                    total_activity_records: activities.length,
                    total_learner_profiles: learners.length
                },
                recent_submissions: recentSubmissions,
                recent_activity: recentActivity
            });

        } catch (error) {
            console.error("Admin dashboard error:", error);

            return res.status(500).json({
                message: "Unable to load administrator dashboard."
            });
        }
    }
);

// ============================================
// STUDENT LOGIN
// ============================================

app.post("/api/login", async (req, res) => {
    try {
        const { admission_number, password } = req.body;

        if (!admission_number || !password) {
            return res.status(400).json({
                message: "Admission number and password are required."
            });
        }

        const student = getStudents().find(
            item =>
                item.admission_number.toLowerCase() ===
                admission_number.trim().toLowerCase()
        );

        if (
            !student ||
            !(await bcrypt.compare(
                password,
                student.password_hash
            ))
        ) {
            return res.status(401).json({
                message: "Invalid admission number or password."
            });
        }

        const token = jwt.sign(
            {
                admission_number: student.admission_number,
                role: "student"
            },
            SECRET,
            { expiresIn: "2h" }
        );

        res.cookie("student_token", token, {
            httpOnly: true,
            sameSite: "lax",
            secure: false,
            maxAge: 2 * 60 * 60 * 1000
        });

        return res.json({
            message: "Login successful.",
            student: {
                admission_number: student.admission_number,
                name: student.name
            }
        });

    } catch (error) {
        console.error("Login error:", error);

        return res.status(500).json({
            message: "Login failed."
        });
    }
});

// ============================================
// CURRENT STUDENT
// ============================================

app.get("/api/me", authenticateStudent, (req, res) => {
    res.json({
        student: {
            admission_number: req.student.admission_number,
            name: req.student.name
        }
    });
});

// ============================================
// STUDENT LEARNING INFORMATION
// ============================================

app.get("/api/my-learning", authenticateStudent, (req, res) => {
    try {
        const learner = getLearners().find(
            item =>
                item.admission_number.toLowerCase() ===
                req.student.admission_number.toLowerCase()
        );

        if (!learner) {
            return res.status(404).json({
                message: "No learning record found."
            });
        }

        return res.json({
            learner: {
                admission_number: learner.admission_number,
                name: learner.name,
                grade: learner.grade,
                pathway: learner.pathway,
                learning_area: learner.learning_area,
                average_score: learner.average_score,
                progress: learner.progress,
                strength: learner.strength,
                learning_gap: learner.learning_gap,
                recommended_revision: learner.recommended_revision
            }
        });

    } catch (error) {
        console.error("Learning information error:", error);

        return res.status(500).json({
            message: "Unable to load learning information."
        });
    }
});

// ============================================
// MWALIMU AI STUDENT CHAT
// ============================================

app.post(
    "/api/assistant/chat",
    authenticateStudent,
    async (req, res) => {
        try {
            const message = String(
                req.body.message || ""
            ).trim();

            if (!message) {
                return res.status(400).json({
                    message: "Please enter a question."
                });
            }

            if (message.length > 4000) {
                return res.status(400).json({
                    message: "Your question is too long. Please shorten it."
                });
            }

            const learner = getLearners().find(
                item =>
                    item.admission_number.toLowerCase() ===
                    req.student.admission_number.toLowerCase()
            );

            const learnerContext = learner
                ? `
Student name: ${learner.name}
Grade: ${learner.grade}
CBC pathway: ${learner.pathway}
Learning area: ${learner.learning_area}
Recorded average score: ${learner.average_score}%
Recorded progress: ${learner.progress}
Strength: ${learner.strength}
Learning gap: ${learner.learning_gap}
Revision recommendation: ${learner.recommended_revision}
`
                : `
Student name: ${req.student.name}
Admission number: ${req.student.admission_number}
`;

            // Validate conversation history.
            const history = Array.isArray(req.body.history)
                ? req.body.history.slice(-10)
                : [];

            const contents = history
                .filter(item =>
                    item &&
                    ["user", "model"].includes(item.role) &&
                    typeof item.text === "string"
                )
                .map(item => ({
                    role: item.role,
                    parts: [{
                        text: item.text.slice(0, 4000)
                    }]
                }));

            contents.push({
                role: "user",
                parts: [{ text: message }]
            });

            const ai = await getGeminiClient();

            const response = await ai.models.generateContent({
                model: "gemini-3.5-flash-lite",
                contents,
                config: {
                    systemInstruction: `

You are Mwalimu AI, a friendly, patient and intelligent educational tutor
for Kenyan CBC Senior School students in Grades 10, 11 and 12.

STUDENT LEARNING CONTEXT:
${learnerContext}

YOUR RESPONSIBILITIES:
1. Answer educational questions clearly and accurately.
2. Understand the student's actual question before answering.
3. Explain difficult concepts using simple, natural language.
4. Give relevant worked examples when useful.
5. Create practice questions when requested.
6. Help students understand concepts instead of memorising answers.
7. Adapt explanations to the student's grade and learning area.
8. Encourage critical thinking and independent learning.
9. Never invent student marks or school records.
10. Be honest when uncertain.
11. Remember the conversation context and respond naturally to follow-up questions.
12. If a question is unclear, politely ask the student to clarify.

RESPONSE FORMATTING RULES:
1. Use plain, clean and readable text.
2. DO NOT use asterisks (*) for bold, italic or decoration.
3. Avoid Markdown symbols such as **, *, ### and ---.
4. Use short headings written as normal text when necessary.
5. Use numbered steps for explanations.
6. Use simple bullet points only when necessary.
7. Write mathematical expressions clearly.
8. Avoid unnecessary headings and excessive spacing.
9. Never display Markdown formatting symbols literally.
10. Keep answers conversational and appropriate for a student.

TEACHING STYLE:
- Be patient, friendly and encouraging.
- Explain one concept at a time.
- Give examples relevant to Kenyan learners.
- When teaching, ask one practice question at a time.
- Wait for the student's response before moving to the next exercise.
- If the student makes a mistake, explain the mistake kindly.
- If the student says they do not understand, try a different explanation.
- Do not repeat the same explanation unnecessarily.

Your goal is to make learning simple, interactive and enjoyable.
                    `
                }
            });

            let answer = response.text || "";

            // Clean unwanted Markdown formatting.
            answer = answer
                .replace(/\*\*(.*?)\*\*/gs, "$1")
                .replace(/\*(.*?)\*/gs, "$1")
                .replace(/^#{1,6}\s*/gm, "")
                .replace(/^---+$/gm, "")
                .replace(/\\\*/g, "")
                .replace(/\\#/g, "")
                .replace(/\\-/g, "-")
                .replace(/&nbsp;/g, " ")
                .replace(/&#x20;/g, " ")
                .replace(/\n{3,}/g, "\n\n")
                .trim();
            if (!answer) {
                throw new Error(
                    "The AI did not return a text response."
                );
            }
// Record the student's AI learning activity.
try {
    recordStudentActivity({
        event_type: "ai_question",
        admission_number: req.student.admission_number,
        student_name: req.student.name,
        question: message,
        ai_response: answer
    });
} catch (activityError) {
    console.error(
        "Could not save student AI activity:",
        activityError
    );
}

            return res.json({
                answer,
                student: req.student.name
            });

        } catch (error) {
            console.error("MWALIMU AI ERROR:", error);

            return res.status(500).json({
                message: "Mwalimu AI could not respond.",
                debug: error.message || "Unknown Gemini error"
            });
        }
    }
);
// ============================================
// GET STUDENT WORK SUBMISSION HISTORY
// ============================================

app.get(
    "/api/work/my-submissions",
    authenticateStudent,
    (req, res) => {
        try {
            const submissions = getSubmissions();

            const mySubmissions = submissions
                .filter(
                    item =>
                        item.admission_number ===
                        req.student.admission_number
                )
                .map(item => ({
                    id: item.id,
                    title: item.title,
                    subject: item.subject,
                    original_filename: item.original_filename,
                    submitted_at: item.submitted_at,
                    status: item.status,
                    ai_feedback: item.ai_feedback,
estimated_score: item.estimated_score ?? null,
maximum_marks: item.maximum_marks ?? null,
score_type: item.score_type || "Not Available"
                }))
                .reverse();

            return res.json({
                submissions: mySubmissions
            });

        } catch (error) {
            console.error("SUBMISSION HISTORY ERROR:", error);

            return res.status(500).json({
                message: "Unable to load your submission history."
            });
        }
    }
);
// ============================================
// STUDENT LOGOUT
// ============================================

app.post("/api/logout", (req, res) => {
    res.clearCookie("student_token", {
        httpOnly: true,
        sameSite: "lax",
        secure: false
    });

    res.json({
        message: "Logged out successfully."
    });
});

// ============================================
// STUDENT WORK SUBMISSION

// ============================================
// STUDENT WORK SUBMISSION WITH IMMEDIATE AI REVIEW
// ============================================

app.post(
    "/api/work/upload",
    authenticateStudent,
    upload.single("workFile"),
    async (req, res) => {
        try {
            if (!req.file) {
                return res.status(400).json({
                    message: "Please select a file to upload."
                });
            }

            const { title, subject, instructions } = req.body;

            if (!title || !subject) {
                fs.unlinkSync(req.file.path);

                return res.status(400).json({
                    message: "Please provide the work title and subject."
                });
            }

            // Read the uploaded file.
            const fileBase64 = fs.readFileSync(
                req.file.path,
                { encoding: "base64" }
            );

            // Prepare the AI assessment instructions.
            const assessmentPrompt = `
You are Mwalimu AI, an educational assessment assistant
for Kenyan CBC Senior School students.

Assess the student's submitted assignment.

Assignment title: ${String(title).slice(0, 150)}
Subject: ${String(subject).slice(0, 100)}
Teacher instructions: ${String(instructions || "No additional instructions").slice(0, 2000)}

YOUR TASK:
1. Read the student's actual uploaded work carefully.
2. Identify the questions and answers.
3. Check the answers for accuracy.
4. Explain mistakes in simple language.
5. Show the correct answers where possible.
6. Give constructive recommendations.
7. Provide an estimated score only when the work contains
   enough information to justify one.
8. Clearly state that your score is an AI estimate, not
   an official teacher's mark.
9. Never invent answers or pretend to read unclear content.
10. If the file is unreadable, explain that clearly.

USE THIS RESPONSE STRUCTURE:

ASSIGNMENT REVIEW

Overall assessment:
Explain the general quality of the student's work.

ESTIMATED SCORE:
Give a score only if reasonably possible.

WHAT YOU DID WELL:
Identify correct answers and strengths.

MISTAKES AND CORRECTIONS:
Identify incorrect answers and explain corrections.

HOW TO IMPROVE:
Give practical learning recommendations.

NEXT PRACTICE:
Give one relevant practice question.

Use simple, encouraging language suitable for a Kenyan
Senior School student.
`;

            // Send the document or image to Gemini.
            const ai = await getGeminiClient();

            const fileType = req.file.mimetype === "application/pdf"
                ? "document"
                : "image";

            const aiResponse = await ai.interactions.create({
                model: "gemini-helium",
                input: [
                    {
                        type: "text",
                        text: assessmentPrompt
                    },
                    {
                        type: fileType,
                        data: fileBase64,
                        mime_type: req.file.mimetype
                    }
                ]
            });

            const feedback = String(
    aiResponse.output_text || ""
).trim();

if (!feedback) {
    throw new Error(
        "Mwalimu AI could not generate assessment feedback."
    );
}

// Extract an estimated score where the AI provides one.
let estimatedScore = null;
let maximumMarks = null;

const scoreMatch = feedback.match(
    /(?:estimated score|score)\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*(?:\/\s*|out of\s*)(\d+(?:\.\d+)?)/i
);
if (scoreMatch) {
    estimatedScore = Number(scoreMatch[1]);
    maximumMarks = Number(scoreMatch[2]);

    if (
        maximumMarks <= 0 ||
        estimatedScore < 0 ||
        estimatedScore > maximumMarks
    ) {
        estimatedScore = null;
        maximumMarks = null;
    }
}

            if (!feedback) {
                throw new Error(
                    "Mwalimu AI could not generate assessment feedback."
                );
            }

            // Save the submission and its AI feedback.
            const submissions = getSubmissions();

            const submission = {
    id: `WORK-${Date.now()}`,

    admission_number: req.student.admission_number,
    student_name: req.student.name,

    title: String(title).trim().slice(0, 150),
    subject: String(subject).trim().slice(0, 100),

    instructions: String(instructions || "").trim().slice(0, 2000),

    original_filename: req.file.originalname,
    stored_filename: req.file.filename,
    file_path: req.file.path,
    file_type: req.file.mimetype,
    file_size: req.file.size,

    submitted_at: new Date().toISOString(),

    status: "AI Reviewed",

    estimated_score: estimatedScore,
    maximum_marks: maximumMarks,

    score_type: estimatedScore !== null
        ? "AI Estimated"
        : "Not Available",

    ai_feedback: feedback
};

            submissions.push(submission);
            saveSubmissions(submissions);
// Record the student's assignment submission.
try {
    recordStudentActivity({
        event_type: "work_submission",
        admission_number: req.student.admission_number,
        student_name: req.student.name,
        submission_id: submission.id,
        title: submission.title,
        subject: submission.subject,
        estimated_score: submission.estimated_score,
        maximum_marks: submission.maximum_marks,
        score_type: submission.score_type
    });
} catch (activityError) {
    console.error(
        "Could not save submission activity:",
        activityError
    );
}

            return res.status(201).json({
    message: "Your work has been assessed successfully!",
    submission: {
        id: submission.id,
        title: submission.title,
        subject: submission.subject,
        submitted_at: submission.submitted_at,
        status: submission.status,

        estimated_score: submission.estimated_score,
        maximum_marks: submission.maximum_marks,
        score_type: submission.score_type,

        ai_feedback: submission.ai_feedback
    }
});
        } catch (error) {
            console.error("AI WORK ASSESSMENT ERROR:", error);

            if (req.file && fs.existsSync(req.file.path)) {
                fs.unlinkSync(req.file.path);
            }

            return res.status(500).json({
                message: "Your work could not be assessed. Please try again.",
                debug: error.message || "Unknown AI error"
            });
        }
    }
);

// ============================================
// START SERVER
// ============================================

Promise.all([
    prepareDemoStudent(),
    prepareAdministrator()
])
    .then(() => {
        app.listen(PORT, () => {
            console.log(
                `Mwalimu Insight backend running at http://127.0.0.1:${PORT}`
            );
        });
    })
    .catch(error => {
        console.error(
            "Could not prepare application accounts:",
            error
        );
    });