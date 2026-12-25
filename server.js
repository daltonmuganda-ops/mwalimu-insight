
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
// APPLICATION STORAGE DIRECTORIES
// ============================================

const dataDir = path.join(__dirname, "data");
const uploadsDirectory = path.join(__dirname, "uploads");

fs.mkdirSync(dataDir, { recursive: true });
fs.mkdirSync(uploadsDirectory, { recursive: true });
// ============================================
// SERVER CONFIGURATION
// ============================================

const app = express();
const PORT = process.env.PORT || 3000;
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
    origin: [
        "http://127.0.0.1:8084",
        "http://localhost:8084",
        "https://mwalimu-insight.onrender.com"
    ],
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
function saveLearners(learners) {
    fs.writeFileSync(
        learnersFile,
        JSON.stringify(learners, null, 2)
    );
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
            const dashboardLearners = students.map(student => {
    const profile = learners.find(item =>
        String(item.admission_number || "").toLowerCase() ===
        String(student.admission_number || "").toLowerCase()
    ) || {};

    return {
        admission_number: student.admission_number,
        name: student.name || profile.name || "Unnamed learner",
        grade: profile.grade || "Not set",
        pathway: profile.pathway || "Not set",
        learning_area: profile.learning_area || "Not set",
        average_score: profile.average_score ?? null,
        progress: profile.progress || "Not assessed",
        strength: profile.strength || "Not assessed yet",
        learning_gap: profile.learning_gap || "Not assessed yet",
        recommended_revision: profile.recommended_revision || "Not available"
    };
});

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
        total_learner_profiles: learners.length,

        total_pathways: [
            ...new Set(
                dashboardLearners
                    .map(item => item.pathway)
                    .filter(value => value && value !== "Not set")
            )
        ].length,

        total_learning_areas: [
            ...new Set(
                dashboardLearners
                    .map(item => item.learning_area)
                    .filter(value => value && value !== "Not set")
            )
        ].length
    },

    learners: dashboardLearners,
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
// AUTOMATIC STUDENT REGISTRATION
// ============================================

