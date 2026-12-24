

const API_BASE = "http://127.0.0.1:3000";


/* LOAD STUDENT DASHBOARD */
async function loadStudentDashboard() {

    const dashboardMessage =
        document.getElementById("dashboard-message");

    try {

        const response = await fetch(
            `${API_BASE}/api/my-learning`,
            {
                method: "GET",
                credentials: "include"
            }
        );

        const data = await response.json();

        if (response.status === 401) {
            window.location.href = "student-login.html";
            return;
        }

        if (!response.ok) {
            throw new Error(
                data.message || "Unable to load student information."
            );
        }

        const learner = data.learner;

        if (!learner) {
            throw new Error("Student learning record was not found.");
        }


        /* STUDENT NAME */
        document.getElementById("student-name").textContent =
            learner.name || "Student";

        document.getElementById("sidebar-student-name").textContent =
            learner.name || "Student";


        /* STUDENT PROFILE */
        document.getElementById("profile-name").textContent =
            learner.name || "Not available";

        document.getElementById("profile-admission").textContent =
            learner.admission_number || "Not available";

        document.getElementById("profile-grade").textContent =
            learner.grade || "Not assigned";

        document.getElementById("profile-pathway").textContent =
            learner.pathway || "Not assigned";


        /* DASHBOARD STATISTICS */
        document.getElementById("admission-number").textContent =
            learner.admission_number || "--";

        document.getElementById("student-grade").textContent =
            learner.grade || "Not assigned";

        document.getElementById("student-pathway").textContent =
            learner.pathway || "Not assigned";

        document.getElementById("student-score").textContent =
            learner.average_score != null
                ? learner.average_score + "%"
                : "Not available";


        /* LEARNING INFORMATION */
        document.getElementById("student-learning").textContent =
            learner.learning_area || "No learning area recorded.";


        /* PROGRESS */
        document.getElementById("student-progress").textContent =
            learner.progress || "Not recorded";


        /* STRENGTH */
        document.getElementById("student-strength").textContent =
            learner.strength || "Not recorded";


        /* LEARNING GAP */
        document.getElementById("student-gap").textContent =
            learner.learning_gap || "No learning gap recorded.";


        /* REVISION RECOMMENDATION */
        document.getElementById("student-revision").textContent =
            learner.recommended_revision ||
            "No revision recommendation available.";


        /* SUCCESS MESSAGE */
        dashboardMessage.textContent =
            "Your learning information was loaded successfully.";

        dashboardMessage.style.color = "green";

    }

    catch (error) {

        dashboardMessage.textContent = error.message;
        dashboardMessage.style.color = "red";

        console.error(
            "Student dashboard error:",
            error
        );

    }

}
// ============================================

/* LOGOUT FUNCTION */
async function logoutStudent() {

    try {

        await fetch(
            `${API_BASE}/api/logout`,
            {
                method: "POST",
                credentials: "include"
            }
        );

    }

    catch (error) {

        console.error("Logout error:", error);

    }

    window.location.href = "student-login.html";

}


/* TOP LOGOUT BUTTON */
document
    .getElementById("logout-button")
    .addEventListener("click", logoutStudent);


/* SIDEBAR LOGOUT */
document
    .getElementById("sidebar-logout")
    .addEventListener("click", function(event) {

        event.preventDefault();

        logoutStudent();

    });



/* ================= AI LEARNING ASSISTANT ================= */

const chatForm = document.getElementById("ai-chat-form");
const chatMessages = document.getElementById("chat-messages");
const aiInput = document.getElementById("ai-message");
const aiSendButton = document.getElementById("ai-send-button");
const aiConnectionStatus = document.getElementById("ai-connection-status");

const aiFile = document.getElementById("ai-file");
const aiFileName = document.getElementById("ai-file-name");
const aiUploadStatus = document.getElementById("ai-upload-status");
const myWorkHistory = document.getElementById("my-work-history");

let chatHistory = [];


/* DISPLAY MESSAGES IN THE AI CHAT */

function addChatMessage(sender, message, isStudent = false) {

    const messageBox = document.createElement("div");

    messageBox.style.padding = "12px";
    messageBox.style.borderRadius = "10px";
    messageBox.style.marginBottom = "10px";
    messageBox.style.background = isStudent ? "#e8f0ff" : "#eeedff";

    const senderName = document.createElement("strong");
    senderName.textContent = sender;

    const messageText = document.createElement("p");
    messageText.textContent = message;
    messageText.style.whiteSpace = "pre-wrap";

    messageBox.appendChild(senderName);
    messageBox.appendChild(messageText);

    chatMessages.appendChild(messageBox);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}


/* CHECK ATTACHED FILE */

aiFile.addEventListener("change", function() {

    const file = aiFile.files[0];

    aiUploadStatus.textContent = "";

    if (!file) {
        aiFileName.textContent = "No file attached.";
        return;
    }

    const allowedTypes = [
        "application/pdf",
        "image/jpeg",
        "image/png"
    ];

    if (!allowedTypes.includes(file.type)) {
        aiFile.value = "";
        aiFileName.textContent = "No file attached.";
        aiUploadStatus.textContent = "Please select a PDF, JPG or PNG file.";
        return;
    }

    if (file.size > 10 * 1024 * 1024) {
        aiFile.value = "";
        aiFileName.textContent = "No file attached.";
        aiUploadStatus.textContent = "Maximum file size is 10MB.";
        return;
    }

    aiFileName.textContent = "Attached: " + file.name;

});


