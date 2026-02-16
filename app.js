/**
 * Job Notification Tracker - Enhanced Logic
 */

// Global State
let currentFilters = {
  keyword: '',
  location: '',
  mode: '',
  experience: '',
  source: '',
  status: '', // Added status filter
  sort: 'latest',
  showOnlyMatches: false
};

let userPreferences = loadPreferences();
let jobStatuses = JSON.parse(localStorage.getItem('jobTrackerStatus') || '{}');
let statusUpdates = JSON.parse(localStorage.getItem('jobTrackerStatusUpdates') || '[]');
let testChecklist = JSON.parse(localStorage.getItem('jobTrackerTestStatus') || 'Array(10).fill(false)');
let jobTrackerLinks = JSON.parse(localStorage.getItem('jobTrackerLinks') || '{"lovable":"","github":"","deployed":""}');

if (!Array.isArray(testChecklist)) testChecklist = Array(10).fill(false);

function loadPreferences() {
  const saved = localStorage.getItem('jobTrackerPreferences');
  return saved ? JSON.parse(saved) : null;
}

/**
 * Helpers
 */
function showToast(message) {
  const container = document.getElementById('toastContainer');
  if (!container) {
    const fresh = document.createElement('div');
    fresh.id = 'toastContainer';
    fresh.className = 'kn-toast-container';
    document.body.appendChild(fresh);
  }

  const toast = document.createElement('div');
  toast.className = 'kn-toast';
  toast.textContent = message;
  document.getElementById('toastContainer').appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

window.updateJobStatus = function (jobId, status) {
  jobStatuses[jobId] = status;
  localStorage.setItem('jobTrackerStatus', JSON.stringify(jobStatuses));

  const job = JOB_DATA.find(j => j.id === parseInt(jobId));
  statusUpdates.unshift({
    title: job.title,
    company: job.company,
    status: status,
    date: new Date().toISOString()
  });

  // Keep only last 20 updates
  if (statusUpdates.length > 20) statusUpdates.pop();
  localStorage.setItem('jobTrackerStatusUpdates', JSON.stringify(statusUpdates));

  showToast(`Status updated: ${status.charAt(0).toUpperCase() + status.slice(1).replace('-', ' ')}`);
  renderDynamicContent();
};

window.toggleTestItem = function (index) {
  testChecklist[index] = !testChecklist[index];
  localStorage.setItem('jobTrackerTestStatus', JSON.stringify(testChecklist));
  renderDynamicContent();
};

window.resetTestStatus = function () {
  if (confirm('Are you sure you want to reset all test statuses?')) {
    testChecklist = Array(10).fill(false);
    localStorage.setItem('jobTrackerTestStatus', JSON.stringify(testChecklist));
    renderDynamicContent();
  }
};

window.validateAndSaveLink = function (key, value) {
  const urlPattern = /^(https?:\/\/)?([\da-z.-]+)\.([a-z.]{2,6})([\/\w .-]*)*\/?$/;
  const errorEl = document.getElementById(`${key}-error`);

  if (value && !urlPattern.test(value)) {
    if (errorEl) {
      errorEl.textContent = 'Invalid URL format';
      errorEl.style.display = 'block';
    }
    return;
  }

  if (errorEl) errorEl.style.display = 'none';
  jobTrackerLinks[key] = value;
  localStorage.setItem('jobTrackerLinks', JSON.stringify(jobTrackerLinks));
  renderDynamicContent();
};

window.copyFinalSubmission = function () {
  const { lovable, github, deployed } = jobTrackerLinks;
  const text = `Job Notification Tracker — Final Submission

Lovable Project:
${lovable || 'Not provided'}

GitHub Repository:
${github || 'Not provided'}

Live Deployment:
${deployed || 'Not provided'}

Core Features:
- Intelligent match scoring
- Daily digest simulation
- Status tracking
- Test checklist enforced`;

  navigator.clipboard.writeText(text).then(() => {
    showToast('Final Submission copied to clipboard!');
  });
};

/**
 * Match Score Engine
 */
function calculateMatchScore(job) {
  if (!userPreferences) return 0;

  let score = 0;
  const prefs = userPreferences;

  // 1) Role Keywords (+25 Title, +15 Description)
  if (prefs.roleKeywords) {
    const keywords = prefs.roleKeywords.split(',').map(k => k.trim().toLowerCase()).filter(k => k);
    const title = job.title.toLowerCase();
    const desc = job.description.toLowerCase();

    const titleMatch = keywords.some(k => title.includes(k));
    const descMatch = keywords.some(k => desc.includes(k));

    if (titleMatch) score += 25;
    if (descMatch) score += 15;
  }

  // 2) Location (+15)
  if (prefs.preferredLocations && prefs.preferredLocations.length > 0) {
    if (prefs.preferredLocations.includes(job.location)) {
      score += 15;
    }
  }

  // 3) Mode (+10)
  if (prefs.preferredMode && prefs.preferredMode.length > 0) {
    if (prefs.preferredMode.includes(job.mode)) {
      score += 10;
    }
  }

  // 4) Experience (+10)
  if (prefs.experienceLevel && job.experience === prefs.experienceLevel) {
    score += 10;
  }

  // 5) Skills (+15 any match)
  if (prefs.skills && job.skills) {
    const userSkills = prefs.skills.split(',').map(s => s.trim().toLowerCase()).filter(s => s);
    const jobSkills = job.skills.map(s => s.toLowerCase());
    const hasOverlap = userSkills.some(s => jobSkills.includes(s));
    if (hasOverlap) score += 15;
  }

  // 6) Recency (+5)
  if (job.postedDaysAgo <= 2) {
    score += 5;
  }

  // 7) Source (+5)
  if (job.source === 'LinkedIn') {
    score += 5;
  }

  return Math.min(score, 100);
}

/**
 * Filter and Sort Jobs
 */
function getProcessedJobs() {
  const savedIds = JSON.parse(localStorage.getItem('savedJobs') || '[]');

  let filtered = JOB_DATA.filter(job => {
    let pass = true;

    // Search Keywords
    if (currentFilters.keyword) {
      const q = currentFilters.keyword.toLowerCase();
      if (!job.title.toLowerCase().includes(q) && !job.company.toLowerCase().includes(q)) pass = false;
    }

    // Dropdown Filters
    if (pass && currentFilters.location && job.location !== currentFilters.location) pass = false;
    if (pass && currentFilters.mode && job.mode !== currentFilters.mode) pass = false;
    if (pass && currentFilters.experience && job.experience !== currentFilters.experience) pass = false;
    if (pass && currentFilters.source && job.source !== currentFilters.source) pass = false;

    // Status Filter (New)
    if (pass && currentFilters.status) {
      const status = jobStatuses[job.id] || 'not-applied';
      if (status !== currentFilters.status) pass = false;
    }

    // Threshold Filter
    if (pass && currentFilters.showOnlyMatches && userPreferences) {
      const score = calculateMatchScore(job);
      if (score < (userPreferences.minMatchScore || 40)) {
        pass = false;
      }
    }

    return pass;
  });

  // Sorting
  if (currentFilters.sort === 'latest') {
    filtered.sort((a, b) => a.postedDaysAgo - b.postedDaysAgo);
  } else if (currentFilters.sort === 'match-score' && userPreferences) {
    filtered.sort((a, b) => calculateMatchScore(b) - calculateMatchScore(a));
  } else if (currentFilters.sort === 'salary-high') {
    filtered.sort((a, b) => extractSalaryValue(b.salaryRange) - extractSalaryValue(a.salaryRange));
  }

  return filtered;
}

/**
 * Simple Salary Extractor for Sorting
 */
function extractSalaryValue(range) {
  if (!range) return 0;
  // Handle "3–5 LPA" or "₹15k–₹40k/month"
  if (range.includes('month')) {
    const matches = range.match(/₹?(\d+)k/);
    return matches ? parseInt(matches[1]) * 1.2 : 0;
  }
  const matches = range.match(/(\d+)/);
  return matches ? parseInt(matches[1]) * 100 : 0;
}

/**
 * Daily Digest Engine
 */
function getDigestKey() {
  const now = new Date();
  return `jobTrackerDigest_${now.getFullYear()}-${(now.getMonth() + 1).toString().padStart(2, '0')}-${now.getDate().toString().padStart(2, '0')}`;
}

function generateDailyDigest() {
  if (!userPreferences) return null;

  const key = getDigestKey();
  const existing = localStorage.getItem(key);
  if (existing) return JSON.parse(existing);

  // Calculate scores for all jobs
  const scoredJobs = JOB_DATA.map(job => ({
    ...job,
    matchScore: calculateMatchScore(job)
  }));

  // Sort: Match Score (desc), then PostedDaysAgo (asc)
  scoredJobs.sort((a, b) => {
    if (b.matchScore !== a.matchScore) return b.matchScore - a.matchScore;
    return a.postedDaysAgo - b.postedDaysAgo;
  });

  const top10 = scoredJobs.slice(0, 10).filter(j => j.matchScore > 0);

  if (top10.length > 0) {
    localStorage.setItem(key, JSON.stringify(top10));
    return top10;
  }
  return [];
}

async function copyDigestToClipboard() {
  const digest = generateDailyDigest();
  if (!digest || digest.length === 0) return;

  const text = digest.map((j, i) =>
    `${i + 1}. ${j.title} at ${j.company}\n   Location: ${j.location} | Match: ${j.matchScore}%\n   Apply: ${j.applyUrl}\n`
  ).join('\n');

  const header = `Top 10 Jobs For You — 9AM Digest\nGenerated: ${new Date().toLocaleDateString()}\n\n`;
  const footer = `\nThis digest was generated based on your preferences at KodNest Job Tracker.`;

  try {
    await navigator.clipboard.writeText(header + text + footer);
    alert('Digest copied to clipboard!');
  } catch (err) {
    console.error('Failed to copy: ', err);
  }
}

function createEmailDraft() {
  const digest = generateDailyDigest();
  if (!digest || digest.length === 0) return;

  const subject = encodeURIComponent("My 9AM Job Digest");
  const bodyText = digest.map((j, i) =>
    `${i + 1}. ${j.title} at ${j.company} (${j.matchScore}% Match)\nLink: ${j.applyUrl}\n`
  ).join('\n');

  const body = encodeURIComponent(`Here is my 9AM Job Digest for ${new Date().toLocaleDateString()}:\n\n${bodyText}\n\nGenerated by KodNest Job Tracker.`);

  window.location.href = `mailto:?subject=${subject}&body=${body}`;
}

/**
 * Job Card Component
 */
function createJobCard(job, isSaved) {
  const sourceClass = `kn-source-badge--${job.source.toLowerCase()}`;
  const savedText = isSaved ? 'Unsave' : 'Save';

  const score = calculateMatchScore(job);
  const scoreLabel = userPreferences ? `${score}% Match` : '—';
  const scoreClass = getScoreClass(score);

  const status = jobStatuses[job.id] || 'not-applied';
  const statusLabels = { 'not-applied': 'Not Applied', 'applied': 'Applied', 'rejected': 'Rejected', 'selected': 'Selected' };
  const statusClass = `kn-status--${status === 'not-applied' ? 'neutral' : status}`;

  return `
        <div class="kn-job-card" data-id="${job.id}">
            <div class="kn-job-card__main">
                <div class="kn-job-card__title">
                    ${job.title}
                    <span class="kn-status-badge ${statusClass}" style="margin-left: 8px;">${statusLabels[status]}</span>
                    ${userPreferences ? `<span class="kn-score-badge ${scoreClass}">${scoreLabel}</span>` : ''}
                </div>
                <div class="kn-job-card__company">${job.company}</div>
                <div class="kn-job-card__meta">
                    <span class="kn-job-card__meta-item">📍 ${job.location} (${job.mode})</span>
                    <span class="kn-job-card__meta-item">💼 ${job.experience}</span>
                    <span class="kn-job-card__meta-item">💰 ${job.salaryRange}</span>
                    <span class="kn-source-badge ${sourceClass}">${job.source}</span>
                    <span class="kn-job-card__meta-item">${job.postedDaysAgo === 0 ? 'Just now' : job.postedDaysAgo + ' days ago'}</span>
                </div>
                
                <div class="kn-status-btn-group">
                    <button class="kn-status-btn ${status === 'applied' ? 'kn-status-btn--active' : ''}" data-status="applied" onclick="updateJobStatus(${job.id}, 'applied')">Applied</button>
                    <button class="kn-status-btn ${status === 'rejected' ? 'kn-status-btn--active' : ''}" data-status="rejected" onclick="updateJobStatus(${job.id}, 'rejected')">Rejected</button>
                    <button class="kn-status-btn ${status === 'selected' ? 'kn-status-btn--active' : ''}" data-status="selected" onclick="updateJobStatus(${job.id}, 'selected')">Selected</button>
                    ${status !== 'not-applied' ? `<button class="kn-status-btn" onclick="updateJobStatus(${job.id}, 'not-applied')">Clear</button>` : ''}
                </div>
            </div>
            <div class="kn-job-card__actions">
                <button class="kn-button kn-button--primary kn-button--small action-view">View</button>
                <button class="kn-button kn-button--secondary kn-button--small action-save">${savedText}</button>
                <a href="${job.applyUrl}" target="_blank" class="kn-button kn-button--secondary kn-button--small">Apply</a>
            </div>
        </div>
    `;
}

function getScoreClass(score) {
  if (score >= 80) return 'kn-score--high';
  if (score >= 60) return 'kn-score--medium';
  if (score >= 40) return 'kn-score--neutral';
  return 'kn-score--low';
}

/**
 * Filter Bar Component
 */
function createFilterBar() {
  const locations = [...new Set(JOB_DATA.map(j => j.location))].sort();
  const modes = [...new Set(JOB_DATA.map(j => j.mode))];

  return `
        <div class="kn-filter-bar">
            <div class="kn-filter-group" style="flex: 2;">
                <label>Search</label>
                <input type="text" class="kn-input filter-keyword" placeholder="Role or company..." value="${currentFilters.keyword}">
            </div>
            <div class="kn-filter-group">
                <label>Status</label>
                <select class="kn-input filter-status">
                    <option value="">All Status</option>
                    <option value="not-applied" ${currentFilters.status === 'not-applied' ? 'selected' : ''}>Not Applied</option>
                    <option value="applied" ${currentFilters.status === 'applied' ? 'selected' : ''}>Applied</option>
                    <option value="rejected" ${currentFilters.status === 'rejected' ? 'selected' : ''}>Rejected</option>
                    <option value="selected" ${currentFilters.status === 'selected' ? 'selected' : ''}>Selected</option>
                </select>
            </div>
            <div class="kn-filter-group">
                <label>Location</label>
                <select class="kn-input filter-location">
                    <option value="">All Locations</option>
                    ${locations.map(l => `<option value="${l}" ${currentFilters.location === l ? 'selected' : ''}>${l}</option>`).join('')}
                </select>
            </div>
            <div class="kn-filter-group">
                <label>Mode</label>
                <select class="kn-input filter-mode">
                    <option value="">All Modes</option>
                    ${modes.map(m => `<option value="${m}" ${currentFilters.mode === m ? 'selected' : ''}>${m}</option>`).join('')}
                </select>
            </div>
            <div class="kn-filter-group" style="flex: 1;">
                <label>Sort</label>
                <select class="kn-input filter-sort">
                    <option value="latest" ${currentFilters.sort === 'latest' ? 'selected' : ''}>Latest</option>
                    ${userPreferences ? `<option value="match-score" ${currentFilters.sort === 'match-score' ? 'selected' : ''}>Match Score</option>` : ''}
                    <option value="salary-high" ${currentFilters.sort === 'salary-high' ? 'selected' : ''}>Salary</option>
                </select>
            </div>
            <div class="kn-filter-group" style="min-width: 200px; display: flex; align-items: center; justify-content: flex-end;">
                <label class="kn-checkbox" style="margin-bottom: 0;">
                    <input type="checkbox" class="kn-checkbox__input filter-toggle-matches" ${currentFilters.showOnlyMatches ? 'checked' : ''}>
                    <span class="kn-checkbox__label" style="font-size: 13px; font-weight: 600;">Only High Matches</span>
                </label>
            </div>
        </div>
    `;
}

/**
 * Route handlers
 */
const routes = {
  '/dashboard': { title: 'Job Dashboard', subtitle: 'Precision-matched jobs for your profile.' },
  '/saved': { title: 'Saved Jobs', subtitle: 'Jobs you have shortlisted.' },
  '/settings': { title: 'Settings', subtitle: 'Manage your search preferences.' },
  '/digest': { title: 'Daily Digest', subtitle: 'Your personalized job summary.' },
  '/jt/proof': { title: 'Final Proof & Submission', subtitle: 'Verify completion and collect artifacts.' },
  '/jt/07-test': { title: 'Built-In Test Checklist', subtitle: 'Verify core features before final shipment.' },
  '/jt/08-ship': { title: 'Shipment Ready', subtitle: 'Deployment-ready verification.' }
};

function renderPage(path) {
  const data = routes[path];
  let workspaceContent = '';

  if (path === '/dashboard') {
    const processedJobs = getProcessedJobs();
    const savedIds = JSON.parse(localStorage.getItem('savedJobs') || '[]');

    workspaceContent = `
            ${!userPreferences ? `
                <div class="kn-card" style="background: rgba(139, 0, 0, 0.05); border-color: var(--color-accent); margin-bottom: var(--space-md);">
                    <div style="display: flex; align-items: center; gap: var(--space-md);">
                        <div style="font-size: 1.5rem;">🎯</div>
                        <div style="flex: 1;">
                            <h4 style="margin: 0; font-family: var(--font-sans); font-size: 16px;">Set your preferences to activate intelligent matching.</h4>
                            <p style="margin: 0; font-size: 14px; opacity: 0.8;">We'll score jobs based on your role, skills, and mode preferences.</p>
                        </div>
                        <a href="#/settings" class="kn-button kn-button--primary kn-button--small">Set Preferences</a>
                    </div>
                </div>
            ` : ''}
            ${createFilterBar()}
            <div class="kn-job-list">
                ${processedJobs.length ? processedJobs.map(j => createJobCard(j, savedIds.includes(j.id))).join('') : `
                    <div class="kn-empty-state--premium">
                        <span class="kn-empty-state__icon">🔍</span>
                        <p class="kn-empty-state__title">No roles match your criteria</p>
                        <p>Adjust your filters or lower your match threshold to see more results.</p>
                        <div class="kn-empty-state__action">
                            <button class="kn-button kn-button--secondary" onclick="resetFilters()">Reset All Filters</button>
                        </div>
                    </div>
                `}
            </div>
        `;
  } else if (path === '/saved') {
    const savedIds = JSON.parse(localStorage.getItem('savedJobs') || '[]');
    const savedJobs = JOB_DATA.filter(j => savedIds.includes(j.id));

    workspaceContent = `
            <div class="kn-job-list">
                ${savedJobs.length ? savedJobs.map(j => createJobCard(j, true)).join('') : `
                    <div class="kn-empty-state--premium">
                        <span class="kn-empty-state__icon">🔖</span>
                        <p class="kn-empty-state__title">Your Shortlist is Empty</p>
                        <p>Save jobs from the dashboard to keep track of your applications and never miss an opportunity.</p>
                        <div class="kn-empty-state__action">
                            <a href="#/dashboard" class="kn-button kn-button--primary">Discover Jobs</a>
                        </div>
                    </div>
                `}
            </div>
        `;
  } else if (path === '/settings') {
    const prefs = userPreferences || {
      roleKeywords: '',
      preferredLocations: [],
      preferredMode: [],
      experienceLevel: '',
      skills: '',
      minMatchScore: 40
    };

    const locations = [...new Set(JOB_DATA.map(j => j.location))].sort();
    const modes = ['Remote', 'Hybrid', 'Onsite'];
    const exps = ['Fresher', '0-1', '1-3', '3-5'];

    workspaceContent = `
            <div class="kn-card">
                <h2 class="kn-card__title">Search Preferences</h2>
                <div class="kn-card__content">
                    <form id="preferencesForm" class="kn-mt-md">
                        <div class="kn-filter-group kn-mb-md">
                            <label>Role Keywords (e.g. Developer, React, Intern)</label>
                            <input type="text" name="roleKeywords" class="kn-input" value="${prefs.roleKeywords}" placeholder="Comma separated...">
                        </div>
                        
                        <div class="kn-filter-group kn-mb-md">
                            <label>Preferred Locations</label>
                            <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 8px; padding: 12px; border: 1px solid rgba(17,17,17,0.1); border-radius: var(--border-radius);">
                                ${locations.map(loc => `
                                    <label class="kn-checkbox">
                                        <input type="checkbox" name="preferredLocations" value="${loc}" ${prefs.preferredLocations.includes(loc) ? 'checked' : ''}>
                                        <span class="kn-checkbox__label" style="font-size: 14px;">${loc}</span>
                                    </label>
                                `).join('')}
                            </div>
                        </div>

                        <div style="display: flex; gap: var(--space-lg); flex-wrap: wrap;">
                            <div class="kn-filter-group kn-mb-md" style="flex: 1; min-width: 200px;">
                                <label>Preferred Mode</label>
                                <div style="display: flex; gap: 16px; padding: 12px;">
                                    ${modes.map(mode => `
                                        <label class="kn-checkbox">
                                            <input type="checkbox" name="preferredMode" value="${mode}" ${prefs.preferredMode.includes(mode) ? 'checked' : ''}>
                                            <span class="kn-checkbox__label">${mode}</span>
                                        </label>
                                    `).join('')}
                                </div>
                            </div>
                            <div class="kn-filter-group kn-mb-md" style="flex: 1; min-width: 200px;">
                                <label>Experience Level</label>
                                <select name="experienceLevel" class="kn-input">
                                    <option value="">Any Experience</option>
                                    ${exps.map(e => `<option value="${e}" ${prefs.experienceLevel === e ? 'selected' : ''}>${e}</option>`).join('')}
                                </select>
                            </div>
                        </div>

                        <div class="kn-filter-group kn-mb-md">
                            <label>Specific Skills</label>
                            <input type="text" name="skills" class="kn-input" value="${prefs.skills}" placeholder="e.g. Python, SQL, Figma (comma separated)">
                        </div>

                        <div class="kn-filter-group kn-mb-xl">
                            <label style="display: flex; justify-content: space-between;">
                                <span>Minimum Match Threshold</span>
                                <span id="thresholdValue" style="color: var(--color-accent); font-weight: 600;">${prefs.minMatchScore}%</span>
                            </label>
                            <input type="range" name="minMatchScore" min="0" max="100" step="5" class="kn-input" value="${prefs.minMatchScore}" style="padding: 0; height: 32px;">
                            <div style="display: flex; justify-content: space-between; font-size: 12px; opacity: 0.5; margin-top: 4px;">
                                <span>Broad (0%)</span>
                                <span>Strict (100%)</span>
                            </div>
                        </div>

                        <div style="display: flex; gap: var(--space-md);">
                            <button type="submit" class="kn-button kn-button--primary">Save Preferences</button>
                            <button type="button" class="kn-button kn-button--secondary" onclick="resetPreferences()">Clear All</button>
                        </div>
                    </form>
                </div>
            </div>
        `;
  } else if (path === '/digest') {
    if (!userPreferences) {
      workspaceContent = `
                <div class="kn-empty-state--premium">
                    <span class="kn-empty-state__icon">🎯</span>
                    <p class="kn-empty-state__title">Personalization Required</p>
                    <p>Set your job search preferences to unlock your personalized 9AM Daily Digest.</p>
                    <div class="kn-empty-state__action">
                        <a href="#/settings" class="kn-button kn-button--primary">Set Preferences</a>
                    </div>
                </div>
            `;
    } else {
      const digest = generateDailyDigest();

      if (!digest) {
        workspaceContent = `
                    <div class="kn-card kn-digest-sim-box">
                        <div class="kn-digest-sim-box__header">
                            <h3>9AM Daily Digest</h3>
                            <span class="kn-badge kn-badge--not-started">Simulated</span>
                        </div>
                        <p>Generate your first personalized digest based on your current preferences.</p>
                        <button class="kn-button kn-button--primary kn-mt-md" onclick="triggerDigestGeneration()">Generate Today's Digest</button>
                    </div>
                `;
      } else if (digest.length === 0) {
        workspaceContent = `
                    <div class="kn-empty-state--premium">
                        <span class="kn-empty-state__icon">🌫️</span>
                        <p class="kn-empty-state__title">No Matches Today</p>
                        <p>We couldn't find any roles matching your strict criteria today. Try broadening your preferences.</p>
                        <div class="kn-empty-state__action">
                            <a href="#/settings" class="kn-button kn-button--secondary">Adjust Preferences</a>
                        </div>
                    </div>
                `;
      } else {
        workspaceContent = `
                    <div class="kn-digest-preview">
                        <div class="kn-digest-card">
                            <div class="kn-digest-card__header">
                                <h2 class="kn-digest-card__title">Top 10 Jobs For You — 9AM Digest</h2>
                                <p class="kn-digest-card__date">${new Date().toLocaleDateString('en-IN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
                            </div>
                            
                            <div class="kn-digest-items">
                                ${digest.map(job => `
                                    <div class="kn-digest-item">
                                        <div class="kn-digest-item__main">
                                            <div class="kn-digest-item__title">${job.title} <span class="kn-score-badge kn-score--high" style="font-size: 10px;">${job.matchScore}% Match</span></div>
                                            <div class="kn-digest-item__company">${job.company}</div>
                                            <div class="kn-digest-item__meta">📍 ${job.location} • 💼 ${job.experience}</div>
                                        </div>
                                        <div class="kn-digest-item__action">
                                            <a href="${job.applyUrl}" target="_blank" class="kn-button kn-button--secondary kn-button--small">Apply</a>
                                        </div>
                                    </div>
                                `).join('')}
                            </div>
                            
                            <div class="kn-digest-card__footer">
                                <p>This digest was generated based on your preferences at KodNest Job Tracker.</p>
                                <p class="text-small" style="opacity: 0.5;">Demo Mode: Daily 9AM trigger simulated manually.</p>
                            </div>
                        </div>
                        
                        <div class="kn-digest-actions kn-mt-lg">
                            <button class="kn-button kn-button--primary" onclick="copyDigestToClipboard()">Copy Digest To Clipboard</button>
                            <button class="kn-button kn-button--secondary" onclick="createEmailDraft()">Create Email Draft</button>
                        </div>
                        
                        ${statusUpdates.length > 0 ? `
                            <div class="kn-card kn-mt-xl" style="max-width: 600px; margin-left: auto; margin-right: auto; width: 100%;">
                                <h3 class="kn-card__title">Recent Status Updates</h3>
                                <div class="kn-digest-items" style="padding: 0;">
                                    ${statusUpdates.slice(0, 5).map(u => `
                                        <div class="kn-digest-item" style="padding: 12px 0;">
                                            <div style="flex: 1;">
                                                <div style="font-weight: 600;">${u.title}</div>
                                                <div style="font-size: 13px; opacity: 0.7;">${u.company}</div>
                                            </div>
                                            <div style="text-align: right;">
                                                <span class="kn-status-badge kn-status--${u.status === 'not-applied' ? 'neutral' : u.status}">${u.status.charAt(0).toUpperCase() + u.status.slice(1).replace('-', ' ')}</span>
                                                <div style="font-size: 11px; opacity: 0.5; margin-top: 4px;">${new Date(u.date).toLocaleDateString()}</div>
                                            </div>
                                        </div>
                                    `).join('')}
                                </div>
                            </div>
                        ` : ''}
                    </div>
                `;
      }
    }
  } else if (path === '/jt/proof') {
    const passedCount = testChecklist.filter(Boolean).length;
    const linksProvided = jobTrackerLinks.lovable && jobTrackerLinks.github && jobTrackerLinks.deployed;
    const isShipped = passedCount === 10 && linksProvided;

    const steps = [
      { name: 'Core Route Skeleton', status: true },
      { name: 'KodNest Design System', status: true },
      { name: '60+ Job Dataset Integration', status: true },
      { name: 'Match Score Engine', status: userPreferences !== null },
      { name: 'Daily Digest Engine', status: !!localStorage.getItem(getDigestKey()) },
      { name: 'Status Tracking System', status: Object.keys(jobStatuses).length > 0 },
      { name: 'Built-In Test Checklist', status: passedCount === 10 },
      { name: 'Artifact Collection', status: !!linksProvided }
    ];

    workspaceContent = `
            <div class="kn-card" style="max-width: 800px; margin: 0 auto;">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: var(--space-xl);">
                    <h2 style="margin: 0;">Project 1 — Job Notification Tracker</h2>
                    <span class="kn-status-badge ${isShipped ? 'kn-status--selected' : (passedCount > 0 ? 'kn-status--applied' : 'kn-status--neutral')}">${isShipped ? 'Shipped' : (passedCount > 0 ? 'In Progress' : 'Not Started')}</span>
                </div>

                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-xl);">
                    <section>
                        <h3 class="kn-panel__section-title">A) Step Completion Summary</h3>
                        <div class="kn-step-list">
                            ${steps.map(s => `
                                <div class="kn-step-item">
                                    <span class="kn-step-status ${s.status ? 'is-complete' : ''}">${s.status ? '✓' : '○'}</span>
                                    <span style="font-size: 14px; ${!s.status ? 'opacity: 0.6;' : ''}">${s.name}</span>
                                </div>
                            `).join('')}
                        </div>
                    </section>

                    <section>
                        <h3 class="kn-panel__section-title">B) Artifact Collection</h3>
                        <div class="kn-mt-md">
                            <div class="kn-filter-group kn-mb-md">
                                <label>Lovable Project Link</label>
                                <input type="text" class="kn-input" placeholder="https://lovable.dev/..." value="${jobTrackerLinks.lovable || ''}" onchange="validateAndSaveLink('lovable', this.value)">
                                <div id="lovable-error" class="kn-input-error" style="display: none; color: var(--color-accent); font-size: 11px; margin-top: 4px;"></div>
                            </div>
                            <div class="kn-filter-group kn-mb-md">
                                <label>GitHub Repository Link</label>
                                <input type="text" class="kn-input" placeholder="https://github.com/..." value="${jobTrackerLinks.github || ''}" onchange="validateAndSaveLink('github', this.value)">
                                <div id="github-error" class="kn-input-error" style="display: none; color: var(--color-accent); font-size: 11px; margin-top: 4px;"></div>
                            </div>
                            <div class="kn-filter-group kn-mb-md">
                                <label>Live Deployment (Vercel/Netlify)</label>
                                <input type="text" class="kn-input" placeholder="https://project.vercel.app" value="${jobTrackerLinks.deployed || ''}" onchange="validateAndSaveLink('deployed', this.value)">
                                <div id="deployed-error" class="kn-input-error" style="display: none; color: var(--color-accent); font-size: 11px; margin-top: 4px;"></div>
                            </div>
                        </div>
                    </section>
                </div>

                <div class="kn-mt-xl" style="padding-top: var(--space-lg); border-top: 1px solid #eee; display: flex; justify-content: space-between; align-items: center;">
                    <button class="kn-button kn-button--secondary" onclick="copyFinalSubmission()">Copy Final Submission</button>
                    <button class="kn-button ${isShipped ? 'kn-button--primary' : 'kn-button--secondary'}" ${!isShipped ? 'disabled style="opacity: 0.5;"' : 'onclick="navigateTo(\'/jt/08-ship\')"'}>
                        ${isShipped ? 'Project Shipped' : 'Shipment Locked'}
                    </button>
                </div>
            </div>
        `;
  } else if (path === '/jt/07-test') {
    const passedCount = testChecklist.filter(Boolean).length;
    const testItems = [
      { label: 'Preferences persist after refresh', hint: 'Set preferences, refresh, check if they load.' },
      { label: 'Match score calculates correctly', hint: 'Compare job details vs your preferences.' },
      { label: '"Show only matches" toggle works', hint: 'Toggle it and check if low matches hide.' },
      { label: 'Save job persists after refresh', hint: 'Save a job, refresh, check the Saved tab.' },
      { label: 'Apply opens in new tab', hint: 'Click Apply and verify target="_blank".' },
      { label: 'Status update persists after refresh', hint: 'Change status, refresh, check badge color.' },
      { label: 'Status filter works correctly', hint: 'Filter by status and confirm results.' },
      { label: 'Digest generates top 10 by score', hint: 'Verify ranking order on Digest page.' },
      { label: 'Digest persists for the day', hint: 'Generate digest, refresh, check if it reloads.' },
      { label: 'No console errors on main pages', hint: 'Open dev tools and check for any красные ошибки.' }
    ];

    workspaceContent = `
            <div class="kn-card" style="max-width: 700px; margin: 0 auto;">
                <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #eee; padding-bottom: var(--space-md); margin-bottom: var(--space-lg);">
                    <div>
                        <h2 style="margin: 0;">Tests Passed: ${passedCount} / 10</h2>
                        ${passedCount < 10 ? `<p style="color: var(--color-accent); font-weight: 600; margin: 4px 0 0 0;">⚠️ Resolve all issues before shipping.</p>` : `<p style="color: var(--color-success); font-weight: 600; margin: 4px 0 0 0;">✅ Project ready for shipment!</p>`}
                    </div>
                    <button class="kn-button kn-button--secondary kn-button--small" onclick="resetTestStatus()">Reset Test Status</button>
                </div>

                <div class="kn-checklist">
                    ${testItems.map((item, i) => `
                        <div class="kn-checklist-item">
                            <label class="kn-checkbox">
                                <input type="checkbox" ${testChecklist[i] ? 'checked' : ''} onchange="toggleTestItem(${i})">
                                <span class="kn-checkbox__label" style="font-weight: 600;">${item.label}</span>
                            </label>
                            <span class="kn-checklist-hint" title="${item.hint}">ⓘ</span>
                        </div>
                    `).join('')}
                </div>
                
                <div class="kn-mt-xl" style="text-align: center;">
                    <button class="kn-button ${passedCount === 10 ? 'kn-button--primary' : 'kn-button--secondary'}" ${passedCount < 10 ? 'disabled style="opacity: 0.5; cursor: not-allowed;"' : 'onclick="navigateTo(\'/proof\')"'}>Continue to Proof</button>
                </div>
            </div>
        `;
  } else if (path === '/jt/08-ship') {
    workspaceContent = `
            <div class="kn-placeholder-page" style="min-height: 400px;">
                <span style="font-size: 5rem;">🚀</span>
                <h1 class="kn-placeholder-page__title">Project 1 Shipped Successfully.</h1>
                <p class="kn-placeholder-page__subtitle" style="opacity: 0.7;">Verification protocols complete. All systems healthy. Deployment validated.</p>
                <div class="kn-mt-xl">
                    <button class="kn-button kn-button--secondary" onclick="navigateTo('/dashboard')">Return to Dashboard</button>
                </div>
            </div>
        `;
  }

  return `
        <header class="kn-context-header">
            <h1 class="kn-context-header__title">${data ? data.title : 'Page Not Found'}</h1>
            <p class="kn-context-header__subtitle">${data ? data.subtitle : ''}</p>
        </header>
        <div class="kn-main-container">
            <main class="kn-workspace">${workspaceContent}</main>
            <aside class="kn-panel">
                <div class="kn-panel__section">
                    <h3 class="kn-panel__section-title">Instructions</h3>
                    <p class="text-small">Use the dashboard to browse 60+ live tech roles. View details or save for later.</p>
                </div>
                <div class="kn-panel__section">
                    <h3 class="kn-panel__section-title">Next Step</h3>
                    <div class="kn-prompt-box">
                        <pre class="kn-prompt-box__content">Complete final checklist</pre>
                    </div>
                </div>
            </aside>
        </div>
    `;
}

/**
 * Interactions
 */
function setupEventListeners() {
  document.addEventListener('click', e => {
    const target = e.target;

    // View Modal
    if (target.classList.contains('action-view')) {
      const id = parseInt(target.closest('.kn-job-card').dataset.id);
      const job = JOB_DATA.find(j => j.id === id);
      showModal(job);
    }

    // Save Toggle
    if (target.classList.contains('action-save')) {
      const id = parseInt(target.closest('.kn-job-card').dataset.id);
      toggleSave(id);
      renderDynamicContent();
    }

    // Close Modal
    if (target.id === 'closeModal' || target.id === 'jobModal') {
      const modal = document.getElementById('jobModal');
      if (modal) modal.classList.remove('kn-modal--open');
    }
  });

  document.addEventListener('input', e => {
    if (e.target.classList.contains('filter-keyword')) {
      currentFilters.keyword = e.target.value;
      renderDynamicContent();
    }
    if (e.target.name === 'minMatchScore') {
      const display = document.getElementById('thresholdValue');
      if (display) display.textContent = `${e.target.value}%`;
    }
  });

  document.addEventListener('change', e => {
    const target = e.target;
    if (target.classList.contains('filter-location')) {
      currentFilters.location = target.value;
      renderDynamicContent();
    }
    if (target.classList.contains('filter-mode')) {
      currentFilters.mode = target.value;
      renderDynamicContent();
    }
    if (target.classList.contains('filter-sort')) {
      currentFilters.sort = target.value;
      renderDynamicContent();
    }
    if (target.classList.contains('filter-status')) {
      currentFilters.status = target.value;
      renderDynamicContent();
    }
    if (target.classList.contains('filter-toggle-matches')) {
      currentFilters.showOnlyMatches = target.checked;
      renderDynamicContent();
    }
  });

  document.addEventListener('submit', e => {
    if (e.target.id === 'preferencesForm') {
      e.preventDefault();
      savePreferences(e.target);
    }
  });
}

function savePreferences(form) {
  const formData = new FormData(form);
  const prefs = {
    roleKeywords: formData.get('roleKeywords'),
    preferredLocations: formData.getAll('preferredLocations'),
    preferredMode: formData.getAll('preferredMode'),
    experienceLevel: formData.get('experienceLevel'),
    skills: formData.get('skills'),
    minMatchScore: parseInt(formData.get('minMatchScore'))
  };

  localStorage.setItem('jobTrackerPreferences', JSON.stringify(prefs));
  userPreferences = prefs;
  alert('Preferences saved successfully!');
  navigateTo('/dashboard');
}

window.resetPreferences = function () {
  if (confirm('Are you sure you want to clear your preferences?')) {
    localStorage.removeItem('jobTrackerPreferences');
    userPreferences = null;
    navigateTo('/settings');
  }
};

window.resetFilters = function () {
  currentFilters = {
    keyword: '',
    location: '',
    mode: '',
    experience: '',
    source: '',
    status: '',
    sort: 'latest',
    showOnlyMatches: false
  };
  renderDynamicContent();
};

window.triggerDigestGeneration = function () {
  const result = generateDailyDigest();
  if (result) renderDynamicContent();
};

function renderDynamicContent() {
  const path = getCurrentRoute();
  const appContent = document.getElementById('appContent');
  if (appContent) {
    appContent.innerHTML = renderPage(path);
  }
}

function showModal(job) {
  const modal = document.getElementById('jobModal');
  const body = document.getElementById('modalBody');
  if (!modal || !body) return;

  body.innerHTML = `
        <h2 class="kn-card__title">${job.title}</h2>
        <div class="kn-job-card__company" style="font-size: 1.2rem;">${job.company}</div>
        <p class="kn-mt-md">${job.description}</p>
        <div class="kn-panel__section-title kn-mt-md">Required Skills</div>
        <div class="kn-tag-list">
            ${job.skills.map(s => `<span class="kn-tag">${s}</span>`).join('')}
        </div>
        <div class="kn-mt-xl">
            <a href="${job.applyUrl}" target="_blank" class="kn-button kn-button--primary">Apply Now</a>
        </div>
    `;
  modal.classList.add('kn-modal--open');
}

function toggleSave(id) {
  let saved = JSON.parse(localStorage.getItem('savedJobs') || '[]');
  if (saved.includes(id)) {
    saved = saved.filter(i => i !== id);
  } else {
    saved.push(id);
  }
  localStorage.setItem('savedJobs', JSON.stringify(saved));
}

/**
 * Navigation Core
 */
window.navigateTo = function (path) {
  if (path === '/jt/08-ship') {
    const passedCount = testChecklist.filter(Boolean).length;
    const linksProvided = jobTrackerLinks.lovable && jobTrackerLinks.github && jobTrackerLinks.deployed;

    if (passedCount < 10 || !linksProvided) {
      showToast('Shipment Locked: Complete Proof & Tests first!');
      navigateTo('/jt/proof');
      return;
    }
  }
  history.pushState(null, '', '#' + path);
  handleRouteChange();
};

function updateActiveNavLink(currentPath) {
  document.querySelectorAll('.kn-app-nav__link').forEach(link => {
    link.classList.toggle('kn-app-nav__link--active', link.getAttribute('data-route') === currentPath);
  });
}

window.toggleMobileMenu = function () {
  document.getElementById('navLinks')?.classList.toggle('kn-app-nav__links--open');
  document.getElementById('hamburger')?.classList.toggle('kn-app-nav__hamburger--active');
};

function closeMobileMenu() {
  document.getElementById('navLinks')?.classList.remove('kn-app-nav__links--open');
  document.getElementById('hamburger')?.classList.remove('kn-app-nav__hamburger--active');
}

function getCurrentRoute() {
  const hash = window.location.hash;
  return hash ? hash.substring(1) : '/dashboard';
}

function handleRouteChange() {
  const path = getCurrentRoute();
  renderDynamicContent();
  updateActiveNavLink(path);
  closeMobileMenu();
  window.scrollTo(0, 0);
}

function init() {
  window.addEventListener('hashchange', handleRouteChange);
  const hamburger = document.getElementById('hamburger');
  if (hamburger) hamburger.addEventListener('click', toggleMobileMenu);
  setupEventListeners();
  handleRouteChange();
}

init();
