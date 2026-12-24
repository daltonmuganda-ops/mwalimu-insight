
/* =====================================================
   MWALIMU INSIGHT
   CBC SENIOR SCHOOL DASHBOARD
   Synthetic demonstration records only
===================================================== */

let learners = [];

document.addEventListener("DOMContentLoaded", initializeDashboard);


/* =====================================================
   INITIALISE DASHBOARD
===================================================== */

async function initializeDashboard() {

    setupSidebarNavigation();

    try {

        const response = await fetch("./data/learners.json", {
            cache: "no-store"
        });

        if (!response.ok) {
            throw new Error(
                `Learner data request failed: HTTP ${response.status}`
            );
        }

        const data = await response.json();

        if (!Array.isArray(data)) {
            throw new Error("Learner data must be a JSON array.");
        }

        learners = data;

        console.log("Mwalimu Insight: Learners loaded:", learners.length);

        // Render each dashboard section independently.
        safeRender("Statistics", updateStatistics);
        safeRender("Reports", displayReports);
        safeRender("Grades", displayGrades);
	safeRender("Pathways", displayPathways);
	safeRender("Learning areas", displayLearningAreas);
        safeRender("Learners", () => displayLearners(learners));
        safeRender("Performance", displayPerformance);
        safeRender("Learning gaps", displayLearningGaps);
        safeRender("Assessments", displayAssessments);
        safeRender("Revision plans", displayRevisionPlans);

        setupFilters();
        setupLearnerProfiles();
        setupAIAssistant();

    } catch (error) {

        console.error("Dashboard loading error:", error);

        const table = document.getElementById("learner-table-body");

        if (table) {
            table.innerHTML = `
                <tr>
                    <td colspan="6" class="empty-state">
                        Unable to load learner records.
                        ${escapeHTML(error.message)}
                    </td>
                </tr>
            `;
        }

        const gradeContainer = document.getElementById("grade-overview");

        if (gradeContainer) {
            gradeContainer.innerHTML =
                `<p class="empty-state">Unable to load grade information.</p>`;
        }

        const pathwayContainer = document.getElementById("pathway-overview");

        if (pathwayContainer) {
            pathwayContainer.innerHTML =
                `<p class="empty-state">Unable to load pathway information.</p>`;
        }

        const areaContainer = document.getElementById("learning-area-overview");

        if (areaContainer) {
            areaContainer.innerHTML =
                `<p class="empty-state">Unable to load learning areas.</p>`;
        }
    }
}


/* =====================================================
   SAFE SECTION RENDERING
===================================================== */

function safeRender(sectionName, callback) {

    try {
        callback();
    } catch (error) {
        console.error(`${sectionName} section error:`, error);
    }

}


/* =====================================================
   GENERAL HELPERS
===================================================== */

function setText(id, value) {

    const element = document.getElementById(id);

    if (element) {
        element.textContent = value;
    }

}


function escapeHTML(value) {

    const htmlEntities = {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    };

    return String(value ?? "").replace(/[&<>"']/g, character => {
        return htmlEntities[character];
    });

}


function getProgressClass(progress) {

    if (progress === "Excellent" || progress === "Good") {
        return "badge-success";
    }

    if (progress === "Developing") {
        return "badge-warning";
    }

    return "badge-danger";

}


/* =====================================================
   DASHBOARD STATISTICS
===================================================== */

function updateStatistics() {

    const totalLearners = learners.length;

    const totalPathways = new Set(
        learners.map(item => item.pathway)
    ).size;

    const totalSubjects = new Set(
        learners.map(item => item.learning_area)
    ).size;

    // No separate assessment records exist yet.
    const totalAssessments = 0;

    setText("total-learners", totalLearners);
    setText("total-pathways", totalPathways);
    setText("total-subjects", totalSubjects);
    setText("total-assessments", totalAssessments);

    setText("report-total-learners", totalLearners);
    setText("report-total-pathways", totalPathways);
    setText("report-total-subjects", totalSubjects);
    setText("report-total-assessments", totalAssessments);

}


/* =====================================================
   REPORTS
===================================================== */

function displayReports() {

    const reportSection = document.getElementById("reports");

    if (!reportSection) return;

    const breakdown = reportSection.querySelector("#report-breakdown");

    // Do not crash the dashboard if this element is missing.
    if (!breakdown) {
        console.warn("Reports: #report-breakdown element was not found.");
        return;
    }

    const grades = ["Grade 10", "Grade 11", "Grade 12"];

    const gradeCounts = grades.map(grade => {

        const count = learners.filter(
            learner => learner.grade === grade
        ).length;

        return `
            <div class="performance-card">
                <h3>${escapeHTML(grade)}</h3>
                <p>${count} demonstration learners</p>
            </div>
        `;

    }).join("");

    const pathways = [
        "STEM",
        "Social Sciences",
        "Arts & Sports Science"
    ];

    const pathwayCounts = pathways.map(pathway => {

        const count = learners.filter(
            learner => learner.pathway === pathway
        ).length;

        return `
            <div class="performance-card">
                <h3>${escapeHTML(pathway)}</h3>
                <p>${count} demonstration learners</p>
            </div>
        `;

    }).join("");

    breakdown.innerHTML = `
        <h3>Grade Distribution</h3>
        <div class="content-grid">${gradeCounts}</div>

        <h3>Pathway Distribution</h3>
        <div class="content-grid">${pathwayCounts}</div>
    `;

}