app.post("/api/register", async (req, res) => {
    try {
        const name = String(req.body.name || "").trim();
        const grade = String(req.body.grade || "").trim();
        const pathway = String(req.body.pathway || "").trim();
        const learningArea = String(req.body.learning_area || "").trim();
        const password = String(req.body.password || "");

        // Validate registration details.
        if (!name || !grade || !pathway || !learningArea || !password) {
            return res.status(400).json({
                message: "Please complete all registration fields."
            });
        }

        if (name.length < 2 || name.length > 100) {
            return res.status(400).json({
                message: "Enter a valid full name."
            });
        }

        if (password.length < 8 || password.length > 128) {
            return res.status(400).json({
                message: "Password must contain 8 to 128 characters."
            });
        }

        const allowedGrades = [
            "Grade 10",
            "Grade 11",
            "Grade 12"
        ];

        const allowedPathways = [
            "STEM",
            "Social Sciences",
            "Arts & Sports Science"
        ];

        if (!allowedGrades.includes(grade)) {
            return res.status(400).json({
                message: "Please select a valid grade."
            });
        }

        if (!allowedPathways.includes(pathway)) {
            return res.status(400).json({
                message: "Please select a valid CBC pathway."
            });
        }

        if (learningArea.length > 100) {
            return res.status(400).json({
                message: "Learning area name is too long."
            });
        }

        const students = getStudents();
        const learners = getLearners();

        // Generate a unique admission number.
        const existingNumbers = new Set([
            ...students.map(item => item.admission_number),
            ...learners.map(item => item.admission_number)
        ]);

        const numberValues = [...existingNumbers]
            .map(value => {
                const match = String(value).match(/^MI(\d+)$/i);
                return match ? Number(match[1]) : 0;
            });

        let nextNumber = Math.max(0, ...numberValues) + 1;
        let admissionNumber;

        do {
            admissionNumber = `MI${String(nextNumber).padStart(3, "0")}`;
            nextNumber++;
        } while (existingNumbers.has(admissionNumber));

        // Generate a unique username from the student's name.
        const baseUsername = name
            .normalize("NFKD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, ".")
            .replace(/^\.|\.$/g, "") || "student";

        const existingUsernames = new Set(
            students.map(item => String(item.username || "").toLowerCase())
        );

        let username = baseUsername;
        let suffix = 2;

        while (existingUsernames.has(username.toLowerCase())) {
            username = `${baseUsername}${suffix}`;
            suffix++;
        }

        // Securely hash the password.
        const passwordHash = await bcrypt.hash(password, 12);

        // Create the student account.
        const newStudent = {
            admission_number: admissionNumber,
            username,
            name,
            password_hash: passwordHash,
            role: "student",
            created_at: new Date().toISOString()
        };

        // Create the student's learning profile.
        const newLearner = {
            id: admissionNumber,
            admission_number: admissionNumber,
            name,
            grade,
            pathway,
            learning_area: learningArea,
            average_score: null,
            progress: "Not assessed",
            strength: "Not assessed yet",
            learning_gap: "Not assessed yet",
            recommended_revision:
                "Personalised revision recommendations will appear after learning activity and assessment."
        };

        saveStudents([...students, newStudent]);

        fs.writeFileSync(
            learnersFile,
            JSON.stringify([...learners, newLearner], null, 2)
        );

        // Record the new registration for the administrator.
        try {
            recordStudentActivity({
                event_type: "student_registered",
                admission_number: admissionNumber,
                student_name: name
            });
        } catch (activityError) {
            console.error("Registration activity error:", activityError);
        }

        return res.status(201).json({
            message: "Registration successful! Your student account is ready.",
            student: {
                admission_number: admissionNumber,
                username,
                name,
                grade,
                pathway,
                learning_area: learningArea
            }
        });

    } catch (error) {
        console.error("STUDENT REGISTRATION ERROR:", error);

        return res.status(500).json({
            message: "Registration failed. Please try again."
        });
    }
});

// ============================================
// STUDENT LOGIN — ADMISSION NUMBER OR USERNAME
// ============================================

app.post("/api/login", async (req, res) => {
    try {
        const loginIdentifier = String(
            req.body.admission_number || req.body.username || ""
        ).trim();

        const password = String(req.body.password || "");

        if (!loginIdentifier || !password) {
            return res.status(400).json({
                message: "Username or admission number and password are required."
            });
        }

        const student = getStudents().find(item =>
            String(item.admission_number || "").toLowerCase() === loginIdentifier.toLowerCase() ||
            String(item.username || "").toLowerCase() === loginIdentifier.toLowerCase()
        );

        if (
            !student ||
            !student.password_hash ||
            !(await bcrypt.compare(password, student.password_hash))
        ) {
            return res.status(401).json({
                message: "Invalid username, admission number or password."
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
                username: student.username || "",
                name: student.name
            }
        });

    } catch (error) {
        console.error("Student login error:", error);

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
        const admissionNumber = String(
            req.student.admission_number || ""
        ).trim().toLowerCase();

        // Always begin with the authenticated student's account.
        const profile = getLearners().find(item =>
            String(item.admission_number || item.id || "")
                .trim()
                .toLowerCase() === admissionNumber
        ) || {};

        // Return real registered details even if an AI profile is missing.
        return res.json({
            learner: {
                admission_number: req.student.admission_number,
                name: req.student.name || profile.name || "Student",

                grade: profile.grade || "Not assigned",
                pathway: profile.pathway || "Not assigned",
                learning_area: profile.learning_area || "No learning area recorded",

                average_score: profile.average_score ?? null,
                progress: profile.progress || "Not assessed",

                strength: profile.strength || "Not assessed yet",
                strengths: profile.strengths || [],

                learning_gap: profile.learning_gap || "Not assessed yet",
                learning_gaps: profile.learning_gaps || [],

                recommended_revision:
                    profile.recommended_revision ||
                    "Revision recommendations will appear after assessment.",

                revision_activities: profile.revision_activities || [],

                performance_level: profile.performance_level || "Not assessed",
                assessment_count: profile.assessment_count || 0,
                last_assessed_at: profile.last_assessed_at || null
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
    ],
    response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
            type: "object",
            properties: {
                overall_assessment: {
                    type: "string"
                },
                score_available: {
                    type: "boolean"
                },
                marks_awarded: {
                    type: "number"
                },
                maximum_marks: {
                    type: "number"
                },
                performance_level: {
                    type: "string",
                    enum: [
                        "Exceeding Expectations",
                        "Meeting Expectations",
                        "Approaching Expectations",
                        "Below Expectations",
                        "Not Assessable"
                    ]
                },
                strengths: {
                    type: "array",
                    items: { type: "string" }
                },
                mistakes_and_corrections: {
                    type: "array",
                    items: { type: "string" }
                },
                learning_gaps: {
                    type: "array",
                    items: {
                        type: "object",
                        properties: {
                            topic: { type: "string" },
                            evidence: { type: "string" },
                            recommendation: { type: "string" }
                        },
                        required: [
                            "topic",
                            "evidence",
                            "recommendation"
                        ]
                    }
                },
                revision_activities: {
                    type: "array",
                    items: { type: "string" }
                },
                next_practice_question: {
                    type: "string"
                },
                requires_human_review: {
                    type: "boolean"
                },
                review_reason: {
                    type: "string"
                }
            },
            required: [
                "overall_assessment",
                "score_available",
                "marks_awarded",
                "maximum_marks",
                "performance_level",
                "strengths",
                "mistakes_and_corrections",
                "learning_gaps",
                "revision_activities",
                "next_practice_question",
                "requires_human_review",
                "review_reason"
            ]
        }
    }
});



let assessment;

try {
    assessment = JSON.parse(
        String(aiResponse.output_text || "").trim()
    );
} catch (error) {
    throw new Error(
        "AI returned an invalid assessment format. Please try again."
    );
}

if (
    !assessment ||
    typeof assessment.overall_assessment !== "string" ||
    !Array.isArray(assessment.strengths) ||
    !Array.isArray(assessment.mistakes_and_corrections) ||
    !Array.isArray(assessment.learning_gaps) ||
    !Array.isArray(assessment.revision_activities) ||
    typeof assessment.score_available !== "boolean" ||
    typeof assessment.requires_human_review !== "boolean"
) {
    throw new Error("AI returned incomplete assessment data.");
}

// Accept marks only when the AI explicitly confirms
// that a reliable score is available.
let estimatedScore = null;
let maximumMarks = null;

if (assessment.score_available === true) {
    const awarded = Number(assessment.marks_awarded);
    const maximum = Number(assessment.maximum_marks);

    if (
        Number.isFinite(awarded) &&
        Number.isFinite(maximum) &&
        maximum > 0 &&
        awarded >= 0 &&
        awarded <= maximum
    ) {
        estimatedScore = awarded;
        maximumMarks = maximum;
    }
}

// Convert structured assessment data into readable feedback
// for the existing student portal.
const feedbackSections = [
    "ASSIGNMENT REVIEW",
    assessment.overall_assessment
];

if (estimatedScore !== null) {
    feedbackSections.push(
        `ESTIMATED SCORE: ${estimatedScore}/${maximumMarks}`
    );
}

feedbackSections.push(
    "PERFORMANCE LEVEL",
    assessment.performance_level || "Not assessed",
    "WHAT YOU DID WELL",
    ...assessment.strengths.map(item => `- ${item}`),
    "MISTAKES AND CORRECTIONS",
    ...assessment.mistakes_and_corrections.map(item => `- ${item}`),
    "LEARNING GAPS",
    ...assessment.learning_gaps.map(
        gap => `- ${gap.topic}: ${gap.evidence}. Recommendation: ${gap.recommendation}`
    ),
    "REVISION ACTIVITIES",
    ...assessment.revision_activities.map(item => `- ${item}`),
    "NEXT PRACTICE",
    assessment.next_practice_question || "No practice question provided."
);

if (assessment.requires_human_review) {
    feedbackSections.push(
        "HUMAN REVIEW REQUIRED",
        assessment.review_reason || "This assessment requires administrator review."
    );
}

const feedback = feedbackSections.join("\n\n");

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

    ai_feedback: feedback,

    // Save the complete structured AI assessment.
    assessment_data: assessment,
    performance_level: assessment.performance_level,
    requires_human_review: assessment.requires_human_review,
    review_reason: assessment.review_reason
};

submissions.push(submission);

// Save the submission.
saveSubmissions(submissions);

// ============================================
// UPDATE THE STUDENT'S PERSONAL LEARNING PROFILE
// ============================================

const learners = getLearners();

let learner = learners.find(item =>
    String(item.admission_number || "").toLowerCase() ===
    String(req.student.admission_number).toLowerCase()
);

// Create a profile if one does not already exist.
if (!learner) {
    learner = {
        id: req.student.admission_number,
        admission_number: req.student.admission_number,
        name: req.student.name,
        grade: "Not set",
        pathway: "Not set",
        learning_area: "Not set"
    };

    learners.push(learner);
}

// Collect all scored submissions belonging to this student.
const studentScoredSubmissions = submissions.filter(item =>
    String(item.admission_number || "").toLowerCase() ===
        String(req.student.admission_number).toLowerCase() &&
    item.estimated_score !== null &&
    item.estimated_score !== undefined &&
    item.maximum_marks !== null &&
    item.maximum_marks !== undefined &&
    Number.isFinite(Number(item.estimated_score)) &&
    Number.isFinite(Number(item.maximum_marks)) &&
    Number(item.maximum_marks) > 0
);

// Calculate the overall weighted average.
if (studentScoredSubmissions.length > 0) {
    const totalMarks = studentScoredSubmissions.reduce(
        (total, item) => total + Number(item.estimated_score),
        0
    );

    const totalMaximumMarks = studentScoredSubmissions.reduce(
        (total, item) => total + Number(item.maximum_marks),
        0
    );

    learner.average_score = Number(
        ((totalMarks / totalMaximumMarks) * 100).toFixed(1)
    );
}

// Collect actual strengths from the assessment.
const previousStrengths = Array.isArray(learner.strengths)
    ? learner.strengths
    : [];

learner.strengths = [
    ...new Set([
        ...previousStrengths,
        ...assessment.strengths
    ])
].slice(-20);

// Collect actual learning gaps.
learner.learning_gaps = assessment.learning_gaps
    .slice(0, 20);

// Collect actual revision activities.
learner.revision_activities = assessment.revision_activities
    .slice(0, 10);

// Update the existing student dashboard fields.
learner.strength = learner.strengths.length > 0
    ? learner.strengths.join("; ")
    : "No strengths identified yet.";

learner.learning_gap = learner.learning_gaps.length > 0
    ? learner.learning_gaps
        .map(gap => gap.topic)
        .join("; ")
    : "No specific learning gaps identified in this assessment.";

learner.recommended_revision = learner.revision_activities.length > 0
    ? learner.revision_activities.join(" ")
    : "No revision activities recommended yet.";

learner.performance_level = assessment.performance_level;

learner.progress = estimatedScore !== null
    ? `Assessment recorded: ${assessment.performance_level} (${learner.average_score}% overall)`
    : `Assessment recorded: ${assessment.performance_level}. No reliable score available.`;

// Record assessment history.
learner.assessment_count =
    (Number(learner.assessment_count) || 0) + 1;

learner.last_assessed_at = submission.submitted_at;

// Save the updated learner profiles.
saveLearners(learners);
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

/* ============================================
   SECURE WEBSITE PAGE DELIVERY
============================================ */

// Serve only the public assets folder.
app.use(
    "/assets",
    express.static(path.join(__dirname, "assets"), {
        dotfiles: "deny",
        index: false
    })
);

// Helper for serving HTML pages without browser caching.
function sendPage(filename) {
    return (req, res) => {
        res.set("Cache-Control", "no-store");
        return res.sendFile(path.join(__dirname, filename));
    };
}

// PUBLIC PAGES
app.get("/", sendPage("index.html"));
app.get("/index.html", sendPage("index.html"));

app.get(
    "/student-login.html",
    sendPage("student-login.html")
);

app.get(
    "/student-register.html",
    sendPage("student-register.html")
);

app.get(
    "/admin-login.html",
    sendPage("admin-login.html")
);

// ADMINISTRATOR-ONLY PAGE
app.get(
    "/admin-workspace.html",
    authenticateAdmin,
    sendPage("admin-workspace.html")
);

// STUDENT-ONLY PAGE
app.get(
    "/student.html",
    authenticateStudent,
    sendPage("student.html")
);

// ADMINISTRATOR-ONLY LEARNER DATA
app.get(
    "/data/learners.json",
    authenticateAdmin,
    (req, res) => {
        res.set("Cache-Control", "private, no-store");
        return res.sendFile(learnersFile);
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
