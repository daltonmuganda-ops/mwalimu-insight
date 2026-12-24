
const express = require("express");
const cors = require("cors");
const session = require("express-session");
const bcrypt = require("bcryptjs");
const Database = require("better-sqlite3");

const app = express();
const db = new Database("students.db");

const PORT = 3000;

// Allow requests from the Mwalimu Insight website.
app.use(cors({
    origin: "http://127.0.0.1:8084",
    credentials: true
}));

app.use(express.json());

// Development session configuration.
app.use(session({
    secret: process.env.SESSION_SECRET || "change-this-development-secret",
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        secure: false,
        sameSite: "lax",
        maxAge: 1000 * 60 * 60 * 8
    }
}));

// Create the students database table.
db.exec(`
    CREATE TABLE IF NOT EXISTS students (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        admission_number TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        student_name TEXT NOT NULL
    )
`);

// Create one demonstration student account.
async function createDemoStudent() {
    const existing = db.prepare(
        "SELECT id FROM students WHERE admission_number = ?"
    ).get("MI001");

    if (!existing) {
        const hashedPassword = await bcrypt.hash("Student@123", 12);

        db.prepare(`
            INSERT INTO students
            (admission_number, password, student_name)
            VALUES (?, ?, ?)
        `).run("MI001", hashedPassword, "Demo Student");

        console.log("Demonstration student account created.");
    }
}

// Student login.
app.post("/api/student/login", async (req, res) => {
    try {
        const { admission_number, password } = req.body;

        if (!admission_number || !password) {
            return res.status(400).json({
                message: "Admission number and password are required."
            });
        }

        const student = db.prepare(`
            SELECT * FROM students
            WHERE admission_number = ?
        `).get(admission_number.trim().toUpperCase());

        if (!student) {
            return res.status(401).json({
                message: "Invalid admission number or password."
            });
        }

        const passwordMatches = await bcrypt.compare(
            password,
            student.password
        );

        if (!passwordMatches) {
            return res.status(401).json({
                message: "Invalid admission number or password."
            });
        }

        req.session.studentId = student.id;

        res.json({
            message: "Login successful.",
            student: {
                id: student.id,
                admission_number: student.admission_number,
                student_name: student.student_name
            }
        });

    } catch (error) {
        console.error(error);
        res.status(500).json({
            message: "Login failed. Please try again."
        });
    }
});

// Check whether a student is logged in.
app.get("/api/student/me", (req, res) => {
    if (!req.session.studentId) {
        return res.status(401).json({
            message: "Please log in."
        });
    }

    const student = db.prepare(`
        SELECT id, admission_number, student_name
        FROM students
        WHERE id = ?
    `).get(req.session.studentId);

    if (!student) {
        return res.status(401).json({
            message: "Student account not found."
        });
    }

    res.json({ student });
});

// Student logout.
app.post("/api/student/logout", (req, res) => {
    req.session.destroy((error) => {
        if (error) {
            return res.status(500).json({
                message: "Could not log out."
            });
        }

        res.clearCookie("connect.sid");

        res.json({
            message: "Logged out successfully."
        });
    });
});

// Start the server after creating the demo account.
createDemoStudent()
    .then(() => {
        app.listen(PORT, "127.0.0.1", () => {
            console.log(`Mwalimu Insight backend running at http://127.0.0.1:${PORT}`);
        });
    })
    .catch(error => {
        console.error("Could not start server:", error);
    });