/* =====================================================
   GRADE OVERVIEW
===================================================== */

function displayGrades() {

    const container = document.getElementById("grade-overview");

    if (!container) return;

    const grades = ["Grade 10", "Grade 11", "Grade 12"];

    container.innerHTML = grades.map(grade => {

        const count = learners.filter(
            learner => learner.grade === grade
        ).length;

        return `
            <div class="grade-card">
                <h3>${escapeHTML(grade)}</h3>
                <p>${count} demonstration learners</p>
            </div>
        `;

    }).join("");

}


/* =====================================================
   CBC PATHWAYS
===================================================== */

function displayPathways() {

    const container = document.getElementById("pathway-overview");

    if (!container) return;

    const pathways = [
        "STEM",
        "Social Sciences",
        "Arts & Sports Science"
    ];

    container.innerHTML = pathways.map(pathway => {

        const count = learners.filter(
            learner => learner.pathway === pathway
        ).length;

        return `
            <div class="performance-card">
                <h3>${escapeHTML(pathway)}</h3>
                <p>${count} demonstration learners</p>
            </div>
        `;

    }).join("");

}


/* =====================================================
   LEARNING AREAS
===================================================== */

function displayLearningAreas() {

    const container = document.getElementById("learning-area-overview");

    if (!container) return;

    const areas = [...new Set(
        learners.map(learner => learner.learning_area)
    )];

    container.innerHTML = areas.map(area => {

        const count = learners.filter(
            learner => learner.learning_area === area
        ).length;

        return `
            <div class="performance-card">
                <h3>${escapeHTML(area)}</h3>
                <p>${count} demonstration learner(s)</p>
            </div>
        `;

    }).join("");

}


/* =====================================================
   LEARNER TABLE
===================================================== */

function displayLearners(records) {

    const table = document.getElementById("learner-table-body");

    if (!table) return;

    if (!records.length) {

        table.innerHTML = `
            <tr>
                <td colspan="6" class="empty-state">
                    No matching learners found.
                </td>
            </tr>
        `;

        return;
    }

    table.innerHTML = records.map(learner => `

        <tr>

            <td>
                <button
                    type="button"
                    class="learner-profile-link"
                    data-learner-id="${escapeHTML(learner.admission_number)}"
                >
                    ${escapeHTML(learner.name)}
                </button>

                <br>

                <small>
                    ${escapeHTML(learner.admission_number)}
                </small>
            </td>

            <td>${escapeHTML(learner.grade)}</td>

            <td>${escapeHTML(learner.pathway)}</td>

            <td>${escapeHTML(learner.learning_area)}</td>

            <td>
                <span class="badge ${getProgressClass(learner.progress)}">
                    ${escapeHTML(learner.progress)}
                </span>
            </td>

            <td>
                <button
                    type="button"
                    class="learner-profile-link"
                    data-learner-id="${escapeHTML(learner.admission_number)}"
                >
                    View Profile
                </button>
            </td>

        </tr>

    `).join("");

}


/* =====================================================
   LEARNER PROFILES
===================================================== */

function setupLearnerProfiles() {

    const table = document.getElementById("learner-table-body");
    const modal = document.getElementById("learner-modal");
    const closeButton = document.getElementById("close-profile");

    if (!table || !modal || !closeButton) return;

    table.addEventListener("click", event => {

        const button = event.target.closest(".learner-profile-link");

        if (!button) return;

        const learner = learners.find(
            item => item.admission_number === button.dataset.learnerId
        );

        if (learner) {
            openLearnerProfile(learner);
        }

    });

    closeButton.addEventListener("click", closeLearnerProfile);

    modal.addEventListener("click", event => {

        if (event.target === modal) {
            closeLearnerProfile();
        }

    });

    document.addEventListener("keydown", event => {

        if (event.key === "Escape" && !modal.hidden) {
            closeLearnerProfile();
        }

    });

}