/* LOAD PREVIOUS SUBMISSIONS */

async function loadMyWork() {

    try {

        const response = await fetch(
            `${API_BASE}/api/work/my-submissions`,
            {
                method: "GET",
                credentials: "include"
            }
        );

        if (response.status === 401) {
            window.location.href = "student-login.html";
            return;
        }

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message || "Could not load submissions.");
        }

        myWorkHistory.replaceChildren();

        const heading = document.createElement("h4");
        heading.textContent = "My Previous Submissions";
        myWorkHistory.appendChild(heading);

        const submissions = data.submissions || [];

        if (submissions.length === 0) {

            const emptyMessage = document.createElement("p");
            emptyMessage.textContent = "You have not submitted any work yet.";
            myWorkHistory.appendChild(emptyMessage);
            return;

        }

        submissions.forEach(function(item) {

            const card = document.createElement("div");

            card.style.padding = "15px";
            card.style.marginBottom = "12px";
            card.style.border = "1px solid #e5e7eb";
            card.style.borderRadius = "10px";

            const title = document.createElement("h4");
            title.textContent = item.title || item.original_filename || "Assignment";

            const details = document.createElement("p");
            details.textContent =
                `${item.subject || "General"} | ${item.status || "Submitted"} | ` +
                `${item.submitted_at ? new Date(item.submitted_at).toLocaleString() : ""}`;

            const feedbackButton = document.createElement("button");
            feedbackButton.type = "button";
            feedbackButton.textContent = "View AI Feedback";

            feedbackButton.addEventListener("click", function() {

                addChatMessage(
                    "Mwalimu AI — Previous Assessment",
                    item.ai_feedback || "No AI feedback is available."
                );

                document.getElementById("ai-assistant").scrollIntoView({
                    behavior: "smooth"
                });

            });

            card.appendChild(title);
            card.appendChild(details);
            card.appendChild(feedbackButton);

            myWorkHistory.appendChild(card);

        });

    } catch (error) {

        console.error("Submission history error:", error);

        myWorkHistory.textContent =
            "Unable to load your previous submissions.";

    }

}


/* SEND CHAT MESSAGE OR SUBMIT WORK */

chatForm.addEventListener("submit", async function(event) {

    event.preventDefault();

    const message = aiInput.value.trim();
    const file = aiFile.files[0];

    if (!message && !file) {
        aiUploadStatus.textContent = "Enter a question or attach your work.";
        return;
    }

    aiSendButton.disabled = true;
    aiSendButton.textContent = "Please wait...";

    try {

        /* FILE UPLOAD AND AI ASSESSMENT */

        if (file) {

            addChatMessage(
                "You",
                `Attached work: ${file.name}${message ? "\n" + message : ""}`,
                true
            );

            const formData = new FormData();

            formData.append("title", file.name);
            formData.append("subject", "General");
            formData.append(
                "instructions",
                message || "Please assess this work and provide detailed feedback."
            );
            formData.append("workFile", file);

            aiUploadStatus.textContent =
                "Uploading and assessing your work...";

            const response = await fetch(
                `${API_BASE}/api/work/upload`,
                {
                    method: "POST",
                    credentials: "include",
                    body: formData
                }
            );

            const data = await response.json();

            if (response.status === 401) {
                window.location.href = "student-login.html";
                return;
            }

            if (!response.ok) {
                throw new Error(
                    data.message || data.error || data.debug ||
                    "Assignment assessment failed."
                );
            }

            const feedback =
                data.submission?.ai_feedback ||
                data.ai_feedback;

            if (!feedback) {
                throw new Error("The AI did not return assessment feedback.");
            }

            addChatMessage(
                "Mwalimu AI — Assignment Assessment",
                feedback
            );

            aiUploadStatus.textContent =
                "Your work has been assessed.";

            aiFile.value = "";
            aiFileName.textContent = "No file attached.";
            aiInput.value = "";

            await loadMyWork();

        }

        /* NORMAL AI TUTORING CHAT */

        else {

            addChatMessage("You", message, true);

            aiInput.value = "";
            aiConnectionStatus.textContent = "Mwalimu AI is thinking...";

            const response = await fetch(
                `${API_BASE}/api/assistant/chat`,
                {
                    method: "POST",
                    credentials: "include",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        message: message,
                        history: chatHistory
                    })
                }
            );

            const data = await response.json();

            if (response.status === 401) {
                window.location.href = "student-login.html";
                return;
            }

            if (!response.ok) {
                throw new Error(
                    data.message || "AI assistant request failed."
                );
            }

            const reply = data.answer || data.reply || data.response;

            if (!reply) {
                throw new Error("Mwalimu AI returned an empty response.");
            }

            addChatMessage("Mwalimu AI", reply);

            chatHistory.push(
                { role: "user", text: message },
                { role: "model", text: reply }
            );

            chatHistory = chatHistory.slice(-10);

            aiConnectionStatus.textContent = "Mwalimu AI is connected.";

        }

    } catch (error) {

        console.error("AI assistant error:", error);

        addChatMessage("System", error.message);

        aiUploadStatus.textContent = error.message;
        aiConnectionStatus.textContent = "Please check the AI connection.";

    } finally {

        aiSendButton.disabled = false;
        aiSendButton.textContent = "Send";

    }

});


/* LOAD SUBMISSION HISTORY WHEN PORTAL OPENS */

loadMyWork();

/* INITIALISE DASHBOARD */
loadStudentDashboard();