function openLearnerProfile(learner) {

    setText("profile-name", learner.name);
    setText("profile-admission", learner.admission_number);
    setText("profile-grade", learner.grade);
    setText("profile-pathway", learner.pathway);
    setText("profile-learning-area", learner.learning_area);

    setText(
        "profile-score",
        learner.average_score != null
            ? `${learner.average_score}%`
            : "Not available"
    );

    setText("profile-progress", learner.progress);
    setText("profile-strength", learner.strength);
    setText("profile-gap", learner.learning_gap);
    setText("profile-revision", learner.recommended_revision);

    const modal = document.getElementById("learner-modal");

    if (!modal) return;

    modal.hidden = false;

    document.body.classList.add("modal-open");

    const closeButton = document.getElementById("close-profile");

    if (closeButton) {
        closeButton.focus();
    }

}


function closeLearnerProfile() {

    const modal = document.getElementById("learner-modal");

    if (!modal) return;

    modal.hidden = true;

    document.body.classList.remove("modal-open");

}


/* =====================================================
   SEARCH AND FILTERS
===================================================== */

function setupFilters() {

    const search = document.getElementById("learner-search");
    const gradeFilter = document.getElementById("grade-filter");
    const pathwayFilter = document.getElementById("pathway-filter");

    if (!search || !gradeFilter || !pathwayFilter) return;

    function applyFilters() {

        const searchValue = search.value.toLowerCase().trim();
        const gradeValue = gradeFilter.value;
        const pathwayValue = pathwayFilter.value;

        const filtered = learners.filter(learner => {

            const matchesSearch =
                learner.name.toLowerCase().includes(searchValue) ||
                learner.admission_number.toLowerCase().includes(searchValue);

            const matchesGrade =
                gradeValue === "all" ||
                gradeValue === "" ||
                learner.grade === `Grade ${gradeValue}`;

            const matchesPathway =
                pathwayValue === "all" ||
                pathwayValue === "" ||
                learner.pathway === pathwayValue;

            return matchesSearch && matchesGrade && matchesPathway;

        });

        displayLearners(filtered);

    }

    search.addEventListener("input", applyFilters);
    gradeFilter.addEventListener("change", applyFilters);
    pathwayFilter.addEventListener("change", applyFilters);

}


/* =====================================================
   PERFORMANCE OVERVIEW
===================================================== */

function displayPerformance() {

    const container = document.getElementById("performance-overview");

    if (!container) return;

    if (!learners.length) {

        container.innerHTML =
            `<p class="empty-state">No performance data.</p>`;

        return;
    }

    const average = Math.round(

        learners.reduce(
            (sum, learner) => sum + Number(learner.average_score || 0),
            0
        ) / learners.length

    );

    const categories = [

        {
            label: "Excellent progress",
            count: learners.filter(x => x.progress === "Excellent").length
        },

        {
            label: "Good progress",
            count: learners.filter(x => x.progress === "Good").length
        },

        {
            label: "Developing",
            count: learners.filter(x => x.progress === "Developing").length
        },

        {
            label: "Needs support",
            count: learners.filter(x => x.progress === "Needs support").length
        }

    ];

    container.innerHTML = `

        <div class="performance-card">

            <h3>Average demonstration score</h3>

            <h2>${average}%</h2>

            <p>Calculated from the fictional learner records.</p>

        </div>

        ${categories.map(item => {

            const percent = Math.round(
                item.count / learners.length * 100
            );

            return `

                <div class="performance-card">

                    <h3>${item.label}</h3>

                    <div class="progress-item">

                        <div class="progress-label">
                            <span>${item.count} learners</span>
                            <strong>${percent}%</strong>
                        </div>

                        <div class="progress-track">

                            <div
                                class="progress-fill"
                                style="width:${percent}%"
                            ></div>

                        </div>

                    </div>

                </div>

            `;

        }).join("")}

    `;

}


/* =====================================================
   LEARNING GAPS
===================================================== */

function displayLearningGaps() {

    const container = document.getElementById("learning-gaps-overview");

    if (!container) return;

    container.innerHTML = learners.map(learner => `

        <div class="performance-card">

            <h3>${escapeHTML(learner.learning_gap)}</h3>

            <p>
                <strong>${escapeHTML(learner.name)}</strong>
            </p>

            <p>${escapeHTML(learner.learning_area)}</p>

            <p>
                ${escapeHTML(learner.grade)}
                ·
                ${escapeHTML(learner.pathway)}
            </p>

        </div>

    `).join("");

}


/* =====================================================
   ASSESSMENT OVERVIEW
===================================================== */

function displayAssessments() {

    const container = document.getElementById("assessment-overview");

    if (!container) return;

    container.innerHTML = `

        <div class="performance-card">

            <h3>Demonstration Assessment Records</h3>

            <p>
                ${learners.length} fictional learner records loaded.
            </p>

            <p>
                These records demonstrate how learner performance
                information can be organised.
            </p>

            <p>
                Actual CBC assessment evidence, teacher feedback and
                learning outcomes will be added in a later module.
            </p>

        </div>

    `;

}


/* =====================================================
   REVISION PLANS
===================================================== */

function displayRevisionPlans() {

    const container = document.getElementById("revision-overview");

    if (!container) return;

    container.innerHTML = learners.map(learner => `

        <div class="performance-card">

            <h3>${escapeHTML(learner.name)}</h3>

            <p>
                <strong>Learning area:</strong>
                ${escapeHTML(learner.learning_area)}
            </p>

            <p>
                <strong>Learning gap:</strong>
                ${escapeHTML(learner.learning_gap)}
            </p>

            <p>
                <strong>Suggested revision:</strong>
                ${escapeHTML(learner.recommended_revision)}
            </p>

            <span class="badge badge-primary">
                Demonstration suggestion
            </span>

        </div>

    `).join("");

}


/* =====================================================
   SIDEBAR NAVIGATION
===================================================== */

function setupSidebarNavigation() {

    const navLinks = document.querySelectorAll(
        ".sidebar-nav .nav-link"
    );

    function updateActiveLink() {

        const currentHash = window.location.hash || "#dashboard";

        navLinks.forEach(link => {

            const linkHash = link.getAttribute("href");

            if (linkHash === currentHash) {
                link.classList.add("active");
            } else {
                link.classList.remove("active");
            }

        });

    }

    navLinks.forEach(link => {

        const href = link.getAttribute("href");

        if (!href || !href.startsWith("#")) return;

        link.addEventListener("click", function() {

            navLinks.forEach(item => item.classList.remove("active"));

            this.classList.add("active");

        });

    });

    window.addEventListener("hashchange", updateActiveLink);

    updateActiveLink();

}


/* =====================================================
   MWALIMU AI ASSISTANT - DEMONSTRATION PROTOTYPE
   This is not yet connected to a real AI model.
===================================================== */

function setupAIAssistant() {

    const form = document.getElementById("assistant-form");
    const input = document.getElementById("assistant-input");
    const messages = document.getElementById("assistant-messages");

    if (!form || !input || !messages) return;

    form.addEventListener("submit", function(event) {

        event.preventDefault();

        const question = input.value.trim();

        if (!question) return;

        addChatMessage("You", question, true);

        input.value = "";

        const answer = generateAssistantAnswer(question);

        addChatMessage("Mwalimu AI", answer, false);

    });

}


function addChatMessage(sender, message, isUser) {

    const messages = document.getElementById("assistant-messages");

    if (!messages) return;

    const bubble = document.createElement("div");

    bubble.className = isUser
        ? "user-message"
        : "assistant-message";

    if (isUser) {

        bubble.textContent = message;

    } else {

        const heading = document.createElement("strong");

        heading.textContent = sender;

        const paragraph = document.createElement("p");

        paragraph.style.whiteSpace = "pre-line";

        paragraph.textContent = message;

        bubble.appendChild(heading);

        bubble.appendChild(paragraph);

    }

    messages.appendChild(bubble);

    messages.scrollTop = messages.scrollHeight;

}


function generateAssistantAnswer(question) {

    const q = question.toLowerCase();

    if (!Array.isArray(learners) || learners.length === 0) {

        return "I cannot access the learner records yet. Please check that learners.json has loaded.";

    }

    if (q.includes("how many") || q.includes("total learners")) {

        return `There are ${learners.length} demonstration learners in the current dataset.`;

    }

    if (q.includes("average") || q.includes("overall performance")) {

        const average = learners.reduce(
            (sum, learner) => sum + Number(learner.average_score || 0),
            0
        ) / learners.length;

        return `The average learner score is ${average.toFixed(1)}%. This is calculated from the demonstration records.`;

    }

    if (
        q.includes("learning gap") ||
        q.includes("weakness") ||
        q.includes("struggling")
    ) {

        return learners.map(learner =>

            `${learner.name}: ${learner.learning_gap || "No learning gap recorded"}.`

        ).join("\n");

    }

    if (q.includes("stem")) {

        const group = learners.filter(learner =>

            (learner.pathway || "").toLowerCase().includes("stem")

        );

        return group.length

            ? `There are ${group.length} learners in STEM: ${group.map(learner => learner.name).join(", ")}.`

            : "No STEM learners were found in the current demonstration records.";

    }

    if (
        q.includes("recommend") ||
        q.includes("revision") ||
        q.includes("improve")
    ) {

        return learners.map(learner =>

            `${learner.name}: revise ${learner.learning_gap || "their recorded learning areas"}. Suggested activity: ${learner.recommended_revision || "Ask your teacher for revision guidance."}`

        ).join("\n");

    }

    return "I am currently a demonstration assistant. You can ask about total learners, average performance, STEM learners, learning gaps and revision recommendations. The real AI tutor connection is a separate development task.";

}
